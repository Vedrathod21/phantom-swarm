import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  Capability,
  ChunkStatus,
  JobMode,
  JobStatus,
  NodeStatus,
  computeNodeHealthScore,
} from "../server/models.ts";
import { DEFAULT_MODELS, evaluateModelCompatibility } from "../server/engines.ts";
import {
  generateDeviceToken,
  isValidNodeHost,
  sanitizeShortText,
  verifySecret,
} from "../server/security.ts";
import { JsonFileStorage, MemoryStorage } from "../server/storage.ts";
import { PhantomSwarm, createDemoSwarm } from "../server/swarm.ts";
import {
  dispatchChunkToRealNode,
  validateWorkerEndpoint,
} from "../server/realDispatch.ts";
import { normalizeJobRequest } from "../server/models.ts";

test("health scoring rewards cool low-load charging nodes and zeroes offline nodes", () => {
  const swarm = createDemoSwarm(new MemoryStorage());
  swarm.start();
  const nodes = Object.values(swarm.nodes);
  const coolScore = computeNodeHealthScore(nodes[0]);
  assert.ok(coolScore >= 75, `expected healthy score >= 75, got ${coolScore}`);

  swarm.injectFault(nodes[0].node_id);
  const hotScore = computeNodeHealthScore(nodes[0]);
  assert.ok(hotScore < coolScore, `expected faulted score < ${coolScore}, got ${hotScore}`);

  swarm.toggleNode(nodes[0].node_id);
  assert.equal(nodes[0].status, NodeStatus.OFFLINE);
  assert.equal(computeNodeHealthScore(nodes[0]), 0);
  swarm.stop();
});

test("model compatibility excludes low-RAM phones for SDXL Lightning", () => {
  const swarm = createDemoSwarm(new MemoryStorage());
  const nodes = Object.values(swarm.nodes);
  const sdxl = DEFAULT_MODELS.find((m) => m.id === "sdxl-lightning-q4")!;
  const compat = evaluateModelCompatibility(sdxl, nodes);
  // Only Galaxy-A50-Spectre has 6144 MB RAM >= 5200 MB
  assert.equal(compat.compatible_node_count, 1);
  assert.equal(nodes.find((n) => n.node_id === compat.compatible_node_ids[0])?.name, "Galaxy-A50-Spectre");
});

test("device tokens use scrypt hashes, verify once, and reject revoked tokens", () => {
  const { record, plaintextToken } = generateDeviceToken("Pixel-Test");
  assert.ok(plaintextToken.startsWith("ps_"));
  assert.ok(verifySecret(plaintextToken, record.salt, record.hash));
  assert.equal(verifySecret("ps_wrong_token", record.salt, record.hash), false);

  const swarm = new PhantomSwarm(new MemoryStorage());
  const issued = swarm.issueToken("Termux-Phone-1");
  assert.equal(swarm.verifyNodeToken(issued.plaintext), true);
  assert.equal(swarm.verifyNodeToken("invalid"), false);
  assert.equal(swarm.revokeToken(issued.token.id), true);
  assert.equal(swarm.verifyNodeToken(issued.plaintext), false);
  assert.equal(swarm.isAuthRequiredForExternalNode(), true);
});

test("input validators reject unsafe hosts and strip control chars", () => {
  assert.equal(isValidNodeHost("192.168.1.42"), true);
  assert.equal(isValidNodeHost("pixel-node.local"), true);
  assert.equal(isValidNodeHost("10.0.0.1; rm -rf /"), false);
  assert.equal(isValidNodeHost("<script>alert(1)</script>"), false);
  assert.equal(sanitizeShortText("<b>Hello\nWorld</b>", "fallback"), "bHelloWorld/b");
});

test("4-tile distributed image job completes and recovers from mid-job thermal fault", async () => {
  const swarm = createDemoSwarm(new MemoryStorage());
  swarm.start();
  const nodes = Object.values(swarm.nodes);

  const jobPromise = swarm.submit({
    prompt: "Floating obsidian monolith over golden clouds",
    mode: JobMode.IMAGE_TILES,
    steps: 10,
    width: 512,
    height: 512,
  });

  // Trigger a thermal fault mid-flight on the first node
  setTimeout(() => {
    swarm.injectFault(nodes[0].node_id);
  }, 220);

  const job = await jobPromise;
  assert.equal(job.status, JobStatus.COMPLETED);
  assert.equal(job.chunks.length, 4);
  assert.ok(job.chunks.every((c) => c.status === ChunkStatus.COMPLETED && Boolean(c.image_base64)));
  assert.ok(job.failovers >= 1, `expected >= 1 failover, got ${job.failovers}`);
  swarm.stop();
});

