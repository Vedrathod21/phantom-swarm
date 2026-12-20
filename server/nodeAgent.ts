/**
 * Phantom Swarm — Simulated / Real Node Agent
 * Ported from orchestrator/node_agent.py
 * Generates Cloud Dynasty SVG emblem frames (zero native dependencies).
 */

import {
  NodeInfo,
  NodeStatus,
  NormalizedJobRequest,
  JobResult,
  JobStatus,
  isNodeAvailable,
} from "./models.ts";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class NodeAgent {
  public info: NodeInfo;
  private running = false;
  private currentJob: string | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private onLog?: (level: "info" | "success" | "warn" | "error", msg: string) => void;

  constructor(
    info: NodeInfo,
    onLog?: (level: "info" | "success" | "warn" | "error", msg: string) => void
  ) {
    this.info = info;
    this.onLog = onLog;
  }

  start(): void {
    if (this.running) return;
    this.info.status = NodeStatus.ONLINE;
    this.info.last_heartbeat = new Date().toISOString();
    this.running = true;
    this.heartbeatTimer = setInterval(() => this.heartbeatTick(), 2000);
    this.onLog?.("info", `[Node ${this.info.node_id}] ONLINE — ${this.info.name}`);
  }

  stop(): void {
    this.running = false;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.info.status = NodeStatus.OFFLINE;
    this.info.load = 0.0;
    this.onLog?.("warn", `[Node ${this.info.node_id}] OFFLINE — ${this.info.name}`);
  }

  isRunning(): boolean {
    return this.running;
  }

  private heartbeatTick(): void {
    if (!this.running) return;

    // Simulate thermal drift
    if (this.info.load > 0.5) {
      this.info.current_temp_c = Math.min(
        this.info.thermal_limit_c + 5,
        this.info.current_temp_c + randomRange(0.5, 2.0)
      );
    } else {
      this.info.current_temp_c = Math.max(
        30.0,
        this.info.current_temp_c - randomRange(0.2, 1.0)
      );
    }

    if (this.info.current_temp_c >= this.info.thermal_limit_c) {
      if (this.info.status !== NodeStatus.THERMAL_THROTTLE) {
        this.onLog?.(
          "warn",
          `[Node ${this.info.node_id}] THERMAL THROTTLE at ${this.info.current_temp_c.toFixed(1)}°C`
        );
      }
      this.info.status = NodeStatus.THERMAL_THROTTLE;
      this.info.load = Math.max(0.0, this.info.load - 0.1);
    } else if (
      this.info.status === NodeStatus.THERMAL_THROTTLE &&
      this.info.current_temp_c < this.info.thermal_limit_c - 10
    ) {
      this.info.status = NodeStatus.ONLINE;
      this.onLog?.("info", `[Node ${this.info.node_id}] Cooled down → ONLINE`);
    }

    this.info.last_heartbeat = new Date().toISOString();
  }

  async executeJob(
    jobId: string,
    request: NormalizedJobRequest,
    onProgress?: (progress: number) => void
  ): Promise<JobResult> {
    if (!isNodeAvailable(this.info)) {
      return {
        job_id: jobId,
        status: JobStatus.FAILED,
        node_id: this.info.node_id,
        image_path: null,
        image_base64: null,
        image_mime: "image/svg+xml",
        seed_used: null,
        duration_sec: 0,
        error: `Node not available: ${this.info.status}`,
        partial_results: [],
        metadata: {},
      };
    }

    this.info.status = NodeStatus.BUSY;
    this.info.load = Math.min(1.0, this.info.load + 0.4);
    this.currentJob = jobId;
    const start = Date.now();

    try {
      // Simulate compute time proportional to steps and resolution
      const baseTime =
        (request.steps / 20.0) *
        ((request.width * request.height) / (512 * 512)) *
        3.0;
      // Heterogeneous: slower phones take longer
      const speedFactor = 4.0 / Math.max(1, this.info.cpu_cores);
      let duration = baseTime * speedFactor * randomRange(0.8, 1.3);

      // Thermal bump during compute
      this.info.current_temp_c = Math.min(
        this.info.thermal_limit_c + 2,
        this.info.current_temp_c + randomRange(1.5, 4.5)
      );

      // First compute phase
      onProgress?.(0.25);
      await sleep(Math.min(duration * 0.4, 1.2) * 1000);

      // Thermal check mid-job
      if (this.info.current_temp_c > this.info.thermal_limit_c - 5) {
        duration *= 1.5;
        this.info.status = NodeStatus.THERMAL_THROTTLE;
        this.onLog?.(
          "warn",
          `[Node ${this.info.node_id}] Mid-job thermal throttle (${this.info.current_temp_c.toFixed(1)}°C)`
        );
      }

      // Second compute phase
      onProgress?.(0.7);
      await sleep(Math.min(duration * 0.6, 1.8) * 1000);

      const seed =
        request.seed !== null
          ? request.seed
          : Math.floor(Math.random() * (2 ** 31 - 1));

      const { virtualPath, base64 } = this.generatePlaceholderSvg(
        jobId,
        request.prompt,
        request.width,
        request.height,
        seed
      );

      this.info.jobs_completed += 1;
      onProgress?.(1.0);

      return {
        job_id: jobId,
        status: JobStatus.COMPLETED,
        node_id: this.info.node_id,
        image_path: virtualPath,
        image_base64: base64,
        image_mime: "image/svg+xml",
        seed_used: seed,
        duration_sec: (Date.now() - start) / 1000,
        error: null,
        partial_results: [],
        metadata: {
          node_name: this.info.name,
          soc: this.info.metadata.soc ?? "Unknown",
          temp_c: Number(this.info.current_temp_c.toFixed(1)),
          prompt: request.prompt.slice(0, 80),
        },
      };
    } catch (err) {
      this.info.jobs_failed += 1;
      return {
        job_id: jobId,
        status: JobStatus.FAILED,
        node_id: this.info.node_id,
        image_path: null,
        image_base64: null,
        image_mime: "image/svg+xml",
        seed_used: null,
        duration_sec: (Date.now() - start) / 1000,
        error: err instanceof Error ? err.message : String(err),
        partial_results: [],
        metadata: {},
      };
    } finally {
      this.info.load = Math.max(0.0, this.info.load - 0.4);
      if (this.info.status === NodeStatus.BUSY) {
        this.info.status = NodeStatus.ONLINE;
      }
      this.currentJob = null;
    }
  }

  private generatePlaceholderSvg(
    jobId: string,
    prompt: string,
    w: number,
    h: number,
    seed: number
  ): { virtualPath: string; base64: string } {
    const virtualPath = `demo_work/node_${this.info.node_id}/${jobId}_${this.info.node_id}.svg`;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) / 6;
    const innerR = r / 2;
    const snippet =
      prompt.length > 56 ? `${prompt.slice(0, 56)}…` : prompt;

    // Deterministic subtle starfield accents from seed
    let rng = seed || 1337;
    const nextRand = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng / 4294967296;
    };

    const stars: string[] = [];
    for (let i = 0; i < 24; i++) {
      const sx = (nextRand() * w).toFixed(1);
      const sy = (nextRand() * h).toFixed(1);
      const sr = (0.7 + nextRand() * 1.4).toFixed(1);
      const opacity = (0.2 + nextRand() * 0.5).toFixed(2);
      const color = i % 5 === 0 ? "#C8A96B" : "#315D91";
      stars.push(
        `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${color}" opacity="${opacity}" />`
      );
    }

    const titleSize = Math.max(14, Math.round(Math.min(w, h) * 0.042));
    const metaSize = Math.max(10, Math.round(Math.min(w, h) * 0.025));

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse">
      <line x1="0" y1="0" x2="4" y2="0" stroke="#080F1D" stroke-width="1.5" />
    </pattern>
    <radialGradient id="glow" cx="50%" cy="50%" r="45%">
      <stop offset="0%" stop-color="#315D91" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#030509" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="#030509" />
  <rect width="${w}" height="${h}" fill="url(#scan)" />
  <rect width="${w}" height="${h}" fill="url(#glow)" />
  ${stars.join("\n  ")}
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#C8A96B" stroke-width="3" />
  <circle cx="${cx}" cy="${cy}" r="${innerR}" fill="none" stroke="#315D91" stroke-width="2" />
  <circle cx="${cx}" cy="${cy}" r="3" fill="#C8A96B" opacity="0.85" />
  <text x="${cx}" y="${cy - r - titleSize * 1.4}" text-anchor="middle" fill="#C8A96B" font-family="Cormorant Garamond, Georgia, serif" font-size="${titleSize}" font-weight="600" letter-spacing="3">PHANTOM SWARM</text>
  <text x="${cx}" y="${cy + r + metaSize * 2.1}" text-anchor="middle" fill="#D9E0E8" font-family="IBM Plex Mono, monospace" font-size="${metaSize}">Node ${escapeXml(this.info.node_id)}</text>
  <text x="${cx}" y="${cy + r + metaSize * 3.7}" text-anchor="middle" fill="#315D91" font-family="IBM Plex Mono, monospace" font-size="${metaSize}">seed ${seed}</text>
  <text x="${cx}" y="${h - Math.max(20, h * 0.06)}" text-anchor="middle" fill="#929CAB" font-family="Manrope, sans-serif" font-size="${metaSize}">${escapeXml(snippet)}</text>
</svg>`;

    return {
      virtualPath,
      base64: Buffer.from(svg, "utf-8").toString("base64"),
    };
  }
}
