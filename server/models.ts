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

export enum Capability {
  SD_TXT2IMG = "sd_txt2img",
  SD_IMG2IMG = "sd_img2img",
  LLM_INFERENCE = "llm_inference",
  LATENT_PARALLEL = "latent_parallel",
  VAE_DECODE = "vae_decode",
  UPSCALE = "upscale",
}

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
  load: number; // 0.0 – 1.0
  last_heartbeat: string | null;
  jobs_completed: number;
  jobs_failed: number;
  version: string;
  metadata: Record<string, string | number | boolean>;
}

export interface JobRequest {
  prompt: string;
  negative_prompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfg_scale?: number;
  seed?: number | null;
  model?: string;
  priority?: number; // 1–10
  require_capabilities?: Capability[];
  max_nodes?: number;
  timeout_sec?: number;
}

export interface NormalizedJobRequest {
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

export function isNodeAvailable(node: NodeInfo): boolean {
  return (
    (node.status === NodeStatus.ONLINE || node.status === NodeStatus.DEGRADED) &&
    node.load < 0.9
  );
}

export function createNodeInfo(
  input: Partial<NodeInfo> & { name: string }
): NodeInfo {
  return {
    node_id: input.node_id ?? crypto.randomUUID().slice(0, 8),
    name: input.name,
    host: input.host ?? "127.0.0.1",
    port: input.port ?? 8080,
    status: input.status ?? NodeStatus.OFFLINE,
    capabilities: input.capabilities ?? [],
    cpu_cores: input.cpu_cores ?? 4,
    ram_mb: input.ram_mb ?? 4096,
    thermal_limit_c: input.thermal_limit_c ?? 75.0,
    current_temp_c: input.current_temp_c ?? 35.0,
    load: input.load ?? 0.0,
    last_heartbeat: input.last_heartbeat ?? null,
    jobs_completed: input.jobs_completed ?? 0,
    jobs_failed: input.jobs_failed ?? 0,
    version: input.version ?? "0.1.0",
    metadata: input.metadata ?? {},
  };
}

export function normalizeJobRequest(input: JobRequest): NormalizedJobRequest {
  const width = Math.max(128, Math.min(1024, Math.round(Number(input.width) || 512)));
  const height = Math.max(128, Math.min(1024, Math.round(Number(input.height) || 512)));
  const steps = Math.max(1, Math.min(60, Math.round(Number(input.steps) || 20)));
  const cfg_scale = Math.max(1, Math.min(20, Number(input.cfg_scale) || 7.0));
  const priority = Math.max(1, Math.min(10, Math.round(Number(input.priority) || 5)));
  const max_nodes = Math.max(1, Math.min(8, Math.round(Number(input.max_nodes) || 4)));
  const seed =
    input.seed === null || input.seed === undefined || input.seed === ("" as unknown as number)
      ? null
      : Math.max(0, Math.floor(Number(input.seed)));

  return {
    prompt: String(input.prompt || "").trim(),
    negative_prompt: String(input.negative_prompt || "").trim(),
    width,
    height,
    steps,
    cfg_scale,
    seed: Number.isFinite(seed) ? seed : null,
    model: String(input.model || "sd1.5"),
    priority,
    require_capabilities:
      Array.isArray(input.require_capabilities) && input.require_capabilities.length > 0
        ? input.require_capabilities
        : [Capability.SD_TXT2IMG],
    max_nodes,
    timeout_sec: Number(input.timeout_sec) || 600,
  };
}
