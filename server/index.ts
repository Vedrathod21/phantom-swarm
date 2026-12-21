import http from "node:http";
import express from "express";
import path from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import { createApiApp } from "./app.js";

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const isProd = process.env.NODE_ENV === "production";
const STARTED_AT = Date.now();

async function bootstrap() {
  let wssRef: WebSocketServer | null = null;
  const { app, swarm } = createApiApp({
    startedAt: STARTED_AT,
    realtimeWs: true,
    wsClientCountProvider: () => wssRef?.clients.size ?? 0,
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  wssRef = wss;

  let broadcastTimer: ReturnType<typeof setTimeout> | null = null;
  const broadcastState = () => {
    if (wss.clients.size === 0 || broadcastTimer) return;
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null;
      const payload = JSON.stringify({
        type: "state:snapshot",
        data: swarm.getSnapshot(),
      });
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(payload);
        }
      }
    }, 120);
  };

  swarm.onChange(broadcastState);

  wss.on("connection", (socket) => {
    socket.send(
      JSON.stringify({
        type: "state:snapshot",
        data: swarm.getSnapshot(),
      })
    );
    broadcastState();
    socket.on("close", () => broadcastState());
  });

  const distDir = path.resolve(process.cwd(), "dist");
  if (isProd) {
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

  server.listen(PORT, HOST, () => {
    console.log(`[Phantom Swarm] HTTP + WebSocket running on http://${HOST}:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start Phantom Swarm server:", err);
  process.exit(1);
});
