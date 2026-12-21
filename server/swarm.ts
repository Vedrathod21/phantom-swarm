/**
 * Phantom Swarm — Core Self-Healing Orchestrator
 * Adds durable StorageAdapter persistence, model compatibility registry,
 * scrypt device token auth, audit logging, job cancel/retry, real Termux
 * heartbeat ingestion, analytics computation, and push change notifications.
 */

import crypto from "node:crypto";
import {
  Capability,
  ChunkStatus,
  JobMode,
  JobStatus,
  NodeStatus,
  computeNodeHealthScore,
  createNodeInfo,
  isNodeAvailable,
  normalizeJobRequest,
} from "./models.js";
import type {
  AnalyticsSummary,
  AuditEntry,
  DeviceTokenRecord,
  HeartbeatPayload,
  Job,
  JobRequest,
  LogEntry,
  ModelRecord,
  NodeInfo,
  SwarmState,
  WorkChunk,
} from "./models.js";
import {
  DEFAULT_BACKENDS,
  DEFAULT_MODELS,
  evaluateModelCompatibility,
} from "./engines.js";
import { NodeAgent } from "./nodeAgent.js";
import {
  generateDeviceToken,
  toPublicToken,
  verifyEnvNodeSecret,
  verifySecret,
} from "./security.js";
import { createDefaultStorage } from "./storage.js";
import type { StorageAdapter } from "./storage.js";
import {
  getSchedulerStrategy,
  isValidSchedulerPolicy,
  listSchedulerDescriptors,
} from "./schedulerPlugins.js";
import type { SchedulerPolicyId } from "./schedulerPlugins.js";

export const DEMO_PROMPTS = [
  "A cinematic wide shot of an ancient library floating in deep space, golden light, volumetric clouds, 8k",
  "Futuristic city at night under a nebula sky, neon reflections on wet streets, cyberpunk, highly detailed",
  "A single dead smartphone glowing with internal constellation of stars, dark background, symbolic",
];

const TILE_LABELS = [
  "Tile A · Top-Left",
  "Tile B · Top-Right",
  "Tile C · Bottom-Left",
  "Tile D · Bottom-Right",
];

export class PhantomSwarm {
  public running = false;
  public demoRunning = false;
  public nodes: Record<string, NodeInfo> = {};
  public jobs: Record<string, Job> = {};
  public models: ModelRecord[] = [...DEFAULT_MODELS];
  public tokens: DeviceTokenRecord[] = [];
  public auditLogs: AuditEntry[] = [];
  public logs: LogEntry[] = [];
  public totalJobs = 0;
  public completedJobs = 0;
  public failedJobs = 0;
  public totalFailovers = 0;
  public activeScheduler: SchedulerPolicyId = "balanced";

  private agents = new Map<string, NodeAgent>();
  private cancelledJobs = new Set<string>();
  private monitorTimer: ReturnType<typeof setInterval> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private changeListeners = new Set<() => void>();
  private wsClientCountProvider: () => number = () => 0;
  private lastSavedAt: string | null = null;
  private storage: StorageAdapter;

  constructor(storage?: StorageAdapter) {
    this.storage = storage ?? createDefaultStorage(process.env.SWARM_DATA_DIR);
    this.restoreFromStorage();
  }

  public setWsClientCountProvider(fn: () => number): void {
    this.wsClientCountProvider = fn;
  }

  public onChange(listener: () => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  private emitChange(): void {
    for (const listener of this.changeListeners) {
      listener();
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistNow();
    }, 350);
    this.saveTimer.unref?.();
  }

