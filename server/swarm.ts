/**
 * Phantom Swarm — Core Orchestrator
 * Ported from orchestrator/swarm.py & orchestrator/main.py
 */

import crypto from "node:crypto";
import {
  Capability,
  Job,
  JobRequest,
  JobStatus,
  LogEntry,
  NodeInfo,
  NodeStatus,
  SwarmState,
  createNodeInfo,
  isNodeAvailable,
  normalizeJobRequest,
} from "./models.ts";
import { NodeAgent } from "./nodeAgent.ts";

export const DEMO_PROMPTS = [
  "A cinematic wide shot of an ancient library floating in deep space, golden light, volumetric clouds, 8k",
  "Futuristic city at night under a nebula sky, neon reflections on wet streets, cyberpunk, highly detailed",
  "A single dead smartphone glowing with internal constellation of stars, dark background, symbolic",
];

export class PhantomSwarm {
  public state: SwarmState = {
    running: false,
    demo_running: false,
    nodes: {},
    jobs: {},
    total_jobs: 0,
    completed_jobs: 0,
    failed_jobs: 0,
    logs: [],
  };

  private agents = new Map<string, NodeAgent>();
  private monitorTimer: ReturnType<typeof setInterval> | null = null;

  public addLog(level: LogEntry["level"], message: string): void {
    const entry: LogEntry = {
      id: crypto.randomUUID().slice(0, 8),
      timestamp: new Date().toISOString(),
      level,
      message,
    };
    this.state.logs.unshift(entry);
    if (this.state.logs.length > 80) {
      this.state.logs.length = 80;
    }
  }

  public registerNode(input: Partial<NodeInfo> & { name: string }): NodeInfo {
    const info = createNodeInfo(input);
    const agent = new NodeAgent(info, (level, msg) => this.addLog(level, msg));
    this.agents.set(info.node_id, agent);
    this.state.nodes[info.node_id] = info;
    if (this.state.running) {
      agent.start();
    } else {
      this.addLog("info", `Registered node ${info.node_id} (${info.name})`);
    }
    return info;
  }

  public toggleNode(nodeId: string): NodeInfo | null {
    const agent = this.agents.get(nodeId);
    const node = this.state.nodes[nodeId];
    if (!agent || !node) return null;

    if (agent.isRunning()) {
      agent.stop();
    } else {
      agent.start();
    }
    return node;
  }

  public start(): void {
    if (this.state.running) return;
    this.state.running = true;
    for (const agent of this.agents.values()) {
      agent.start();
    }
    this.monitorTimer = setInterval(() => this.monitorTick(), 5000);
    this.addLog(
      "success",
      `PHANTOM SWARM ONLINE — ${this.agents.size} node(s) registered · Cloud Dynasty`
    );
  }

  public stop(): void {
    this.state.running = false;
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
    for (const agent of this.agents.values()) {
      agent.stop();
    }
    this.addLog("warn", "PHANTOM SWARM STOPPED — All nodes offline");
  }

  private monitorTick(): void {
    const now = Date.now();
    for (const [nid, node] of Object.entries(this.state.nodes)) {
      if (node.last_heartbeat) {
        const elapsedMs = now - new Date(node.last_heartbeat).getTime();
        if (elapsedMs > 15000 && node.status !== NodeStatus.OFFLINE) {
          this.addLog("error", `Node ${nid} heartbeat lost → OFFLINE`);
          node.status = NodeStatus.OFFLINE;
        }
      }
    }
  }

  private selectNodes(request: ReturnType<typeof normalizeJobRequest>): NodeInfo[] {
    const candidates: Array<{ score: number; node: NodeInfo }> = [];
    for (const node of Object.values(this.state.nodes)) {
      if (!isNodeAvailable(node)) continue;
      const hasAllCaps = request.require_capabilities.every((cap) =>
        node.capabilities.includes(cap)
      );
      if (!hasAllCaps) continue;

      // Score: lower load + cooler = better
      const score =
        (1.0 - node.load) * 0.6 +
        ((node.thermal_limit_c - node.current_temp_c) / node.thermal_limit_c) * 0.4;
      candidates.push({ score, node });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, request.max_nodes).map((c) => c.node);
  }

  public async submit(rawRequest: JobRequest): Promise<Job> {
    const request = normalizeJobRequest(rawRequest);
    const job: Job = {
      job_id: crypto.randomUUID(),
      request,
      status: JobStatus.PENDING,
      assigned_nodes: [],
      created_at: new Date().toISOString(),
      started_at: null,
      completed_at: null,
      result: null,
      progress: 0,
      logs: [],
    };

    this.state.jobs[job.job_id] = job;
    this.state.total_jobs += 1;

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
      this.state.failed_jobs += 1;
      return job;
    }

