import express from "express";
import path from "node:path";
import fs from "node:fs";
import { Capability } from "./models.js";
import type { ModelRecord } from "./models.js";
import { createDemoSwarm } from "./swarm.js";
import type { PhantomSwarm } from "./swarm.js";
import {
  createRateLimiter,
  extractBearerOrNodeToken,
  isValidNodeHost,
  sanitizeShortText,
} from "./security.js";
import { isValidSchedulerPolicy } from "./schedulerPlugins.js";
import type { StorageAdapter } from "./storage.js";

export interface ApiAppOptions {
  startedAt?: number;
  realtimeWs?: boolean;
  storage?: StorageAdapter;
  wsClientCountProvider?: () => number;
}

export function createApiApp(options: ApiAppOptions = {}): {
  app: express.Express;
  swarm: PhantomSwarm;
} {
  const startedAt = options.startedAt ?? Date.now();
  const realtimeWs = options.realtimeWs ?? false;
  const isVercel = Boolean(process.env.VERCEL);

  const swarm = createDemoSwarm(options.storage);
  swarm.start();
  if (options.wsClientCountProvider) {
    swarm.setWsClientCountProvider(options.wsClientCountProvider);
  }

  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "256kb" }));

  // Minimal security headers without breaking iframe preview
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  app.use("/api", createRateLimiter({ windowMs: 60_000, maxRequests: 180 }));

  // Health & state
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      running: swarm.running,
      realtime_ws: realtimeWs,
      deployment: isVercel ? "vercel-serverless" : "node-server",
      ws_clients: options.wsClientCountProvider ? options.wsClientCountProvider() : 0,
      uptime_sec: Math.round((Date.now() - startedAt) / 1000),
      node_count: swarm.getNodeCount(),
    });
  });

  app.get("/api/state", (_req, res) => {
    res.json(swarm.getSnapshot());
  });

  app.get("/api/analytics", (_req, res) => {
    res.json(swarm.getAnalytics());
  });

  app.get("/api/backends", (_req, res) => {
    res.json({ backends: swarm.getSnapshot().backends });
  });

  app.get("/api/schedulers", (_req, res) => {
    const snap = swarm.getSnapshot();
    res.json({ active: snap.active_scheduler, schedulers: snap.schedulers });
  });

  app.post("/api/scheduler", (req, res) => {
    const policy = req.body?.policy;
    if (!isValidSchedulerPolicy(policy)) {
      return res.status(400).json({ error: "Invalid scheduler policy" });
    }
    const active = swarm.setScheduler(policy, "operator");
    res.json({ active_scheduler: active, state: swarm.getSnapshot() });
  });

  app.get("/api/models", (_req, res) => {
    res.json({ models: swarm.getSnapshot().models });
  });

  app.post("/api/models", (req, res) => {
    const body = req.body ?? {};
    const id = sanitizeShortText(body.id, "", 60).toLowerCase().replace(/[^a-z0-9._-]/g, "");
    const name = sanitizeShortText(body.name, "", 80);
    if (!id || !name) {
      return res.status(400).json({ error: "Model id and name are required" });
    }
    const validBackends = new Set([
      "simulated-svg",
      "stable-diffusion.cpp",
      "llama.cpp",
      "onnx-runtime",
    ]);
    const validTasks = new Set(["image", "llm", "embedding", "video"]);
    const validCaps = new Set<string>(Object.values(Capability));
    const backend = validBackends.has(body.backend) ? body.backend : "llama.cpp";
    const task = validTasks.has(body.task) ? body.task : "llm";
    const required_capability = validCaps.has(body.required_capability)
      ? (body.required_capability as Capability)
      : Capability.LLM_INFERENCE;

    const record: ModelRecord = {
      id,
      name,
      backend,
      task,
      quantization: sanitizeShortText(body.quantization, "Q4_0", 24),
      ram_required_mb: Math.max(256, Math.min(65536, Math.round(Number(body.ram_required_mb) || 2048))),
      storage_required_mb: Math.max(10, Math.min(100000, Math.round(Number(body.storage_required_mb) || 1024))),
      min_cores: Math.max(1, Math.min(32, Math.round(Number(body.min_cores) || 4))),
      required_capability,
      version: sanitizeShortText(body.version, "1.0", 20),
      availability: backend === "simulated-svg" ? "simulated" : "requires_weights",
      notes: sanitizeShortText(body.notes, "Registered via controller API.", 200),
    };
    swarm.addModel(record);
    res.status(201).json({ model: record, state: swarm.getSnapshot() });
  });

  app.get("/api/audit", (_req, res) => {
    res.json({ audit_logs: swarm.auditLogs });
  });

  app.get("/api/tokens", (_req, res) => {
    res.json({
      tokens: swarm.getSnapshot().tokens,
      env_node_auth_enabled: Boolean(process.env.SWARM_NODE_SECRET?.trim()),
      auth_required_for_external: swarm.isAuthRequiredForExternalNode(),
    });
  });

  app.post("/api/tokens", (req, res) => {
    const label = sanitizeShortText(req.body?.label, "Termux Device", 60);
    const issued = swarm.issueToken(label);
    res.status(201).json({ ...issued, state: swarm.getSnapshot() });
  });

  app.post("/api/tokens/:id/revoke", (req, res) => {
    const ok = swarm.revokeToken(req.params.id);
    if (!ok) {
      return res.status(404).json({ error: "Token not found" });
    }
    res.json({ ok: true, state: swarm.getSnapshot() });
  });

  app.get("/api/nodes/discover", (_req, res) => {
    res.json({
      cluster: "phantom-swarm",
      protocol_version: "0.3.0",
      registration_endpoint: "/api/nodes",
      heartbeat_endpoint: "/api/nodes/:node_id/heartbeat",
      auth_required: swarm.isAuthRequiredForExternalNode(),
      auth_header: "Authorization: Bearer <token> or X-Node-Token: <token>",
      capabilities: Object.values(Capability),
      known_nodes: Object.values(swarm.nodes).map((n) => ({
        node_id: n.node_id,
        name: n.name,
        source: n.source,
        status: n.status,
        authorized: n.authorized,
        health_score: n.health_score,
      })),
    });
  });

  app.get("/api/setup-script", (_req, res) => {
    const scriptPath = path.resolve(process.cwd(), "scripts", "setup_node.sh");
    try {
      const content = fs.readFileSync(scriptPath, "utf-8");
      res.json({ filename: "setup_node.sh", content });
    } catch {
      res.status(404).json({ error: "Termux setup script not found" });
    }
  });

  app.post("/api/swarm/start", (_req, res) => {
    swarm.start();
    swarm.addAudit("operator", "swarm:start", "cluster", "ok", "Started orchestrator");
    res.json(swarm.getSnapshot());
  });

  app.post("/api/swarm/stop", (_req, res) => {
    swarm.stop();
    swarm.addAudit("operator", "swarm:stop", "cluster", "ok", "Stopped orchestrator");
    res.json(swarm.getSnapshot());
  });

  app.post("/api/nodes", (req, res) => {
    const body = req.body ?? {};
    const name = sanitizeShortText(body.name, "", 60);
    if (!name) {
      return res.status(400).json({ error: "Node name is required" });
    }
    const host = sanitizeShortText(body.host, "10.0.0.20", 120);
    if (!isValidNodeHost(host)) {
      return res.status(400).json({ error: "Invalid host or IP format" });
    }

    const isExternal = body.source === "real";
    if (isExternal && swarm.isAuthRequiredForExternalNode()) {
      const candidate = extractBearerOrNodeToken(req);
      if (!swarm.verifyNodeToken(candidate)) {
        swarm.addAudit("external", "node:register", name, "denied", "Missing or invalid node token");
        return res.status(401).json({ error: "Valid device token required for external node registration" });
      }
    }

    const validCaps = new Set<string>(Object.values(Capability));
    const caps = Array.isArray(body.capabilities)
      ? body.capabilities.filter(
          (c: unknown): c is Capability => typeof c === "string" && validCaps.has(c)
        )
      : [Capability.SD_TXT2IMG];

    const node = swarm.registerNode(
      {
        name,
        host,
        port: Math.max(1, Math.min(65535, Math.round(Number(body.port) || 8080))),
        cpu_cores: Math.max(1, Math.min(32, Math.round(Number(body.cpu_cores) || 4))),
        ram_mb: Math.max(512, Math.min(65536, Math.round(Number(body.ram_mb) || 4096))),
        storage_total_mb: Math.max(1024, Math.round(Number(body.storage_total_mb) || 64000)),
        storage_free_mb: Math.max(0, Math.round(Number(body.storage_free_mb) || 24000)),
        battery_pct: Math.max(0, Math.min(100, Math.round(Number(body.battery_pct ?? 90)))),
        charging: typeof body.charging === "boolean" ? body.charging : true,
        arch: sanitizeShortText(body.arch, "arm64-v8a", 32),
        android_version: sanitizeShortText(body.android_version, "11", 16),
        accelerators: Array.isArray(body.accelerators)
          ? body.accelerators
              .filter((a: unknown): a is string => typeof a === "string")
              .slice(0, 6)
          : ["cpu-neon"],
        thermal_limit_c: Math.max(50, Math.min(100, Number(body.thermal_limit_c) || 75)),
        capabilities: caps.length > 0 ? caps : [Capability.SD_TXT2IMG],
        source: isExternal ? "real" : "simulated",
        authorized: true,
        metadata: {
          soc: sanitizeShortText(body.soc, "Custom Device", 60),
          generation: sanitizeShortText(body.generation, "Custom", 24),
          condition: sanitizeShortText(body.condition, "Headless board", 60),
          ...(body.remote_dispatch === true || body.metadata?.remote_dispatch === "true"
            ? { remote_dispatch: "true" }
            : {}),
        },
      },
      isExternal ? "external-node" : "operator"
    );
    res.status(201).json({ node, state: swarm.getSnapshot() });
  });

  app.post("/api/nodes/:id/heartbeat", (req, res) => {
    const candidate = extractBearerOrNodeToken(req);
    if (swarm.isAuthRequiredForExternalNode()) {
      if (!swarm.verifyNodeToken(candidate)) {
        swarm.addAudit("external", "node:heartbeat", req.params.id, "denied", "Invalid node token");
        return res.status(401).json({ error: "Valid device token required" });
      }
    }
    const updated = swarm.ingestHeartbeat(req.params.id, req.body ?? {});
    if (!updated) {
      return res.status(404).json({ error: "Node not found" });
    }
    res.json({ ok: true, node: updated });
  });

  app.post("/api/nodes/:id/toggle", (req, res) => {
    const node = swarm.toggleNode(req.params.id);
    if (!node) {
      return res.status(404).json({ error: "Node not found" });
    }
    res.json({ node, state: swarm.getSnapshot() });
  });

  app.post("/api/nodes/:id/authorize", (req, res) => {
    const authorized = Boolean(req.body?.authorized);
    const node = swarm.setNodeAuthorized(req.params.id, authorized);
    if (!node) {
      return res.status(404).json({ error: "Node not found" });
    }
    res.json({ node, state: swarm.getSnapshot() });
  });

  app.post("/api/nodes/:id/fault", (req, res) => {
    const node = swarm.injectFault(req.params.id);
    if (!node) {
      return res.status(404).json({ error: "Node not found" });
    }
    res.json({ node, state: swarm.getSnapshot() });
  });

  app.get("/api/jobs/:id", (req, res) => {
    const job = swarm.jobs[req.params.id];
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }
    res.json(job);
  });

  app.post("/api/jobs/:id/cancel", (req, res) => {
    const job = swarm.cancelJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }
    res.json({ job, state: swarm.getSnapshot() });
  });

  app.post("/api/jobs/:id/retry", (req, res, next) => {
    const retryPromise = swarm.retryJob(req.params.id);
    if (!retryPromise) {
      return res.status(404).json({ error: "Job not found" });
    }
    if (req.body?.wait === true) {
      retryPromise
        .then((job) => res.json({ job, state: swarm.getSnapshot() }))
        .catch(next);
      return;
    }
    setImmediate(() => {
      res.status(202).json({ accepted: true, state: swarm.getSnapshot() });
    });
    void retryPromise.catch((err) => console.error("[Phantom Swarm] retry failed:", err));
  });

  app.post("/api/jobs", (req, res, next) => {
    const body = req.body ?? {};
    const prompt = String(body.prompt || "").trim();
    if (!prompt) {
      return res.status(400).json({ error: "Prompt is required" });
    }

    const jobPromise = swarm.submit(body);
    if (body.wait === true) {
      jobPromise
        .then((job) => res.json({ job, state: swarm.getSnapshot() }))
        .catch(next);
      return;
    }

    setImmediate(() => {
      res.status(202).json({ accepted: true, state: swarm.getSnapshot() });
    });
    void jobPromise.catch((err) => console.error("[Phantom Swarm] job failed:", err));
  });

  app.post("/api/demo", (req, res, next) => {
    if (swarm.demoRunning) {
      return res.status(409).json({ error: "Demo is already running" });
    }
    const demoPromise = swarm.runDemo();
    if (req.body?.wait === true) {
      demoPromise
        .then(() => res.json({ ok: true, state: swarm.getSnapshot() }))
        .catch(next);
      return;
    }
    setImmediate(() => {
      res.status(202).json({ accepted: true, state: swarm.getSnapshot() });
    });
    void demoPromise.catch((err) => console.error("[Phantom Swarm] demo failed:", err));
  });

  // Structured JSON error handler for /api/* routes (prevents opaque HTML 500s)
  app.use(
    "/api",
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error("[Phantom Swarm API Error]", err);
      const message = err instanceof Error ? err.message : "Internal server error";
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  );

  return { app, swarm };
}
