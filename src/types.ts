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

export const ALL_CAPABILITIES: Capability[] = [
  Capability.SD_TXT2IMG,
  Capability.SD_IMG2IMG,
  Capability.LLM_INFERENCE,
  Capability.LATENT_PARALLEL,
  Capability.VAE_DECODE,
  Capability.UPSCALE,
];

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
  load: number;
  active_chunks: number;
  network_latency_ms: number;
  health_score: number;
  source: "simulated" | "real";
  authorized: boolean;
  last_heartbeat: string | null;
  jobs_completed: number;
  jobs_failed: number;
  version: string;
  metadata: Record<string, string | number | boolean>;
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
  request: {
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
  };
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

export interface ModelCompatibilityView {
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
