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

export enum Capability {
  SD_TXT2IMG = "sd_txt2img",
  SD_IMG2IMG = "sd_img2img",
  LLM_INFERENCE = "llm_inference",
  LATENT_PARALLEL = "latent_parallel",
  VAE_DECODE = "vae_decode",
  UPSCALE = "upscale",
}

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
  ram_mb: number;
  thermal_limit_c: number;
  current_temp_c: number;
  load: number;
  last_heartbeat: string | null;
  jobs_completed: number;
  jobs_failed: number;
  version: string;
  metadata: Record<string, string | number | boolean>;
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
    width: number;
    height: number;
    steps: number;
    cfg_scale: number;
    seed: number | null;
    model: string;
    priority: number;
    require_capabilities: Capability[];
    max_nodes: number;
    timeout_sec: number;
  };
  status: JobStatus;
  assigned_nodes: string[];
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

export interface SwarmState {
  running: boolean;
  demo_running: boolean;
  nodes: Record<string, NodeInfo>;
  jobs: Record<string, Job>;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  logs: LogEntry[];
}
