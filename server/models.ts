/**
 * Phantom Swarm — Core Data Models
 * Cloud Dynasty · Infinity Dynasty
 */

import crypto from "node:crypto";

export enum NodeStatus {
  ONLINE = "online",
  OFFLINE = "offline",
  BUSY = "busy",
  THERMAL_THROTTLE = "thermal_throttle",
  DEGRADED = "degraded",
  RECOVERING = "recovering",
}

export enum JobStatus {
  PENDING = "pending",
  SCHEDULED = "scheduled",
  RUNNING = "running",
  COMPLETED = "completed",
  FAILED = "failed",
  CANCELLED = "cancelled",
  PARTIAL = "partial",
}

export enum JobMode {
  IMAGE_SINGLE = "image_single",
  IMAGE_TILES = "image_tiles",
  VIDEO_LATENT = "video_latent",
}

export enum ChunkStatus {
  PENDING = "pending",
  RUNNING = "running",
  REASSIGNED = "reassigned",
  COMPLETED = "completed",
  FAILED = "failed",
}

export enum Capability {
  SD_TXT2IMG = "sd_txt2img",
  SD_IMG2IMG = "sd_img2img",
  LLM_INFERENCE = "llm_inference",
  LATENT_PARALLEL = "latent_parallel",
  VAE_DECODE = "vae_decode",
  UPSCALE = "upscale",
}

export type BackendId =
  | "simulated-svg"
  | "stable-diffusion.cpp"
  | "llama.cpp"
  | "onnx-runtime";

export interface NodeInfo {
  node_id: string;
  name: string;
  host: string;
  port: number;
  status: NodeStatus;
  capabilities: Capability[];
  cpu_cores: number;
  cpu_usage_pct: number;
  ram_mb: number;
  ram_free_mb: number;
  storage_total_mb: number;
  storage_free_mb: number;
  battery_pct: number;
  charging: boolean;
  arch: string;
  android_version: string;
  accelerators: string[];
  thermal_limit_c: number;
  current_temp_c: number;
  load: number; // 0.0 – 1.0
  active_chunks: number;
  network_latency_ms: number;
  health_score: number; // 0 – 100
  source: "simulated" | "real";
  authorized: boolean;
  last_heartbeat: string | null;
  jobs_completed: number;
  jobs_failed: number;
  version: string;
  metadata: Record<string, string | number | boolean>;
}

export interface HeartbeatPayload {
  cpu_usage_pct?: number;
  ram_free_mb?: number;
  storage_free_mb?: number;
  battery_pct?: number;
  charging?: boolean;
  current_temp_c?: number;
  network_latency_ms?: number;
  load?: number;
  accelerators?: string[];
  capabilities?: Capability[];
  arch?: string;
  android_version?: string;
}

export interface JobRequest {
  prompt: string;
  negative_prompt?: string;
  mode?: JobMode;
  width?: number;
  height?: number;
  steps?: number;
  cfg_scale?: number;
  seed?: number | null;
  model?: string;
  priority?: number; // 1–10
  require_capabilities?: Capability[];
  max_nodes?: number;
  frame_count?: number; // 4 or 8
  overlap_ratio?: number; // 0.1 – 0.5
  timeout_sec?: number;
}

export interface NormalizedJobRequest {
  prompt: string;
  negative_prompt: string;
  mode: JobMode;
  width: number;
  height: number;
  steps: number;
  cfg_scale: number;
  seed: number | null;
  model: string;
  priority: number;
  require_capabilities: Capability[];
  max_nodes: number;
  frame_count: number;
  overlap_ratio: number;
  timeout_sec: number;
}

export interface WorkChunk {
  chunk_id: string;
  index: number;
  label: string;
  kind: "tile" | "frame" | "single";
  node_id: string | null;
  node_name: string | null;
  reassigned_from: string[];
  status: ChunkStatus;
  attempts: number;
  progress: number;
  seed_used: number | null;
  duration_sec: number;
  image_base64: string | null;
  image_mime: string;
  error: string | null;
  grid_pos?: { col: number; row: number; cols: number; rows: number };
  frame_meta?: { frame_index: number; total_frames: number; t: number; latent_window: string };
}

export interface JobResult {
  job_id: string;
  status: JobStatus;
  node_id: string | null;
  image_path: string | null;
  image_base64: string | null;
  image_mime: string;
  seed_used: number | null;
  duration_sec: number;
  error: string | null;
  partial_results: Array<Record<string, unknown>>;
  metadata: Record<string, unknown>;
}

