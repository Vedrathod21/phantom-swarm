/**
 * Phantom Swarm — Simulated / Real Node Agent
 * Supports single renders, spatial 2×2 tile slices, video latent keyframes,
 * real Termux heartbeat ingestion, cancellation, and thermal fault recovery.
 */

import {
  NodeStatus,
  computeNodeHealthScore,
  isNodeAvailable,
} from "./models.js";
import type {
  HeartbeatPayload,
  NodeInfo,
  NormalizedJobRequest,
  WorkChunk,
} from "./models.js";
import { dispatchChunkToRealNode } from "./realDispatch.js";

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

export interface ChunkExecutionResult {
  ok: boolean;
  cancelled?: boolean;
  seedUsed: number;
  durationSec: number;
  imageBase64: string | null;
  imageMime: string;
  error?: string;
}

export class NodeAgent {
  public info: NodeInfo;
  private running = false;
  private faultReason: string | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private onLog?: (level: "info" | "success" | "warn" | "error", msg: string) => void;
  private onTick?: () => void;

  constructor(
    info: NodeInfo,
    onLog?: (level: "info" | "success" | "warn" | "error", msg: string) => void,
    onTick?: () => void
  ) {
    this.info = info;
    this.onLog = onLog;
    this.onTick = onTick;
  }

  start(): void {
    if (this.running) return;
    this.faultReason = null;
    this.info.status = NodeStatus.ONLINE;
    this.info.last_heartbeat = new Date().toISOString();
    if (this.info.source === "simulated") {
      this.info.network_latency_ms = Math.round(16 + Math.random() * 24);
    }
    this.info.health_score = computeNodeHealthScore(this.info);
    this.running = true;
    this.heartbeatTimer = setInterval(() => this.heartbeatTick(), 2000);
    this.heartbeatTimer.unref?.();
    this.onLog?.("info", `Node ${this.info.node_id} online — ${this.info.name}`);
  }

  stop(): void {
    this.running = false;
    this.faultReason = "Node taken offline";
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.info.status = NodeStatus.OFFLINE;
    this.info.load = 0.0;
    this.info.cpu_usage_pct = 0;
    this.info.active_chunks = 0;
    this.info.health_score = computeNodeHealthScore(this.info);
    this.onLog?.("warn", `Node ${this.info.node_id} offline — ${this.info.name}`);
  }

  injectThermalFault(): void {
    if (!this.running) return;
    this.info.current_temp_c = Number((this.info.thermal_limit_c + 3.5).toFixed(1));
    this.info.status = NodeStatus.THERMAL_THROTTLE;
    this.info.health_score = computeNodeHealthScore(this.info);
    this.faultReason = `Thermal spike (${this.info.current_temp_c}°C >= ${this.info.thermal_limit_c}°C)`;
    this.onLog?.(
      "error",
      `Node ${this.info.node_id} thermal throttle triggered at ${this.info.current_temp_c}°C`
    );
  }