    const nodes = this.selectNodes(request);
    if (nodes.length === 0) {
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
        error: "No available nodes matching capabilities",
        partial_results: [],
        metadata: {},
      };
      this.state.failed_jobs += 1;
      job.logs.push("Failed: No available nodes matching capabilities");
      this.addLog("error", `Job ${job.job_id.slice(0, 8)} failed: no available nodes`);
      return job;
    }

    job.assigned_nodes = nodes.map((n) => n.node_id);
    job.status = JobStatus.SCHEDULED;
    job.started_at = new Date().toISOString();
    job.status = JobStatus.RUNNING;
    job.logs.push(`Scheduled on ${nodes.length} node(s): ${job.assigned_nodes.join(", ")}`);

    const primary = nodes[0];
    const agent = this.agents.get(primary.node_id);
    if (!agent) {
      job.status = JobStatus.FAILED;
      this.state.failed_jobs += 1;
      return job;
    }

    this.addLog(
      "info",
      `Job ${job.job_id.slice(0, 8)} → Node ${primary.node_id} (${primary.name})`
    );

    const result = await agent.executeJob(job.job_id, request, (progress) => {
      job.progress = progress;
    });

    job.result = result;
    job.completed_at = new Date().toISOString();
    job.progress = 1.0;

    if (result.status === JobStatus.COMPLETED) {
      job.status = JobStatus.COMPLETED;
      this.state.completed_jobs += 1;
      job.logs.push(`Completed in ${result.duration_sec.toFixed(2)}s (seed ${result.seed_used})`);
      this.addLog(
        "success",
        `✓ Job ${job.job_id.slice(0, 8)} completed in ${result.duration_sec.toFixed(1)}s`
      );
    } else {
      job.status = JobStatus.FAILED;
      this.state.failed_jobs += 1;
      job.logs.push(`Failed: ${result.error ?? "Unknown error"}`);
      this.addLog(
        "error",
        `✗ Job ${job.job_id.slice(0, 8)} failed: ${result.error ?? "Unknown error"}`
      );
    }

    return job;
  }

  public async runDemo(): Promise<Job[]> {
    if (this.state.demo_running) return [];
    if (!this.state.running) {
      this.start();
    }
    this.state.demo_running = true;
    const results: Job[] = [];

    try {
      this.addLog("info", "Starting automated 3-prompt Cloud Dynasty demo");
      for (const prompt of DEMO_PROMPTS) {
        const job = await this.submit({
          prompt,
          negative_prompt: "blurry, low quality, text, watermark",
          width: 512,
          height: 512,
          steps: 20,
          cfg_scale: 7.5,
          priority: 7,
        });
        results.push(job);
      }
      this.addLog(
        "success",
        `Demo complete — Total: ${this.state.total_jobs} | Completed: ${this.state.completed_jobs} | Failed: ${this.state.failed_jobs}`
      );
    } finally {
      this.state.demo_running = false;
    }

    return results;
  }

  public getSnapshot(): SwarmState {
    return {
      running: this.state.running,
      demo_running: this.state.demo_running,
      nodes: { ...this.state.nodes },
      jobs: { ...this.state.jobs },
      total_jobs: this.state.total_jobs,
      completed_jobs: this.state.completed_jobs,
      failed_jobs: this.state.failed_jobs,
      logs: [...this.state.logs],
    };
  }
}

export function createDemoSwarm(): PhantomSwarm {
  const swarm = new PhantomSwarm();

  const demoNodes: Array<Partial<NodeInfo> & { name: string }> = [
    {
      name: "Pixel-3a-Ghost",
      host: "10.0.0.11",
      cpu_cores: 8,
      ram_mb: 4096,
      thermal_limit_c: 72.0,
      capabilities: [Capability.SD_TXT2IMG, Capability.LLM_INFERENCE],
      metadata: { generation: "2019", soc: "Snapdragon 670" },
    },
    {
      name: "Redmi-Note-8-Phantom",
      host: "10.0.0.12",
      cpu_cores: 8,
      ram_mb: 4096,
      thermal_limit_c: 78.0,
      capabilities: [Capability.SD_TXT2IMG, Capability.VAE_DECODE],
      metadata: { generation: "2019", soc: "Snapdragon 665" },
    },
    {
      name: "Galaxy-A50-Spectre",
      host: "10.0.0.13",
      cpu_cores: 8,
      ram_mb: 6144,
      thermal_limit_c: 80.0,
      capabilities: [
        Capability.SD_TXT2IMG,
        Capability.SD_IMG2IMG,
        Capability.UPSCALE,
      ],
      metadata: { generation: "2019", soc: "Exynos 9610" },
    },
    {
      name: "Moto-G-Power-Echo",
      host: "10.0.0.14",
      cpu_cores: 8,
      ram_mb: 4096,
      thermal_limit_c: 75.0,
      capabilities: [Capability.SD_TXT2IMG, Capability.LATENT_PARALLEL],
      metadata: { generation: "2020", soc: "Snapdragon 665" },
    },
  ];

  for (const n of demoNodes) {
    swarm.registerNode(n);
  }

  return swarm;
}