export interface Job {
  job_id: string;
  request: NormalizedJobRequest;
  mode: JobMode;
  status: JobStatus;
  assigned_nodes: string[];
  chunks: WorkChunk[];
  failovers: number;
  retry_count: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  result: JobResult | null;
  progress: number;
  logs: string[];
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: "info" | "success" | "warn" | "error";
  message: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  status: "ok" | "denied" | "error";
  detail: string;
}

export interface ModelRecord {
  id: string;
  name: string;
  backend: BackendId;
  task: "image" | "llm" | "embedding" | "video";
  quantization: string;
  ram_required_mb: number;
  storage_required_mb: number;
  min_cores: number;
  required_capability: Capability;
  version: string;
  availability: "simulated" | "requires_weights" | "installed";
  notes: string;
}

export interface ModelCompatibilityView extends ModelRecord {
  compatible_node_ids: string[];
  compatible_node_count: number;
}

export interface BackendDescriptor {
  id: BackendId;
  label: string;
  status: "active" | "requires_binary";
  tasks: string[];
  notes: string;
  binary_name: string;
}

export interface DeviceTokenRecord {
  id: string;
  label: string;
  prefix: string;
  salt: string;
  hash: string;
  created_at: string;
  last_used_at: string | null;
  revoked: boolean;
}

export interface PublicDeviceToken {
  id: string;
  label: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked: boolean;
}

export interface AnalyticsSummary {
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  cancelled_jobs: number;
  success_rate_pct: number;
  avg_duration_sec: number;
  total_failovers: number;
  avg_health_score: number;
  avg_temp_c: number;
  total_ram_mb: number;
  free_ram_mb: number;
  by_mode: Record<JobMode, { count: number; avg_duration_sec: number }>;
  node_performance: Array<{
    node_id: string;
    name: string;
    health_score: number;
    jobs_completed: number;
    jobs_failed: number;
    temp_c: number;
    load_pct: number;
    source: "simulated" | "real";
  }>;
}

export interface SwarmState {
  running: boolean;
  demo_running: boolean;
  ws_clients: number;
  persistence: {
    adapter: string;
    path: string;
    last_saved_at: string | null;
  };
  env_node_auth_enabled: boolean;
  nodes: Record<string, NodeInfo>;
  jobs: Record<string, Job>;
  models: ModelCompatibilityView[];
  backends: BackendDescriptor[];
  tokens: PublicDeviceToken[];
  audit_logs: AuditEntry[];
  analytics: AnalyticsSummary;
  active_scheduler: "balanced" | "coolest-first" | "fastest-first";
  schedulers: Array<{
    id: "balanced" | "coolest-first" | "fastest-first";
    label: string;
    description: string;
  }>;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  total_failovers: number;
  logs: LogEntry[];
}

