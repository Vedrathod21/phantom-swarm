import express from "express";
import path from "node:path";
import fs from "node:fs";
import { createServer as createViteServer } from "vite";
import { Capability } from "./models.ts";
import { createDemoSwarm } from "./swarm.ts";

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const isProd = process.env.NODE_ENV === "production";

const swarm = createDemoSwarm();
swarm.start();

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, running: swarm.state.running });
  });

  app.get("/api/state", (_req, res) => {
    res.json(swarm.getSnapshot());
  });

  app.post("/api/swarm/start", (_req, res) => {
    swarm.start();
    res.json(swarm.getSnapshot());
  });

  app.post("/api/swarm/stop", (_req, res) => {
    swarm.stop();
    res.json(swarm.getSnapshot());
  });

  app.post("/api/nodes", (req, res) => {
    const body = req.body ?? {};
    const name = String(body.name || "").trim();
    if (!name) {
      return res.status(400).json({ error: "Node name is required" });
    }
    const validCaps = new Set<string>(Object.values(Capability));
    const caps = Array.isArray(body.capabilities)
      ? body.capabilities.filter((c: unknown): c is Capability =>
          typeof c === "string" && validCaps.has(c)
        )
      : [Capability.SD_TXT2IMG];

    const node = swarm.registerNode({
      name,
      host: String(body.host || "10.0.0.20").trim(),
      port: Number(body.port) || 8080,
      cpu_cores: Math.max(1, Math.min(32, Number(body.cpu_cores) || 4)),
      ram_mb: Math.max(512, Math.min(65536, Number(body.ram_mb) || 4096)),
      thermal_limit_c: Math.max(50, Math.min(100, Number(body.thermal_limit_c) || 75)),
      capabilities: caps.length > 0 ? caps : [Capability.SD_TXT2IMG],
      metadata: {
        soc: String(body.soc || "Custom Device").trim(),
        generation: String(body.generation || "Custom").trim(),
      },
    });
    res.status(201).json({ node, state: swarm.getSnapshot() });
  });

  app.post("/api/nodes/:id/toggle", (req, res) => {
    const node = swarm.toggleNode(req.params.id);
    if (!node) {
      return res.status(404).json({ error: "Node not found" });
    }
    res.json({ node, state: swarm.getSnapshot() });
  });

  app.get("/api/jobs/:id", (req, res) => {
    const job = swarm.state.jobs[req.params.id];
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }
    res.json(job);
  });

  app.post("/api/jobs", (req, res) => {
    const body = req.body ?? {};
    const prompt = String(body.prompt || "").trim();
    if (!prompt) {
      return res.status(400).json({ error: "Prompt is required" });
    }

    // Fire asynchronously so client sees live running state and progress
    const jobPromise = swarm.submit(body);
    if (body.wait === true) {
      jobPromise.then((job) => res.json({ job, state: swarm.getSnapshot() }));
      return;
    }

    // Return immediately with updated snapshot after microtask registers the job
    setImmediate(() => {
      res.status(202).json({ accepted: true, state: swarm.getSnapshot() });
    });
    void jobPromise;
  });

  app.post("/api/demo", (_req, res) => {
    if (swarm.state.demo_running) {
      return res.status(409).json({ error: "Demo is already running" });
    }
    const demoPromise = swarm.runDemo();
    setImmediate(() => {
      res.status(202).json({ accepted: true, state: swarm.getSnapshot() });
    });
    void demoPromise;
  });

  // Serve Vite in dev mode or static dist in production
  const distDir = path.resolve(process.cwd(), "dist");
  if (!isProd && !fs.existsSync(path.join(distDir, "index.html"))) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (isProd) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`[Phantom Swarm] Server running on http://${HOST}:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start Phantom Swarm server:", err);
  process.exit(1);
});