  applyRealHeartbeat(payload: HeartbeatPayload): void {
    this.info.source = "real";
    this.info.last_heartbeat = new Date().toISOString();
    if (typeof payload.cpu_usage_pct === "number" && Number.isFinite(payload.cpu_usage_pct)) {
      this.info.cpu_usage_pct = Math.max(0, Math.min(100, Math.round(payload.cpu_usage_pct)));
    }
    if (typeof payload.load === "number" && Number.isFinite(payload.load)) {
      this.info.load = Number(Math.max(0, Math.min(1, payload.load)).toFixed(2));
    } else if (typeof payload.cpu_usage_pct === "number") {
      this.info.load = Number((this.info.cpu_usage_pct / 100).toFixed(2));
    }
    if (typeof payload.ram_free_mb === "number" && Number.isFinite(payload.ram_free_mb)) {
      this.info.ram_free_mb = Math.max(0, Math.min(this.info.ram_mb, Math.round(payload.ram_free_mb)));
    }
    if (typeof payload.storage_free_mb === "number" && Number.isFinite(payload.storage_free_mb)) {
      this.info.storage_free_mb = Math.max(
        0,
        Math.min(this.info.storage_total_mb, Math.round(payload.storage_free_mb))
      );
    }
    if (typeof payload.battery_pct === "number" && Number.isFinite(payload.battery_pct)) {
      this.info.battery_pct = Math.max(0, Math.min(100, Math.round(payload.battery_pct)));
    }
    if (typeof payload.charging === "boolean") {
      this.info.charging = payload.charging;
    }
    if (typeof payload.current_temp_c === "number" && Number.isFinite(payload.current_temp_c)) {
      this.info.current_temp_c = Number(Math.max(0, Math.min(120, payload.current_temp_c)).toFixed(1));
    }
    if (typeof payload.network_latency_ms === "number" && Number.isFinite(payload.network_latency_ms)) {
      this.info.network_latency_ms = Math.max(1, Math.min(5000, Math.round(payload.network_latency_ms)));
    }
    if (Array.isArray(payload.accelerators)) {
      this.info.accelerators = payload.accelerators
        .filter((a): a is string => typeof a === "string")
        .slice(0, 8);
    }
    if (typeof payload.arch === "string" && payload.arch.trim()) {
      this.info.arch = payload.arch.trim().slice(0, 32);
    }
    if (typeof payload.android_version === "string" && payload.android_version.trim()) {
      this.info.android_version = payload.android_version.trim().slice(0, 16);
    }

    if (this.info.current_temp_c >= this.info.thermal_limit_c) {
      this.info.status = NodeStatus.THERMAL_THROTTLE;
    } else if (this.info.active_chunks > 0) {
      this.info.status = NodeStatus.BUSY;
    } else {
      this.info.status = NodeStatus.ONLINE;
      this.faultReason = null;
    }
    this.info.health_score = computeNodeHealthScore(this.info);
    this.onTick?.();
  }

  isRunning(): boolean {
    return this.running;
  }

  private heartbeatTick(): void {
    if (!this.running) return;
    // Do not overwrite live telemetry reported by real Termux hardware
    if (this.info.source === "real") {
      this.info.health_score = computeNodeHealthScore(this.info);
      return;
    }

    if (this.info.active_chunks > 0) {
      this.info.current_temp_c = Number(
        Math.min(
          this.info.thermal_limit_c + 5,
          this.info.current_temp_c + randomRange(0.4, 1.5)
        ).toFixed(1)
      );
      this.info.cpu_usage_pct = Math.min(98, Math.round(45 + this.info.load * 50));
      this.info.ram_free_mb = Math.max(
        350,
        Math.round(this.info.ram_mb * (0.55 - this.info.load * 0.25))
      );
      this.info.network_latency_ms = Math.round(24 + Math.random() * 45);
    } else {
      this.info.current_temp_c = Number(
        Math.max(31.0, this.info.current_temp_c - randomRange(0.6, 1.6)).toFixed(1)
      );
      this.info.cpu_usage_pct = Math.max(4, Math.round(6 + Math.random() * 8));
      this.info.ram_free_mb = Math.round(this.info.ram_mb * 0.68);
      this.info.network_latency_ms = Math.round(14 + Math.random() * 20);
    }

    if (this.info.current_temp_c >= this.info.thermal_limit_c) {
      if (this.info.status !== NodeStatus.THERMAL_THROTTLE) {
        this.onLog?.(
          "warn",
          `Node ${this.info.node_id} thermal throttle at ${this.info.current_temp_c.toFixed(1)}°C`
        );
      }
      this.info.status = NodeStatus.THERMAL_THROTTLE;
    } else if (
      this.info.status === NodeStatus.THERMAL_THROTTLE &&
      this.info.current_temp_c < this.info.thermal_limit_c - 6
    ) {
      this.info.status = this.info.active_chunks > 0 ? NodeStatus.BUSY : NodeStatus.ONLINE;
      this.faultReason = null;
      this.onLog?.("info", `Node ${this.info.node_id} cooled down — back online`);
    }

    this.info.last_heartbeat = new Date().toISOString();
    this.info.health_score = computeNodeHealthScore(this.info);
    this.onTick?.();
  }

