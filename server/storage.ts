/**
 * Phantom Swarm — Pluggable Persistence Layer
 * Provides atomic JSON file persistence with strict path confinement,
 * designed behind StorageAdapter so SQLite or PostgreSQL can replace it cleanly.
 */

import fs from "node:fs";
import path from "node:path";
import type {
  AuditEntry,
  DeviceTokenRecord,
  Job,
  LogEntry,
  ModelRecord,
  NodeInfo,
} from "./models.js";

export interface PersistedSnapshot {
  schema_version: number;
  saved_at: string;
  nodes: NodeInfo[];
  jobs: Job[];
  models: ModelRecord[];
  tokens: DeviceTokenRecord[];
  audit_logs: AuditEntry[];
  logs: LogEntry[];
  active_scheduler?: "balanced" | "coolest-first" | "fastest-first";
  counters: {
    total_jobs: number;
    completed_jobs: number;
    failed_jobs: number;
    total_failovers: number;
  };
}

export interface StorageAdapter {
  readonly name: string;
  readonly location: string;
  load(): PersistedSnapshot | null;
  save(snapshot: PersistedSnapshot): string;
}

export class JsonFileStorage implements StorageAdapter {
  public readonly name = "json-file-atomic";
  public readonly location: string;
  private readonly baseDir: string;
  private readonly filePath: string;

  constructor(customDataDir?: string) {
    const resolvedBase = path.resolve(
      process.cwd(),
      customDataDir && customDataDir.trim() ? customDataDir.trim() : ".data"
    );
    const rootResolved = path.resolve(process.cwd());
    // Confine data directory inside workspace unless an explicit absolute path is provided
    this.baseDir = customDataDir && path.isAbsolute(customDataDir)
      ? resolvedBase
      : resolvedBase.startsWith(rootResolved + path.sep) || resolvedBase === rootResolved
      ? resolvedBase
      : path.join(rootResolved, ".data");

    const candidate = path.resolve(this.baseDir, "swarm_store.json");
    if (!candidate.startsWith(this.baseDir + path.sep)) {
      throw new Error("Invalid storage path outside base directory");
    }
    this.filePath = candidate;
    this.location = path.relative(process.cwd(), this.filePath) || this.filePath;
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  load(): PersistedSnapshot | null {
    try {
      if (!fs.existsSync(this.filePath)) return null;
      const raw = fs.readFileSync(this.filePath, "utf-8");
      const parsed = JSON.parse(raw) as PersistedSnapshot;
      if (!parsed || typeof parsed !== "object" || parsed.schema_version !== 1) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  save(snapshot: PersistedSnapshot): string {
    const tmpPath = path.resolve(this.baseDir, `swarm_store.${process.pid}.tmp`);
    if (!tmpPath.startsWith(this.baseDir + path.sep)) {
      throw new Error("Invalid temp storage path");
    }

    // Keep last 24 jobs to bound disk growth cleanly
    const compactJobs = snapshot.jobs.slice(-24).map((job) => ({
      ...job,
      chunks: job.chunks.map((c) => ({
        ...c,
        // Keep base64 previews only for the newest 8 jobs
        image_base64:
          snapshot.jobs.indexOf(job) >= snapshot.jobs.length - 8
            ? c.image_base64
            : null,
      })),
    }));

    const payload: PersistedSnapshot = {
      ...snapshot,
      jobs: compactJobs,
      audit_logs: snapshot.audit_logs.slice(0, 120),
      logs: snapshot.logs.slice(0, 100),
      saved_at: new Date().toISOString(),
    };

    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
    fs.renameSync(tmpPath, this.filePath);
    return payload.saved_at;
  }
}

export class MemoryStorage implements StorageAdapter {
  public readonly name = "memory";
  public readonly location = "in-memory";
  private data: PersistedSnapshot | null = null;

  load(): PersistedSnapshot | null {
    return this.data;
  }

  save(snapshot: PersistedSnapshot): string {
    const ts = new Date().toISOString();
    this.data = { ...snapshot, saved_at: ts };
    return ts;
  }
}

export function createDefaultStorage(customDataDir?: string): StorageAdapter {
  const explicit = customDataDir?.trim();
  const isVercel = Boolean(process.env.VERCEL);
  const targetDir = explicit || (isVercel ? "/tmp/phantom-swarm" : undefined);

  try {
    return new JsonFileStorage(targetDir);
  } catch {
    return new MemoryStorage();
  }
}