  public persistNow(): void {
    try {
      this.lastSavedAt = this.storage.save({
        schema_version: 1,
        saved_at: new Date().toISOString(),
        nodes: Object.values(this.nodes),
        jobs: Object.values(this.jobs),
        models: this.models,
        tokens: this.tokens,
        audit_logs: this.auditLogs,
        logs: this.logs,
        active_scheduler: this.activeScheduler,
        counters: {
          total_jobs: this.totalJobs,
          completed_jobs: this.completedJobs,
          failed_jobs: this.failedJobs,
          total_failovers: this.totalFailovers,
        },
      });
    } catch (err) {
      this.addLog(
        "error",
        `Storage write failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  private restoreFromStorage(): void {
    const saved = this.storage.load();
    if (!saved) return;

    this.lastSavedAt = saved.saved_at;
    if (Array.isArray(saved.models) && saved.models.length > 0) {
      this.models = saved.models;
    }
    if (Array.isArray(saved.tokens)) {
      this.tokens = saved.tokens;
    }
    if (Array.isArray(saved.audit_logs)) {
      this.auditLogs = saved.audit_logs;
    }
    if (Array.isArray(saved.logs)) {
      this.logs = saved.logs;
    }
    if (isValidSchedulerPolicy(saved.active_scheduler)) {
      this.activeScheduler = saved.active_scheduler;
    }
    if (saved.counters) {
      this.totalJobs = saved.counters.total_jobs ?? 0;
      this.completedJobs = saved.counters.completed_jobs ?? 0;
      this.failedJobs = saved.counters.failed_jobs ?? 0;
      this.totalFailovers = saved.counters.total_failovers ?? 0;
    }
    if (Array.isArray(saved.jobs)) {
      for (const job of saved.jobs) {
        // Recover any job that was interrupted by a process restart
        if (job.status === JobStatus.RUNNING || job.status === JobStatus.SCHEDULED) {
          job.status = JobStatus.FAILED;
          job.logs.push("Interrupted by server restart");
        }
        this.jobs[job.job_id] = job;
      }
    }
    if (Array.isArray(saved.nodes)) {
      for (const n of saved.nodes) {
        const info = createNodeInfo({ ...n, active_chunks: 0, load: 0 });
        this.attachAgent(info);
      }
    }
  }

  private attachAgent(info: NodeInfo): NodeAgent {
    const agent = new NodeAgent(
      info,
      (level, msg) => this.addLog(level, msg),
      () => this.emitChange()
    );
    this.agents.set(info.node_id, agent);
    this.nodes[info.node_id] = info;
    return agent;
  }

  public addLog(level: LogEntry["level"], message: string): void {
    const entry: LogEntry = {
      id: crypto.randomUUID().slice(0, 8),
      timestamp: new Date().toISOString(),
      level,
      message,
    };
    this.logs.unshift(entry);
    if (this.logs.length > 100) {
      this.logs.length = 100;
    }
    this.emitChange();
  }

  public addAudit(
    actor: string,
    action: string,
    target: string,
    status: AuditEntry["status"],
    detail: string
  ): void {
    const entry: AuditEntry = {
      id: crypto.randomUUID().slice(0, 8),
      timestamp: new Date().toISOString(),
      actor,
      action,
      target,
      status,
      detail,
    };
    this.auditLogs.unshift(entry);
    if (this.auditLogs.length > 120) {
      this.auditLogs.length = 120;
    }
    this.scheduleSave();
    this.emitChange();
  }

  public issueToken(label: string, actor = "operator") {
    const { record, plaintextToken } = generateDeviceToken(label);
    this.tokens.unshift(record);
    this.addAudit(actor, "token:create", record.id, "ok", `Issued token for ${record.label}`);
    this.scheduleSave();
    return { token: toPublicToken(record), plaintext: plaintextToken };
  }

  public revokeToken(tokenId: string, actor = "operator"): boolean {
    const found = this.tokens.find((t) => t.id === tokenId);
    if (!found) return false;
    found.revoked = true;
    this.addAudit(actor, "token:revoke", tokenId, "ok", `Revoked token ${found.prefix}…`);
    this.scheduleSave();
    return true;
  }

  public hasActiveTokens(): boolean {
    return this.tokens.some((t) => !t.revoked);
  }

  public isAuthRequiredForExternalNode(): boolean {
    return Boolean(process.env.SWARM_NODE_SECRET?.trim()) || this.tokens.length > 0;
  }

  public verifyNodeToken(candidate: string | null): boolean {
    if (!candidate) return false;
    if (verifyEnvNodeSecret(candidate)) return true;
    for (const rec of this.tokens) {
      if (rec.revoked) continue;
      if (verifySecret(candidate, rec.salt, rec.hash)) {
        rec.last_used_at = new Date().toISOString();
        this.scheduleSave();
        return true;
      }
    }
    return false;
  }

  public registerNode(input: Partial<NodeInfo> & { name: string }, actor = "operator"): NodeInfo {
    const info = createNodeInfo(input);
    const agent = this.attachAgent(info);
    if (this.running && info.authorized) {
      agent.start();
    } else {
      this.addLog("info", `Registered node ${info.node_id} (${info.name})`);
    }
    this.addAudit(
      actor,
      "node:register",
      info.node_id,
      "ok",
      `${info.name} (${info.source}, ${info.ram_mb} MB RAM)`
    );
    this.scheduleSave();
    return info;
  }

  public ingestHeartbeat(nodeId: string, payload: HeartbeatPayload): NodeInfo | null {
    const agent = this.agents.get(nodeId);
    const node = this.nodes[nodeId];
    if (!agent || !node) return null;
    agent.applyRealHeartbeat(payload);
    if (!agent.isRunning() && node.authorized) {
      // Mark running without overwriting real telemetry
      node.status = node.current_temp_c >= node.thermal_limit_c
        ? NodeStatus.THERMAL_THROTTLE
        : NodeStatus.ONLINE;
      node.health_score = computeNodeHealthScore(node);
    }
    this.scheduleSave();
    return node;
  }

  public toggleNode(nodeId: string, actor = "operator"): NodeInfo | null {
    const agent = this.agents.get(nodeId);
    const node = this.nodes[nodeId];
    if (!agent || !node) return null;

    if (agent.isRunning()) {
      agent.stop();
      this.addAudit(actor, "node:offline", nodeId, "ok", `${node.name} taken offline`);
    } else {
      if (!node.authorized) {
        this.addAudit(actor, "node:online", nodeId, "denied", `${node.name} is unauthorized`);
        return node;
      }
      agent.start();
      this.addAudit(actor, "node:online", nodeId, "ok", `${node.name} brought online`);
    }
    this.scheduleSave();
    return node;
  }

  public setNodeAuthorized(nodeId: string, authorized: boolean, actor = "operator"): NodeInfo | null {
    const agent = this.agents.get(nodeId);
    const node = this.nodes[nodeId];
    if (!agent || !node) return null;
    node.authorized = authorized;
    if (!authorized && agent.isRunning()) {
      agent.stop();
    }
    node.health_score = computeNodeHealthScore(node);
    this.addAudit(
      actor,
      authorized ? "node:authorize" : "node:deauthorize",
      nodeId,
      "ok",
      `${node.name} authorization set to ${authorized}`
    );
    this.scheduleSave();
    return node;
  }

  public injectFault(nodeId: string, actor = "operator"): NodeInfo | null {
    const agent = this.agents.get(nodeId);
    const node = this.nodes[nodeId];
    if (!agent || !node) return null;
    agent.injectThermalFault();
    this.addAudit(
      actor,
      "node:fault_inject",
      nodeId,
      "ok",
      `Thermal fault triggered on ${node.name} (${node.current_temp_c}°C)`
    );
    this.scheduleSave();
    return node;
  }

  public addModel(record: ModelRecord, actor = "operator"): ModelRecord {
    const idx = this.models.findIndex((m) => m.id === record.id);
    if (idx >= 0) {
      this.models[idx] = record;
    } else {
      this.models.push(record);
    }
    this.addAudit(actor, "model:register", record.id, "ok", `${record.name} (${record.backend})`);
    this.scheduleSave();
    return record;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    for (const agent of this.agents.values()) {
      if (agent.info.authorized) {
        agent.start();
      }
    }
    this.monitorTimer = setInterval(() => this.monitorTick(), 5000);
    this.monitorTimer.unref?.();
    this.addLog("success", `Swarm online — ${this.agents.size} phone node(s) synced`);
    this.scheduleSave();
  }

  public stop(): void {
    this.running = false;
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
    for (const agent of this.agents.values()) {
      agent.stop();
    }
    this.addLog("warn", "Swarm stopped — all nodes offline");
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.persistNow();
  }

  private monitorTick(): void {
    const now = Date.now();
    for (const [nid, node] of Object.entries(this.nodes)) {
      if (node.last_heartbeat) {
        const elapsedMs = now - new Date(node.last_heartbeat).getTime();
        if (elapsedMs > 20000 && node.status !== NodeStatus.OFFLINE) {
          this.addLog("error", `Node ${nid} heartbeat lost — marked offline`);
          node.status = NodeStatus.OFFLINE;
          node.health_score = 0;
          this.emitChange();
        }
      }
    }
  }

  public setScheduler(policy: string, actor = "operator"): SchedulerPolicyId | null {
    if (!isValidSchedulerPolicy(policy)) {
      return null;
    }
    this.activeScheduler = policy;
    const strategy = getSchedulerStrategy(policy);
    this.addLog("info", `Scheduler policy changed to ${strategy.label} (${strategy.id})`);
    this.addAudit(actor, "scheduler:change", strategy.id, "ok", strategy.label);
    this.scheduleSave();
    this.emitChange();
    return strategy.id;
  }

  public rankNodes(
    requiredCaps: Capability[],
    preferredCaps: Capability[] = [],
    excludeIds: Set<string> = new Set(),
    minRamMb = 0,
    minCores = 0,
    minStorageMb = 0
  ): NodeInfo[] {
    const strategy = getSchedulerStrategy(this.activeScheduler);
    const candidates: Array<{ score: number; node: NodeInfo }> = [];
    for (const node of Object.values(this.nodes)) {
      if (excludeIds.has(node.node_id)) continue;
      if (!isNodeAvailable(node)) continue;
      if (node.ram_mb < minRamMb) continue;
      if (node.cpu_cores < minCores) continue;
      if (node.storage_free_mb < minStorageMb) continue;
      const hasAllCaps = requiredCaps.every((cap) => node.capabilities.includes(cap));
      if (!hasAllCaps) continue;

      const score = strategy.score(node, { preferredCaps });
      candidates.push({ score, node });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates.map((c) => c.node);
  }

  private buildChunks(request: ReturnType<typeof normalizeJobRequest>): WorkChunk[] {
    if (request.mode === JobMode.IMAGE_SINGLE) {
      return [
        {
          chunk_id: crypto.randomUUID().slice(0, 8),
          index: 0,
          label: "Full Frame",
          kind: "single",
          node_id: null,
          node_name: null,
          reassigned_from: [],
          status: ChunkStatus.PENDING,
          attempts: 0,
          progress: 0,
          seed_used: null,
          duration_sec: 0,
          image_base64: null,
          image_mime: "image/svg+xml",
          error: null,
        },
      ];
    }

    if (request.mode === JobMode.IMAGE_TILES) {
      return [0, 1, 2, 3].map((idx) => ({
        chunk_id: crypto.randomUUID().slice(0, 8),
        index: idx,
        label: TILE_LABELS[idx],
        kind: "tile",
        node_id: null,
        node_name: null,
        reassigned_from: [],
        status: ChunkStatus.PENDING,
        attempts: 0,
        progress: 0,
        seed_used: null,
        duration_sec: 0,
        image_base64: null,
        image_mime: "image/svg+xml",
        error: null,
        grid_pos: { col: idx % 2, row: Math.floor(idx / 2), cols: 2, rows: 2 },
      }));
    }

    const total = request.frame_count;
    const stepStride = Math.max(1, Math.round(request.steps / total));
    return Array.from({ length: total }, (_, idx) => {
      const startStep = Math.max(0, Math.round(idx * stepStride * (1 - request.overlap_ratio)));
      const endStep = startStep + stepStride;
      return {
        chunk_id: crypto.randomUUID().slice(0, 8),
        index: idx,
        label: `Frame ${String(idx + 1).padStart(2, "0")}`,
        kind: "frame",
        node_id: null,
        node_name: null,
        reassigned_from: [],
        status: ChunkStatus.PENDING,
        attempts: 0,
        progress: 0,
        seed_used: null,
        duration_sec: 0,
        image_base64: null,
        image_mime: "image/svg+xml",
        error: null,
        frame_meta: {
          frame_index: idx,
          total_frames: total,
          t: total > 1 ? idx / (total - 1) : 0,
          latent_window: `S${startStep}–${endStep}`,
        },
      };
    });
  }

  public cancelJob(jobId: string, actor = "operator"): Job | null {
    const job = this.jobs[jobId];
    if (!job) return null;
    if (
      job.status === JobStatus.COMPLETED ||
      job.status === JobStatus.FAILED ||
      job.status === JobStatus.CANCELLED
    ) {
      return job;
    }
    this.cancelledJobs.add(jobId);
    job.status = JobStatus.CANCELLED;
    job.logs.push("Cancellation requested by operator");
    this.addAudit(actor, "job:cancel", jobId.slice(0, 8), "ok", "Cancelled active job");
    this.addLog("warn", `Job ${jobId.slice(0, 8)} cancelled`);
    this.scheduleSave();
    return job;
  }

  public retryJob(jobId: string, actor = "operator"): Promise<Job> | null {
    const original = this.jobs[jobId];
    if (!original) return null;
    this.addAudit(
      actor,
      "job:retry",
      jobId.slice(0, 8),
      "ok",
      `Retrying ${original.mode} job`
    );
    return this.submit(original.request, original.retry_count + 1);
  }

  private async runChunkWithFailover(
    job: Job,
    chunk: WorkChunk,
    baseSeed: number,
    preferredIndexOffset: number,
    recomputeProgress: () => void
  ): Promise<void> {
    const failedNodeIds = new Set<string>();
    const preferredCaps =
      job.mode === JobMode.VIDEO_LATENT ? [Capability.LATENT_PARALLEL] : [];
    const maxAttempts = 3;

    while (chunk.attempts < maxAttempts) {
      if (this.cancelledJobs.has(job.job_id)) {
        chunk.status = ChunkStatus.FAILED;
        chunk.error = "Cancelled";
        return;
      }

      const modelSpec = this.models.find(
        (m) => m.id === job.request.model || m.version === job.request.model
      );
      const minRamMb = modelSpec?.ram_required_mb ?? 0;
      const minCores = modelSpec?.min_cores ?? 0;
      const minStorageMb = modelSpec?.storage_required_mb ?? 0;

      let ranked = this.rankNodes(
        job.request.require_capabilities,
        preferredCaps,
        failedNodeIds,
        minRamMb,
        minCores,
        minStorageMb
      );

      // rankNodes naturally places idle, cool, low-load nodes first because
      // executeChunk increments load/active_chunks before the next chunk schedules.

      if (ranked.length === 0) {
        ranked = this.rankNodes(
          [Capability.SD_TXT2IMG],
          preferredCaps,
          failedNodeIds,
          minRamMb,
          minCores,
          minStorageMb
        );
      }

      if (ranked.length === 0) {
        chunk.status = ChunkStatus.FAILED;
        chunk.error = "No surviving nodes available";
        job.logs.push(`${chunk.label} failed — no surviving nodes`);
        return;
      }

      const target = ranked[0];
      const agent = this.agents.get(target.node_id);
      if (!agent) {
        failedNodeIds.add(target.node_id);
        continue;
      }

      chunk.attempts += 1;
      chunk.node_id = target.node_id;
      chunk.node_name = target.name;
      chunk.status = chunk.attempts > 1 ? ChunkStatus.REASSIGNED : ChunkStatus.RUNNING;
      chunk.progress = 0.05;
      if (!job.assigned_nodes.includes(target.node_id)) {
        job.assigned_nodes.push(target.node_id);
      }
      recomputeProgress();

      const res = await agent.executeChunk(
        chunk,
        job.request,
        baseSeed,
        () => this.cancelledJobs.has(job.job_id),
        (p) => {
          chunk.progress = p;
          recomputeProgress();
        }
      );

      if (res.cancelled) {
        chunk.status = ChunkStatus.FAILED;
        chunk.error = "Cancelled";
        recomputeProgress();
        return;
      }

      if (res.ok) {
        chunk.status = ChunkStatus.COMPLETED;
        chunk.progress = 1.0;
        chunk.seed_used = res.seedUsed;
        chunk.duration_sec = res.durationSec;
        chunk.image_base64 = res.imageBase64;
        chunk.image_mime = res.imageMime;
        chunk.error = null;
        job.logs.push(
          `${chunk.label} finished on ${target.name} in ${res.durationSec.toFixed(1)}s`
        );
        recomputeProgress();
        return;
      }

      failedNodeIds.add(target.node_id);
      chunk.reassigned_from.push(target.name);
      job.failovers += 1;
      this.totalFailovers += 1;
      chunk.status = ChunkStatus.REASSIGNED;
      chunk.error = res.error ?? "Node fault";
      const msg = `Failover: ${chunk.label} migrated off ${target.name} (${chunk.error})`;
      job.logs.push(msg);
      this.addLog("warn", msg);
    }

    chunk.status = ChunkStatus.FAILED;
    chunk.error = "Exceeded failover retry limit";
  }

  public async submit(rawRequest: JobRequest, retryCount = 0): Promise<Job> {
    const request = normalizeJobRequest(rawRequest);
    const baseSeed =
      request.seed !== null
        ? request.seed
        : Math.floor(Math.random() * (2 ** 31 - 1));

    const job: Job = {
      job_id: crypto.randomUUID(),
      request,
      mode: request.mode,
      status: JobStatus.PENDING,
      assigned_nodes: [],
      chunks: this.buildChunks(request),
      failovers: 0,
      retry_count: retryCount,
      created_at: new Date().toISOString(),
      started_at: null,
      completed_at: null,
      result: null,
      progress: 0,
      logs: [],
    };

    this.jobs[job.job_id] = job;
    this.totalJobs += 1;

    if (!request.prompt) {
      job.status = JobStatus.FAILED;
      job.result = {
        job_id: job.job_id,
        status: JobStatus.FAILED,
        node_id: null,
        image_path: null,
        image_base64: null,
        image_mime: "image/svg+xml",
        seed_used: null,
        duration_sec: 0,
        error: "Prompt cannot be empty",
        partial_results: [],
        metadata: {},
      };
      this.failedJobs += 1;
      this.scheduleSave();
      return job;
    }

    const modelSpec = this.models.find(
      (m) => m.id === request.model || m.version === request.model
    );
    const available = this.rankNodes(
      request.require_capabilities,
      [],
      new Set(),
      modelSpec?.ram_required_mb ?? 0,
      modelSpec?.min_cores ?? 0,
      modelSpec?.storage_required_mb ?? 0
    );
    if (available.length === 0) {
      const errorMsg = modelSpec
        ? `No available nodes meet ${modelSpec.name} requirements (${Math.round(
            modelSpec.ram_required_mb / 1024
          )}GB+ RAM, ${modelSpec.min_cores}+ cores)`
        : "No available nodes matching capabilities";
      job.status = JobStatus.FAILED;
      job.result = {
        job_id: job.job_id,
        status: JobStatus.FAILED,
        node_id: null,
        image_path: null,
        image_base64: null,
        image_mime: "image/svg+xml",
        seed_used: null,
        duration_sec: 0,
        error: errorMsg,
        partial_results: [],
        metadata: {},
      };
      this.failedJobs += 1;
      job.logs.push("No available nodes matching capabilities");
      this.addLog("error", `Job ${job.job_id.slice(0, 8)} failed — no available nodes`);
      this.scheduleSave();
      return job;
    }

    job.status = JobStatus.RUNNING;
    job.started_at = new Date().toISOString();
    const startTime = Date.now();
    this.addLog(
      "info",
      `Job ${job.job_id.slice(0, 8)} dispatched (${job.mode}, P${request.priority}) across ${Math.min(
        available.length,
        job.chunks.length
      )} node(s)`
    );

    const recomputeProgress = () => {
      if (job.chunks.length === 0) return;
      const sum = job.chunks.reduce((acc, c) => acc + c.progress, 0);
      job.progress = Number((sum / job.chunks.length).toFixed(2));
      this.emitChange();
    };

    // Bound concurrency to compatible nodes so a single high-RAM phone queues tiles cleanly
    const concurrency = Math.max(1, Math.min(available.length, job.chunks.length));
    let nextIdx = 0;
    const workers = Array.from({ length: concurrency }, async () => {
      while (nextIdx < job.chunks.length) {
        const idx = nextIdx++;
        const chunk = job.chunks[idx];
        await this.runChunkWithFailover(job, chunk, baseSeed, idx, recomputeProgress);
      }
    });
    await Promise.all(workers);

    const totalSec = (Date.now() - startTime) / 1000;
    const completedChunks = job.chunks.filter((c) => c.status === ChunkStatus.COMPLETED);
    const wasCancelled = this.cancelledJobs.delete(job.job_id);

    job.completed_at = new Date().toISOString();
    job.progress = 1.0;

    if (wasCancelled) {
      job.status = JobStatus.CANCELLED;
    } else if (completedChunks.length === job.chunks.length) {
      job.status = JobStatus.COMPLETED;
      this.completedJobs += 1;
      this.addLog(
        "success",
        `Job ${job.job_id.slice(0, 8)} completed in ${totalSec.toFixed(1)}s (${job.failovers} failover)`
      );
    } else if (completedChunks.length > 0) {
      job.status = JobStatus.PARTIAL;
      this.completedJobs += 1;
      this.addLog(
        "warn",
        `Job ${job.job_id.slice(0, 8)} partial — ${completedChunks.length}/${job.chunks.length} chunks`
      );
    } else {
      job.status = JobStatus.FAILED;
      this.failedJobs += 1;
      this.addLog("error", `Job ${job.job_id.slice(0, 8)} failed — all chunks lost`);
    }

    const firstChunk = completedChunks[0] ?? null;
    job.result = {
      job_id: job.job_id,
      status: job.status,
      node_id: firstChunk?.node_id ?? null,
      image_path: `demo_work/job_${job.job_id.slice(0, 8)}`,
      image_base64: firstChunk?.image_base64 ?? null,
      image_mime: "image/svg+xml",
      seed_used: baseSeed,
      duration_sec: totalSec,
      error:
        job.status === JobStatus.COMPLETED
          ? null
          : job.status === JobStatus.CANCELLED
          ? "Cancelled"
          : "Incomplete render",
      partial_results: [],
      metadata: {
        mode: job.mode,
        priority: request.priority,
        model: request.model,
        failovers: job.failovers,
        nodes_used: job.assigned_nodes.length,
      },
    };

    this.scheduleSave();
    this.emitChange();
    return job;
  }

  public async runDemo(): Promise<Job[]> {
    if (this.demoRunning) return [];
    if (!this.running) this.start();
    this.demoRunning = true;
    const results: Job[] = [];

    try {
      this.addLog("info", "Running distributed demo (4-tile image + 4-frame video latent)");
      results.push(
        await this.submit({
          prompt: DEMO_PROMPTS[0],
          mode: JobMode.IMAGE_TILES,
          width: 512,
          height: 512,
          steps: 20,
          cfg_scale: 7.5,
          priority: 8,
        })
      );
      results.push(
        await this.submit({
          prompt: DEMO_PROMPTS[2],
          mode: JobMode.VIDEO_LATENT,
          frame_count: 4,
          overlap_ratio: 0.25,
          width: 640,
          height: 360,
          steps: 20,
          cfg_scale: 7.5,
          priority: 7,
        })
      );
    } finally {
      this.demoRunning = false;
      this.emitChange();
    }
    return results;
  }

  public getAnalytics(): AnalyticsSummary {
    const nodeList = Object.values(this.nodes);
    const jobList = Object.values(this.jobs);
    const finished = jobList.filter(
      (j) => j.status === JobStatus.COMPLETED || j.status === JobStatus.PARTIAL
    );
    const cancelledJobs = jobList.filter((j) => j.status === JobStatus.CANCELLED).length;
    const avgDuration =
      finished.length > 0
        ? finished.reduce((acc, j) => acc + (j.result?.duration_sec ?? 0), 0) / finished.length
        : 0;
    const successRate =
      this.completedJobs + this.failedJobs > 0
        ? (this.completedJobs / (this.completedJobs + this.failedJobs)) * 100
        : 100;

    const onlineNodes = nodeList.filter((n) => n.status !== NodeStatus.OFFLINE);
    const avgHealth =
      onlineNodes.length > 0
        ? onlineNodes.reduce((acc, n) => acc + n.health_score, 0) / onlineNodes.length
        : 0;
    const avgTemp =
      onlineNodes.length > 0
        ? onlineNodes.reduce((acc, n) => acc + n.current_temp_c, 0) / onlineNodes.length
        : 0;

    const modeStats = (mode: JobMode) => {
      const list = jobList.filter((j) => j.mode === mode && j.result);
      return {
        count: list.length,
        avg_duration_sec:
          list.length > 0
            ? Number(
                (
                  list.reduce((a, b) => a + (b.result?.duration_sec ?? 0), 0) / list.length
                ).toFixed(2)
              )
            : 0,
      };
    };

    return {
      total_jobs: this.totalJobs,
      completed_jobs: this.completedJobs,
      failed_jobs: this.failedJobs,
      cancelled_jobs: cancelledJobs,
      success_rate_pct: Number(successRate.toFixed(1)),
      avg_duration_sec: Number(avgDuration.toFixed(2)),
      total_failovers: this.totalFailovers,
      avg_health_score: Math.round(avgHealth),
      avg_temp_c: Number(avgTemp.toFixed(1)),
      total_ram_mb: nodeList.reduce((a, n) => a + n.ram_mb, 0),
      free_ram_mb: nodeList.reduce((a, n) => a + n.ram_free_mb, 0),
      by_mode: {
        [JobMode.IMAGE_SINGLE]: modeStats(JobMode.IMAGE_SINGLE),
        [JobMode.IMAGE_TILES]: modeStats(JobMode.IMAGE_TILES),
        [JobMode.VIDEO_LATENT]: modeStats(JobMode.VIDEO_LATENT),
      },
      node_performance: nodeList.map((n) => ({
        node_id: n.node_id,
        name: n.name,
        health_score: n.health_score,
        jobs_completed: n.jobs_completed,
        jobs_failed: n.jobs_failed,
        temp_c: n.current_temp_c,
        load_pct: Math.round(n.load * 100),
        source: n.source,
      })),
    };
  }

  public getSnapshot(): SwarmState {
    const nodeList = Object.values(this.nodes);
    return {
      running: this.running,
      demo_running: this.demoRunning,
      ws_clients: this.wsClientCountProvider(),
      persistence: {
        adapter: this.storage.name,
        path: this.storage.location,
        last_saved_at: this.lastSavedAt,
      },
      env_node_auth_enabled: Boolean(process.env.SWARM_NODE_SECRET?.trim()),
      nodes: { ...this.nodes },
      jobs: { ...this.jobs },
      models: this.models.map((m) => evaluateModelCompatibility(m, nodeList)),
      backends: DEFAULT_BACKENDS,
      tokens: this.tokens.map(toPublicToken),
      audit_logs: [...this.auditLogs],
      analytics: this.getAnalytics(),
      active_scheduler: this.activeScheduler,
      schedulers: listSchedulerDescriptors(),
      total_jobs: this.totalJobs,
      completed_jobs: this.completedJobs,
      failed_jobs: this.failedJobs,
      total_failovers: this.totalFailovers,
      logs: [...this.logs],
    };
  }

  public getNodeCount(): number {
    return Object.keys(this.nodes).length;
  }
}

export function createDemoSwarm(storage?: StorageAdapter): PhantomSwarm {
  const swarm = new PhantomSwarm(storage);

  // Only seed the 4 simulated demo phones when storage has no nodes yet
  if (swarm.getNodeCount() === 0) {
    const demoNodes: Array<Partial<NodeInfo> & { name: string }> = [
      {
        name: "Pixel-3a-Ghost",
        host: "10.0.0.11",
        cpu_cores: 8,
        ram_mb: 4096,
        storage_total_mb: 64000,
        storage_free_mb: 22400,
        battery_pct: 91,
        charging: true,
        arch: "arm64-v8a",
        android_version: "12",
        accelerators: ["cpu-neon"],
        thermal_limit_c: 72.0,
        capabilities: [Capability.SD_TXT2IMG, Capability.LLM_INFERENCE],
        source: "simulated",
        metadata: { generation: "2019", soc: "Snapdragon 670", condition: "Dead screen" },
      },
      {
        name: "Redmi-Note-8-Phantom",
        host: "10.0.0.12",
        cpu_cores: 8,
        ram_mb: 4096,
        storage_total_mb: 64000,
        storage_free_mb: 18500,
        battery_pct: 100,
        charging: true,
        arch: "arm64-v8a",
        android_version: "11",
        accelerators: ["cpu-neon", "vulkan"],
        thermal_limit_c: 78.0,
        capabilities: [Capability.SD_TXT2IMG, Capability.VAE_DECODE],
        source: "simulated",
        metadata: { generation: "2019", soc: "Snapdragon 665", condition: "No battery" },
      },
      {
        name: "Galaxy-A50-Spectre",
        host: "10.0.0.13",
        cpu_cores: 8,
        ram_mb: 6144,
        storage_total_mb: 128000,
        storage_free_mb: 58000,
        battery_pct: 84,
        charging: true,
        arch: "arm64-v8a",
        android_version: "11",
        accelerators: ["cpu-neon", "nnapi"],
        thermal_limit_c: 80.0,
        capabilities: [
          Capability.SD_TXT2IMG,
          Capability.SD_IMG2IMG,
          Capability.UPSCALE,
          Capability.LLM_INFERENCE,
        ],
        source: "simulated",
        metadata: { generation: "2019", soc: "Exynos 9610", condition: "Cracked AMOLED" },
      },
      {
        name: "Moto-G-Power-Echo",
        host: "10.0.0.14",
        cpu_cores: 8,
        ram_mb: 4096,
        storage_total_mb: 64000,
        storage_free_mb: 31000,
        battery_pct: 78,
        charging: true,
        arch: "arm64-v8a",
        android_version: "10",
        accelerators: ["cpu-neon"],
        thermal_limit_c: 75.0,
        capabilities: [Capability.SD_TXT2IMG, Capability.LATENT_PARALLEL],
        source: "simulated",
        metadata: { generation: "2020", soc: "Snapdragon 665", condition: "Dead camera" },
      },
    ];

    for (const n of demoNodes) {
      swarm.registerNode(n, "bootstrap");
    }
  }

  return swarm;
}