test("video latent job generates 4 ordered keyframes with progressive seeds", async () => {
  const swarm = createDemoSwarm(new MemoryStorage());
  swarm.start();

  const job = await swarm.submit({
    prompt: "Starlit motherboard glowing in zero gravity",
    mode: JobMode.VIDEO_LATENT,
    frame_count: 4,
    overlap_ratio: 0.25,
    steps: 8,
    seed: 1000,
  });

  assert.equal(job.status, JobStatus.COMPLETED);
  assert.equal(job.chunks.length, 4);
  const seeds = job.chunks.map((c) => c.seed_used);
  assert.deepEqual(seeds, [1000, 1017, 1034, 1051]);
  swarm.stop();
});

test("real device heartbeat updates telemetry and marks node source as real", () => {
  const swarm = new PhantomSwarm(new MemoryStorage());
  const node = swarm.registerNode({
    name: "Termux-Real-1",
    ram_mb: 6144,
    cpu_cores: 8,
    capabilities: [Capability.SD_TXT2IMG, Capability.LLM_INFERENCE],
  });
  const updated = swarm.ingestHeartbeat(node.node_id, {
    cpu_usage_pct: 42,
    ram_free_mb: 3100,
    battery_pct: 77,
    charging: false,
    current_temp_c: 48.5,
    network_latency_ms: 33,
    accelerators: ["cpu-neon", "vulkan"],
  });
  assert.ok(updated);
  assert.equal(updated.source, "real");
  assert.equal(updated.cpu_usage_pct, 42);
  assert.equal(updated.ram_free_mb, 3100);
  assert.equal(updated.battery_pct, 77);
  assert.equal(updated.charging, false);
  assert.equal(updated.current_temp_c, 48.5);
  assert.deepEqual(updated.accelerators, ["cpu-neon", "vulkan"]);
});