export function computeNodeHealthScore(node: NodeInfo): number {
  if (node.status === NodeStatus.OFFLINE) return 0;
  const thermalHeadroom = Math.max(
    0,
    Math.min(1, (node.thermal_limit_c - node.current_temp_c) / 45)
  );
  const loadScore = Math.max(0, 1 - node.load);
  const latencyScore = Math.max(0, 1 - Math.min(node.network_latency_ms, 250) / 250);
  const totalJobs = node.jobs_completed + node.jobs_failed;
  const reliabilityScore =
    totalJobs > 0 ? node.jobs_completed / totalJobs : 1.0;
  const powerScore = node.charging
    ? 1.0
    : Math.max(0.1, Math.min(1, node.battery_pct / 100));
  const penalty =
    node.status === NodeStatus.THERMAL_THROTTLE
      ? 35
      : node.status === NodeStatus.DEGRADED
      ? 15
      : 0;

  const raw =
    thermalHeadroom * 28 +
    loadScore * 22 +
    reliabilityScore * 24 +
    latencyScore * 14 +
    powerScore * 12 -
    penalty;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function isNodeAvailable(node: NodeInfo): boolean {
  return (
    node.authorized &&
    (node.status === NodeStatus.ONLINE ||
      node.status === NodeStatus.DEGRADED ||
      node.status === NodeStatus.BUSY) &&
    node.load < 0.95
  );
}

export function createNodeInfo(
  input: Partial<NodeInfo> & { name: string }
): NodeInfo {
  const ramMb = Math.max(512, Math.min(65536, Math.round(Number(input.ram_mb) || 4096)));
  const storageTotalMb = Math.max(
    1024,
    Math.round(Number(input.storage_total_mb) || 64000)
  );
  const node: NodeInfo = {
    node_id: input.node_id ?? crypto.randomUUID().slice(0, 8),
    name: input.name,
    host: input.host ?? "127.0.0.1",
    port: input.port ?? 8080,
    status: input.status ?? NodeStatus.OFFLINE,
    capabilities: input.capabilities ?? [],
    cpu_cores: Math.max(1, Math.min(32, Math.round(Number(input.cpu_cores) || 4))),
    cpu_usage_pct: Number(input.cpu_usage_pct ?? 8),
    ram_mb: ramMb,
    ram_free_mb: Math.min(
      ramMb,
      Math.max(0, Math.round(Number(input.ram_free_mb) || ramMb * 0.65))
    ),
    storage_total_mb: storageTotalMb,
    storage_free_mb: Math.min(
      storageTotalMb,
      Math.max(0, Math.round(Number(input.storage_free_mb) || storageTotalMb * 0.45))
    ),
    battery_pct: Math.max(0, Math.min(100, Math.round(Number(input.battery_pct ?? 88)))),
    charging: input.charging ?? true,
    arch: input.arch ?? "arm64-v8a",
    android_version: input.android_version ?? "11",
    accelerators: input.accelerators ?? ["cpu-neon"],
    thermal_limit_c: Math.max(50, Math.min(100, Number(input.thermal_limit_c) || 75.0)),
    current_temp_c: Number(input.current_temp_c ?? 35.0),
    load: Number(input.load ?? 0.0),
    active_chunks: input.active_chunks ?? 0,
    network_latency_ms:
      input.network_latency_ms ?? Math.round(18 + Math.random() * 26),
    health_score: 0,
    source: input.source ?? "simulated",
    authorized: input.authorized ?? true,
    last_heartbeat: input.last_heartbeat ?? null,
    jobs_completed: input.jobs_completed ?? 0,
    jobs_failed: input.jobs_failed ?? 0,
    version: input.version ?? "0.3.0",
    metadata: input.metadata ?? {},
  };
  node.health_score = computeNodeHealthScore(node);
  return node;
}

export function normalizeJobRequest(input: JobRequest): NormalizedJobRequest {
  const mode = Object.values(JobMode).includes(input.mode as JobMode)
    ? (input.mode as JobMode)
    : JobMode.IMAGE_TILES;
  const width = Math.max(128, Math.min(1024, Math.round(Number(input.width) || 512)));
  const height = Math.max(128, Math.min(1024, Math.round(Number(input.height) || 512)));
  const steps = Math.max(1, Math.min(60, Math.round(Number(input.steps) || 20)));
  const cfg_scale = Math.max(1, Math.min(20, Number(input.cfg_scale) || 7.5));
  const priority = Math.max(1, Math.min(10, Math.round(Number(input.priority) || 5)));
  const max_nodes = Math.max(1, Math.min(8, Math.round(Number(input.max_nodes) || 4)));
  const frame_count = input.frame_count === 8 ? 8 : 4;
  const overlap_ratio = Math.max(0.05, Math.min(0.5, Number(input.overlap_ratio) || 0.25));
  const timeout_sec = Math.max(10, Math.min(3600, Math.round(Number(input.timeout_sec) || 600)));
  const seed =
    input.seed === null || input.seed === undefined || input.seed === ("" as unknown as number)
      ? null
      : Math.max(0, Math.floor(Number(input.seed)));
  const validCaps = new Set<string>(Object.values(Capability));
  const reqCaps = Array.isArray(input.require_capabilities)
    ? input.require_capabilities.filter((c): c is Capability => validCaps.has(c))
    : [];

  return {
    prompt: String(input.prompt || "").trim().slice(0, 1200),
    negative_prompt: String(input.negative_prompt || "").trim().slice(0, 600),
    mode,
    width,
    height,
    steps,
    cfg_scale,
    seed: Number.isFinite(seed) ? seed : null,
    model: String(input.model || "sd1.5-q4").trim().slice(0, 80),
    priority,
    require_capabilities: reqCaps.length > 0 ? reqCaps : [Capability.SD_TXT2IMG],
    max_nodes,
    frame_count,
    overlap_ratio,
    timeout_sec,
  };
}
