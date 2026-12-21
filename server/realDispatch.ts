/**
 * Phantom Swarm — Real Termux Node HTTP Dispatch Bridge
 * Sends execution payloads to compatible Android worker endpoints
 * (e.g. sd-cli / llama-server HTTP wrapper) with strict SSRF validation,
 * timeout enforcement, and safe MIME validation.
 */

import type { NodeInfo, NormalizedJobRequest, WorkChunk } from "./models.js";

export interface RealDispatchResult {
  ok: boolean;
  seedUsed: number;
  durationSec: number;
  imageBase64: string | null;
  imageMime: string;
  error?: string;
}

const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
const BLOCKED_HOSTS = new Set(["169.254.169.254", "metadata.google.internal", "0.0.0.0"]);

export function validateWorkerEndpoint(host: string, port: number): {
  ok: boolean;
  url?: string;
  error?: string;
} {
  const trimmed = host.trim().toLowerCase();
  if (!trimmed || trimmed.length > 253) {
    return { ok: false, error: "Invalid worker host" };
  }
  if (trimmed.includes("://") || trimmed.includes("/") || trimmed.includes("?") || trimmed.includes("#")) {
    return { ok: false, error: "Worker host must be a bare IP or hostname without scheme or path" };
  }
  if (BLOCKED_HOSTS.has(trimmed) || trimmed.startsWith("169.254.")) {
    return { ok: false, error: "Blocked link-local or metadata endpoint" };
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, error: "Invalid worker port" };
  }
  if (!/^[a-z0-9.:-]+$/.test(trimmed)) {
    return { ok: false, error: "Host contains disallowed characters" };
  }
  return { ok: true, url: `http://${trimmed}:${port}/execute` };
}

export async function dispatchChunkToRealNode(
  node: NodeInfo,
  chunk: WorkChunk,
  request: NormalizedJobRequest,
  baseSeed: number,
  options: { timeoutMs?: number; bearerToken?: string } = {}
): Promise<RealDispatchResult> {
  const check = validateWorkerEndpoint(node.host, node.port);
  if (!check.ok || !check.url) {
    return {
      ok: false,
      seedUsed: baseSeed,
      durationSec: 0,
      imageBase64: null,
      imageMime: "image/png",
      error: check.error ?? "Invalid worker endpoint",
    };
  }

  const start = Date.now();
  const timeoutMs = Math.max(500, Math.min(120_000, options.timeoutMs ?? 15_000));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (options.bearerToken) {
      headers.Authorization = `Bearer ${options.bearerToken}`;
    }

    const res = await fetch(check.url, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        chunk_id: chunk.chunk_id,
        kind: chunk.kind,
        index: chunk.index,
        prompt: request.prompt,
        negative_prompt: request.negative_prompt,
        width: request.width,
        height: request.height,
        steps: request.steps,
        cfg_scale: request.cfg_scale,
        seed: baseSeed,
        model: request.model,
        grid_pos: chunk.grid_pos,
        frame_meta: chunk.frame_meta,
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        seedUsed: baseSeed,
        durationSec: (Date.now() - start) / 1000,
        imageBase64: null,
        imageMime: "image/png",
        error: `Worker responded with HTTP ${res.status}`,
      };
    }

    const payload = (await res.json()) as {
      image_base64?: unknown;
      image_mime?: unknown;
      seed_used?: unknown;
    };

    const mime =
      typeof payload.image_mime === "string" && ALLOWED_IMAGE_MIMES.has(payload.image_mime)
        ? payload.image_mime
        : "image/png";

    if (typeof payload.image_base64 !== "string" || payload.image_base64.length === 0) {
      return {
        ok: false,
        seedUsed: baseSeed,
        durationSec: (Date.now() - start) / 1000,
        imageBase64: null,
        imageMime: mime,
        error: "Worker response missing image_base64 payload",
      };
    }

    return {
      ok: true,
      seedUsed:
        typeof payload.seed_used === "number" && Number.isFinite(payload.seed_used)
          ? payload.seed_used
          : baseSeed,
      durationSec: (Date.now() - start) / 1000,
      imageBase64: payload.image_base64,
      imageMime: mime,
    };
  } catch (err) {
    return {
      ok: false,
      seedUsed: baseSeed,
      durationSec: (Date.now() - start) / 1000,
      imageBase64: null,
      imageMime: "image/png",
      error:
        err instanceof Error && err.name === "AbortError"
          ? `Worker timed out after ${timeoutMs}ms`
          : err instanceof Error
          ? `Worker unreachable: ${err.message}`
          : "Worker dispatch failed",
    };
  } finally {
    clearTimeout(timer);
  }
}
