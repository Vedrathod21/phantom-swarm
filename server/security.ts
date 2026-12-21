/**
 * Phantom Swarm — Security Utilities
 * Scrypt-hashed device tokens, constant-time comparisons, input validation,
 * and sliding-window API rate limiting. No hardcoded secrets.
 */

import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { DeviceTokenRecord, PublicDeviceToken } from "./models.js";

export function hashSecret(secret: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(secret, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifySecret(secret: string, salt: string, expectedHash: string): boolean {
  if (!secret || !salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const expected = Buffer.from(expectedHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateDeviceToken(label: string): {
  record: DeviceTokenRecord;
  plaintextToken: string;
} {
  const raw = crypto.randomBytes(24).toString("base64url");
  const plaintextToken = `ps_${raw}`;
  const { salt, hash } = hashSecret(plaintextToken);
  const record: DeviceTokenRecord = {
    id: crypto.randomUUID().slice(0, 8),
    label: label.trim().slice(0, 60) || "Termux Device",
    prefix: plaintextToken.slice(0, 9),
    salt,
    hash,
    created_at: new Date().toISOString(),
    last_used_at: null,
    revoked: false,
  };
  return { record, plaintextToken };
}

export function toPublicToken(record: DeviceTokenRecord): PublicDeviceToken {
  return {
    id: record.id,
    label: record.label,
    prefix: record.prefix,
    created_at: record.created_at,
    last_used_at: record.last_used_at,
    revoked: record.revoked,
  };
}

export function extractBearerOrNodeToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const nodeHeader = req.headers["x-node-token"];
  if (typeof nodeHeader === "string" && nodeHeader.trim()) {
    return nodeHeader.trim();
  }
  return null;
}

export function verifyEnvNodeSecret(candidate: string | null): boolean {
  const envSecret = process.env.SWARM_NODE_SECRET?.trim();
  if (!envSecret || !candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(envSecret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isValidNodeHost(host: string): boolean {
  const trimmed = host.trim();
  if (!trimmed || trimmed.length > 253) return false;
  return /^[a-zA-Z0-9.:-]+$/.test(trimmed);
}

export function sanitizeShortText(value: unknown, fallback: string, maxLen = 80): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/[\x00-\x1F\x7F<>]/g, "").trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const buckets = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    // Allow high-frequency read-only health/state checks without throttling
    if (req.method === "GET" && (req.path === "/health" || req.path === "/state")) {
      return next();
    }
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const windowStart = now - options.windowMs;
    const recent = (buckets.get(key) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= options.maxRequests) {
      res.setHeader("Retry-After", String(Math.ceil(options.windowMs / 1000)));
      return res.status(429).json({ error: "Rate limit exceeded. Slow down and retry." });
    }

    recent.push(now);
    buckets.set(key, recent);

    if (buckets.size > 500) {
      for (const [k, list] of buckets.entries()) {
        if (list.every((ts) => ts <= windowStart)) buckets.delete(k);
      }
    }
    next();
  };
}