  async executeChunk(
    chunk: WorkChunk,
    request: NormalizedJobRequest,
    baseSeed: number,
    isCancelled: () => boolean,
    onProgress?: (progress: number) => void
  ): Promise<ChunkExecutionResult> {
    if (!this.running || !isNodeAvailable(this.info)) {
      return {
        ok: false,
        seedUsed: baseSeed,
        durationSec: 0,
        imageBase64: null,
        imageMime: "image/svg+xml",
        error: `Node unavailable (${this.info.status})`,
      };
    }

    this.info.active_chunks += 1;
    this.info.load = Number(Math.min(1.0, this.info.load + 0.35).toFixed(2));
    this.info.status = NodeStatus.BUSY;
    this.info.health_score = computeNodeHealthScore(this.info);
    const start = Date.now();
    const seedUsed =
      chunk.kind === "frame"
        ? (baseSeed + chunk.index * 17) % 2147483647
        : baseSeed;

    try {
      if (this.info.source === "real" && this.info.metadata?.remote_dispatch === "true") {
        onProgress?.(0.15);
        const dispatched = await dispatchChunkToRealNode(
          this.info,
          chunk,
          request,
          seedUsed,
          { bearerToken: process.env.SWARM_NODE_SECRET?.trim() || undefined }
        );
        if (isCancelled()) {
          return {
            ok: false,
            cancelled: true,
            seedUsed: dispatched.seedUsed,
            durationSec: dispatched.durationSec,
            imageBase64: null,
            imageMime: dispatched.imageMime,
            error: "Job cancelled by operator",
          };
        }
        if (dispatched.ok) {
          this.info.jobs_completed += 1;
          onProgress?.(1.0);
        } else {
          this.info.jobs_failed += 1;
        }
        return dispatched;
      }

      const baseMs =
        chunk.kind === "single" ? 2000 : chunk.kind === "tile" ? 1600 : 1800;
      const speedFactor = 6.0 / Math.max(2, this.info.cpu_cores);
      const stepFactor = Math.max(0.45, Math.min(1.6, request.steps / 20));
      const totalMs = Math.round(
        baseMs * speedFactor * stepFactor * randomRange(0.75, 1.3)
      );

      const slices = 5;
      for (let i = 1; i <= slices; i++) {
        await sleep(totalMs / slices);
        if (isCancelled()) {
          return {
            ok: false,
            cancelled: true,
            seedUsed,
            durationSec: (Date.now() - start) / 1000,
            imageBase64: null,
            imageMime: "image/svg+xml",
            error: "Job cancelled by operator",
          };
        }
        const currentStatus = this.info.status as NodeStatus;
        if (!this.running || currentStatus === NodeStatus.OFFLINE) {
          throw new Error("Node disconnected mid-compute");
        }
        if (currentStatus === NodeStatus.THERMAL_THROTTLE && this.faultReason) {
          throw new Error(this.faultReason);
        }
        if (!this.info.authorized) {
          throw new Error("Node authorization revoked");
        }
        this.info.current_temp_c = Number(
          Math.min(this.info.thermal_limit_c - 1, this.info.current_temp_c + 0.6).toFixed(1)
        );
        this.info.health_score = computeNodeHealthScore(this.info);
        onProgress?.(Math.min(0.95, i / slices));
      }

      const svg =
        chunk.kind === "tile"
          ? this.renderTileSvg(chunk, request, seedUsed)
          : chunk.kind === "frame"
          ? this.renderVideoFrameSvg(chunk, request, seedUsed)
          : this.renderSingleSvg(request, seedUsed);

      this.info.jobs_completed += 1;
      onProgress?.(1.0);

      return {
        ok: true,
        seedUsed,
        durationSec: (Date.now() - start) / 1000,
        imageBase64: Buffer.from(svg, "utf-8").toString("base64"),
        imageMime: "image/svg+xml",
      };
    } catch (err) {
      this.info.jobs_failed += 1;
      return {
        ok: false,
        seedUsed,
        durationSec: (Date.now() - start) / 1000,
        imageBase64: null,
        imageMime: "image/svg+xml",
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      this.info.active_chunks = Math.max(0, this.info.active_chunks - 1);
      this.info.load = Number(Math.max(0.0, this.info.load - 0.35).toFixed(2));
      if (
        this.running &&
        this.info.status === NodeStatus.BUSY &&
        this.info.active_chunks === 0
      ) {
        this.info.status = NodeStatus.ONLINE;
      }
      this.info.health_score = computeNodeHealthScore(this.info);
    }
  }

  private seededStars(w: number, h: number, seed: number, count: number, phase = 0): string {
    let rng = (seed || 1337) >>> 0;
    const next = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng / 4294967296;
    };
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const baseX = next() * w;
      const baseY = next() * h;
      const drift = Math.sin(phase * Math.PI * 2 + i) * 6;
      const sx = ((baseX + drift + w) % w).toFixed(1);
      const sy = ((baseY + Math.cos(phase * Math.PI * 2 + i) * 4 + h) % h).toFixed(1);
      const sr = (0.7 + next() * 1.6).toFixed(1);
      const opacity = (0.25 + next() * 0.55).toFixed(2);
      const color = i % 4 === 0 ? "#C8A96B" : "#315D91";
      out.push(`<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${color}" opacity="${opacity}" />`);
    }
    return out.join("\n  ");
  }

  private renderSingleSvg(request: NormalizedJobRequest, seed: number): string {
    const w = 512;
    const h = 320;
    const cx = w / 2;
    const cy = h / 2 - 8;
    const r = 68;
    const snippet =
      request.prompt.length > 54 ? `${request.prompt.slice(0, 54)}…` : request.prompt;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <radialGradient id="g" cx="50%" cy="46%" r="55%">
      <stop offset="0%" stop-color="#315D91" stop-opacity="0.34" />
      <stop offset="100%" stop-color="#030509" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="#030509" />
  <rect width="${w}" height="${h}" fill="url(#g)" />
  ${this.seededStars(w, h, seed, 34)}
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#C8A96B" stroke-width="2.2" />
  <circle cx="${cx}" cy="${cy}" r="${r * 0.55}" fill="none" stroke="#315D91" stroke-width="1.5" />
  <circle cx="${cx}" cy="${cy}" r="3.5" fill="#C8A96B" />
  <text x="${cx}" y="${cy + r + 26}" text-anchor="middle" fill="#D9E0E8" font-family="IBM Plex Mono, monospace" font-size="11">${escapeXml(this.info.name)} · seed ${seed}</text>
  <text x="${cx}" y="${h - 20}" text-anchor="middle" fill="#929CAB" font-family="Manrope, sans-serif" font-size="11">${escapeXml(snippet)}</text>
</svg>`;
  }

  private renderTileSvg(
    chunk: WorkChunk,
    request: NormalizedJobRequest,
    seed: number
  ): string {
    const pos = chunk.grid_pos ?? { col: 0, row: 0, cols: 2, rows: 2 };
    const fullW = 512;
    const fullH = 512;
    const tw = fullW / pos.cols;
    const th = fullH / pos.rows;
    const vx = pos.col * tw;
    const vy = pos.row * th;

    const snippet =
      request.prompt.length > 48 ? `${request.prompt.slice(0, 48)}…` : request.prompt;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${tw} ${th}" width="${tw}" height="${th}">
  <defs>
    <radialGradient id="core" cx="50%" cy="50%" r="48%">
      <stop offset="0%" stop-color="#C8A96B" stop-opacity="0.22" />
      <stop offset="45%" stop-color="#315D91" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#030509" stop-opacity="1" />
    </radialGradient>
    <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#315D91" stroke-opacity="0.16" stroke-width="0.7" />
    </pattern>
  </defs>
  <rect width="${fullW}" height="${fullH}" fill="url(#core)" />
  <rect width="${fullW}" height="${fullH}" fill="url(#grid)" />
  ${this.seededStars(fullW, fullH, seed, 64)}
  <circle cx="256" cy="256" r="172" fill="none" stroke="#315D91" stroke-width="1.2" stroke-dasharray="6 8" opacity="0.7" />
  <circle cx="256" cy="256" r="126" fill="none" stroke="#C8A96B" stroke-width="2.5" opacity="0.9" />
  <circle cx="256" cy="256" r="72" fill="none" stroke="#315D91" stroke-width="2" />
  <line x1="256" y1="60" x2="256" y2="452" stroke="#C8A96B" stroke-opacity="0.3" stroke-width="1" />
  <line x1="60" y1="256" x2="452" y2="256" stroke="#C8A96B" stroke-opacity="0.3" stroke-width="1" />
  <polygon points="256,112 400,256 256,400 112,256" fill="none" stroke="#C8A96B" stroke-opacity="0.55" stroke-width="1.4" />
  <circle cx="256" cy="256" r="12" fill="#C8A96B" opacity="0.88" />
  <text x="256" y="484" text-anchor="middle" fill="#929CAB" font-family="Manrope, sans-serif" font-size="11">${escapeXml(snippet)}</text>
</svg>`;
  }

  private renderVideoFrameSvg(
    chunk: WorkChunk,
    request: NormalizedJobRequest,
    seed: number
  ): string {
    const w = 640;
    const h = 360;
    const t = chunk.frame_meta?.t ?? 0;
    const angle = t * Math.PI * 2;
    const cx = w / 2 + Math.sin(angle) * 44;
    const cy = h / 2 - 12 + Math.cos(angle * 2) * 14;
    const orbitX = w / 2 + Math.cos(angle) * 148;
    const orbitY = h / 2 - 12 + Math.sin(angle) * 58;
    const orbit2X = w / 2 + Math.cos(angle + Math.PI) * 112;
    const orbit2Y = h / 2 - 12 + Math.sin(angle + Math.PI) * 44;
    const waveY = (offset: number, amp: number) => {
      const pts: string[] = [];
      for (let x = 0; x <= w; x += 40) {
        const y = h - offset + Math.sin((x / w) * Math.PI * 3 + angle + offset * 0.04) * amp;
        pts.push(`${x},${y.toFixed(1)}`);
      }
      return `M ${pts.join(" L ")}`;
    };

    const frameNum = String(chunk.index + 1).padStart(2, "0");
    const totalNum = String(chunk.frame_meta?.total_frames ?? 4).padStart(2, "0");

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <radialGradient id="nebula" cx="${(50 + Math.sin(angle) * 16).toFixed(1)}%" cy="44%" r="58%">
      <stop offset="0%" stop-color="#C8A96B" stop-opacity="${(0.18 + Math.sin(angle) * 0.06 + 0.06).toFixed(2)}" />
      <stop offset="48%" stop-color="#315D91" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#030509" stop-opacity="1" />
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="#030509" />
  <rect width="${w}" height="${h}" fill="url(#nebula)" />
  ${this.seededStars(w, h, seed - chunk.index * 17, 42, t)}
  <ellipse cx="${w / 2}" cy="${h / 2 - 12}" rx="148" ry="58" fill="none" stroke="#315D91" stroke-width="1.2" opacity="0.65" />
  <ellipse cx="${w / 2}" cy="${h / 2 - 12}" rx="112" ry="44" fill="none" stroke="#C8A96B" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="4 6" />
  <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(36 + Math.sin(angle) * 6).toFixed(1)}" fill="none" stroke="#C8A96B" stroke-width="2.4" />
  <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="10" fill="#C8A96B" opacity="0.9" />
  <circle cx="${orbitX.toFixed(1)}" cy="${orbitY.toFixed(1)}" r="6" fill="#D9E0E8" />
  <circle cx="${orbit2X.toFixed(1)}" cy="${orbit2Y.toFixed(1)}" r="4.5" fill="#C8A96B" />
  <path d="${waveY(64, 14)}" fill="none" stroke="#315D91" stroke-opacity="0.55" stroke-width="1.5" />
  <path d="${waveY(44, 10)}" fill="none" stroke="#C8A96B" stroke-opacity="0.4" stroke-width="1.2" />
  <text x="24" y="${h - 20}" fill="#D9E0E8" font-family="IBM Plex Mono, monospace" font-size="11">Frame ${frameNum}/${totalNum} · ${escapeXml(this.info.name)} · seed ${seed}</text>
  <text x="${w - 24}" y="${h - 20}" text-anchor="end" fill="#929CAB" font-family="IBM Plex Mono, monospace" font-size="11">t=${t.toFixed(2)}</text>
</svg>`;
  }
}