test("JsonFileStorage persists and reloads nodes, models, tokens, and counters atomically", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "phantom-swarm-test-"));
  try {
    const storeA = new JsonFileStorage(tmpDir);
    const swarmA = createDemoSwarm(storeA);
    swarmA.issueToken("Persist-Test-Phone");
    swarmA.persistNow();

    const storeB = new JsonFileStorage(tmpDir);
    const swarmB = new PhantomSwarm(storeB);
    assert.equal(swarmB.getNodeCount(), 4);
    assert.equal(swarmB.tokens.length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("invalid empty prompt and no-available-nodes fail cleanly", async () => {
  const swarm = new PhantomSwarm(new MemoryStorage());
  const emptyJob = await swarm.submit({ prompt: "   " });
  assert.equal(emptyJob.status, JobStatus.FAILED);
  assert.match(emptyJob.result?.error ?? "", /empty/i);

  const noNodeJob = await swarm.submit({ prompt: "valid prompt" });
  assert.equal(noNodeJob.status, JobStatus.FAILED);
  assert.match(noNodeJob.result?.error ?? "", /No available nodes/i);
});

test("model-aware scheduling restricts SDXL Lightning to 6 GB+ RAM nodes", async () => {
  const swarm = createDemoSwarm(new MemoryStorage());
  swarm.start();

  const job = await swarm.submit({
    prompt: "High-RAM architectural dome",
    mode: JobMode.IMAGE_TILES,
    model: "sdxl-lightning-q4",
    steps: 6,
  });

  assert.equal(job.status, JobStatus.COMPLETED);
  const assignedNames = job.assigned_nodes.map((id) => swarm.nodes[id]?.name);
  assert.deepEqual(assignedNames, ["Galaxy-A50-Spectre"]);
  swarm.stop();
});

test("cancelling a running job transitions it to CANCELLED cleanly", async () => {
  const swarm = createDemoSwarm(new MemoryStorage());
  swarm.start();

  const jobPromise = swarm.submit({
    prompt: "Slow render to cancel mid-flight",
    mode: JobMode.IMAGE_SINGLE,
    steps: 30,
  });

  const activeJobId = Object.keys(swarm.jobs)[0];
  setTimeout(() => {
    swarm.cancelJob(activeJobId);
  }, 150);

  const job = await jobPromise;
  assert.equal(job.status, JobStatus.CANCELLED);
  swarm.stop();
});

test("scheduler policies switch ranking order cleanly and reject invalid policies", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "phantom-sched-test-"));
  try {
    const storeA = new JsonFileStorage(tmpDir);
    const swarm = new PhantomSwarm(storeA);
    const coolNode = swarm.registerNode({
      name: "Cool-Phone",
      cpu_cores: 4,
      ram_mb: 3072,
      thermal_limit_c: 80,
      capabilities: [Capability.SD_TXT2IMG],
    });
    const fastNode = swarm.registerNode({
      name: "Fast-Warm-Phone",
      cpu_cores: 10,
      ram_mb: 8192,
      thermal_limit_c: 75,
      capabilities: [Capability.SD_TXT2IMG],
    });

    swarm.ingestHeartbeat(coolNode.node_id, {
      current_temp_c: 30,
      ram_free_mb: 2400,
      network_latency_ms: 90,
    });
    swarm.ingestHeartbeat(fastNode.node_id, {
      current_temp_c: 64,
      ram_free_mb: 6800,
      network_latency_ms: 12,
    });

    assert.equal(swarm.setScheduler("nonexistent-policy"), null);
    assert.equal(swarm.activeScheduler, "balanced");

    assert.equal(swarm.setScheduler("coolest-first"), "coolest-first");
    const coolRanked = swarm.rankNodes([Capability.SD_TXT2IMG]);
    assert.equal(coolRanked[0]?.name, "Cool-Phone");

    assert.equal(swarm.setScheduler("fastest-first"), "fastest-first");
    const fastRanked = swarm.rankNodes([Capability.SD_TXT2IMG]);
    assert.equal(fastRanked[0]?.name, "Fast-Warm-Phone");

    swarm.persistNow();
    const reloaded = new PhantomSwarm(new JsonFileStorage(tmpDir));
    assert.equal(reloaded.activeScheduler, "fastest-first");
    assert.equal(reloaded.getSnapshot().schedulers.length, 3);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("realDispatch validates worker endpoints and blocks SSRF targets", () => {
  assert.deepEqual(validateWorkerEndpoint("192.168.1.42", 8080), {
    ok: true,
    url: "http://192.168.1.42:8080/execute",
  });
  assert.deepEqual(validateWorkerEndpoint("pixel.local", 8080), {
    ok: true,
    url: "http://pixel.local:8080/execute",
  });

  const blockedCases: Array<[string, number]> = [
    ["169.254.169.254", 80],
    ["169.254.170.2", 8080],
    ["metadata.google.internal", 80],
    ["0.0.0.0", 8080],
    ["http://192.168.1.42", 8080],
    ["192.168.1.42/admin", 8080],
    ["192.168.1.42?foo=bar", 8080],
    ["192.168.1.42#frag", 8080],
    ["192.168.1.42", 0],
    ["192.168.1.42", 70000],
    ["192.168.1.42", 80.5],
  ];

  for (const [host, port] of blockedCases) {
    assert.equal(
      validateWorkerEndpoint(host, port).ok,
      false,
      `expected ${host}:${port} to be rejected`
    );
  }
});

test("dispatchChunkToRealNode returns structured failure for blocked or unreachable workers", async () => {
  const swarm = new PhantomSwarm(new MemoryStorage());
  const blockedNode = swarm.registerNode({
    name: "Metadata-Probe",
    host: "169.254.169.254",
    port: 80,
    source: "real",
  });
  const req = normalizeJobRequest({ prompt: "Test prompt", mode: JobMode.IMAGE_SINGLE });
  const chunk = {
    chunk_id: "c1",
    index: 0,
    label: "Full Frame",
    kind: "single" as const,
    node_id: blockedNode.node_id,
    node_name: blockedNode.name,
    reassigned_from: [],
    status: ChunkStatus.PENDING,
    attempts: 0,
    progress: 0,
    seed_used: null,
    duration_sec: 0,
    image_base64: null,
    image_mime: "image/png",
    error: null,
  };

  const blockedRes = await dispatchChunkToRealNode(blockedNode, chunk, req, 42, {
    timeoutMs: 500,
  });
  assert.equal(blockedRes.ok, false);
  assert.match(blockedRes.error ?? "", /Blocked/i);

  const unreachableNode = swarm.registerNode({
    name: "Offline-Termux",
    host: "127.0.0.1",
    port: 1,
    source: "real",
  });
  const unreachableRes = await dispatchChunkToRealNode(unreachableNode, chunk, req, 42, {
    timeoutMs: 600,
  });
  assert.equal(unreachableRes.ok, false);
  assert.ok(Boolean(unreachableRes.error));
});


