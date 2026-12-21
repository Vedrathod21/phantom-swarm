import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Flame, Play, Plus, Power, Send, Square, X } from "lucide-react";
import {
  ALL_CAPABILITIES,
  Capability,
  Job,
  JobMode,
  NodeInfo,
  NodeStatus,
  SwarmState,
} from "./types.ts";
import { TileCompositeView } from "./components/TileCompositeView.tsx";
import { VideoSequencePlayer } from "./components/VideoSequencePlayer.tsx";
import { TermuxSetupView } from "./components/TermuxSetupView.tsx";
import { ModelsView } from "./components/ModelsView.tsx";
import { SystemView } from "./components/SystemView.tsx";
import {
  CelestialProgressBar,
  CloudDynastyEmblem,
  CloudDynastyFooter,
} from "./components/CloudDynastyBrand.tsx";
import {
  EmpireAndLightPillars,
  IdentityPillar,
} from "./components/DynastyPillars.tsx";

import heroSwarmImg from "./assets/images/hero_dead_phone_swarm_1797785255030.jpg";
import libraryImg from "./assets/images/latent_frame_library_1797785255847.jpg";
import cityImg from "./assets/images/latent_frame_city_1797785255863.jpg";
import phoneImg from "./assets/images/latent_frame_phone_1797785255033.jpg";

type TabKey = "overview" | "compute" | "models" | "system" | "setup";
type ComputeSubTab = "images" | "video";

const STATUS_LABEL: Record<NodeStatus, string> = {
  [NodeStatus.ONLINE]: "Online",
  [NodeStatus.OFFLINE]: "Offline",
  [NodeStatus.BUSY]: "Busy",
  [NodeStatus.THERMAL_THROTTLE]: "Throttled",
  [NodeStatus.DEGRADED]: "Degraded",
  [NodeStatus.RECOVERING]: "Recovering",
};

const STATUS_TEXT_COLOR: Record<NodeStatus, string> = {
  [NodeStatus.ONLINE]: "text-emerald-400",
  [NodeStatus.OFFLINE]: "text-[#929CAB]",
  [NodeStatus.BUSY]: "text-[#C8A96B]",
  [NodeStatus.THERMAL_THROTTLE]: "text-red-400",
  [NodeStatus.DEGRADED]: "text-amber-400",
  [NodeStatus.RECOVERING]: "text-sky-400",
};

const REFERENCE_SCENES = [
  {
    title: "Orbital Archive",
    prompt:
      "A cinematic wide shot of an ancient library floating in deep space, golden light, volumetric clouds, 8k",
    image: libraryImg,
    alt: "Ancient stone library floating in deep space illuminated by golden light",
  },
  {
    title: "Nocturne Skyline",
    prompt:
      "Futuristic city at night under a nebula sky, neon reflections on wet streets, cyberpunk, highly detailed",
    image: cityImg,
    alt: "Futuristic night skyline with warm streetlamp reflections on wet streets",
  },
  {
    title: "Silent Constellation",
    prompt:
      "A single dead smartphone glowing with internal constellation of stars, dark background, symbolic",
    image: phoneImg,
    alt: "Dismantled dark smartphone chassis etched with a faint golden constellation",
  },
];

export default function App() {
  const [tab, setTab] = useState<TabKey>("overview");
  const [computeMode, setComputeMode] = useState<ComputeSubTab>("images");
  const [state, setState] = useState<SwarmState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [realtimeWs, setRealtimeWs] = useState(true);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Image composer state
  const [imgPrompt, setImgPrompt] = useState(REFERENCE_SCENES[0].prompt);
  const [imgMode, setImgMode] = useState<JobMode.IMAGE_TILES | JobMode.IMAGE_SINGLE>(
    JobMode.IMAGE_TILES
  );
  const [imgSteps, setImgSteps] = useState(20);
  const [imgPriority, setImgPriority] = useState(7);
  const [imgSeed, setImgSeed] = useState("");
  const [imgCap, setImgCap] = useState<Capability>(Capability.SD_TXT2IMG);
  const [imgModel, setImgModel] = useState("sd1.5-q4");
  const [submittingImg, setSubmittingImg] = useState(false);

  // Video latent composer state
  const [vidPrompt, setVidPrompt] = useState(REFERENCE_SCENES[2].prompt);
  const [frameCount, setFrameCount] = useState<4 | 8>(4);
  const [overlapRatio, setOverlapRatio] = useState(0.25);
  const [vidSteps, setVidSteps] = useState(20);
  const [vidPriority, setVidPriority] = useState(7);
  const [submittingVid, setSubmittingVid] = useState(false);

  // Register node state
  const [showAddNode, setShowAddNode] = useState(false);
  const [nodeName, setNodeName] = useState("");
  const [nodeHost, setNodeHost] = useState("10.0.0.15");
  const [nodeSoc, setNodeSoc] = useState("Snapdragon 730");
  const [nodeCondition, setNodeCondition] = useState("Cracked screen");
  const [nodeCores, setNodeCores] = useState(8);
  const [nodeRam, setNodeRam] = useState(6144);
  const [nodeTempLimit, setNodeTempLimit] = useState(76);
  const [nodeCaps, setNodeCaps] = useState<Capability[]>([
    Capability.SD_TXT2IMG,
    Capability.LATENT_PARALLEL,
  ]);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state");
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error ? `HTTP ${res.status}: ${body.error}` : `HTTP ${res.status}`);
      }
      const data: SwarmState = await res.json();
      setState(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach orchestrator");
    }
  }, []);

  // Server-authoritative WebSocket connection (auto-disabled on serverless hosts like Vercel)
  useEffect(() => {
    let active = true;
    let socket: WebSocket | null = null;

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        if (!active) return;
        setWsConnected(true);
        setError(null);
      };

      socket.onmessage = (event) => {
        if (!active) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "state:snapshot" && msg.data) {
            setState(msg.data as SwarmState);
          }
        } catch {
          // Ignore malformed frames
        }
      };

      socket.onclose = () => {
        if (!active) return;
        setWsConnected(false);
        reconnectTimer.current = setTimeout(connect, 2000);
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    void fetchState();
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((health: { realtime_ws?: boolean } | null) => {
        if (!active) return;
        if (health && health.realtime_ws === false) {
          setRealtimeWs(false);
          setWsConnected(false);
          return;
        }
        setRealtimeWs(true);
        connect();
      })
      .catch(() => {
        if (!active) return;
        connect();
      });

    return () => {
      active = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      socket?.close();
    };
  }, [fetchState]);

  // Light fallback poll when WebSocket is disconnected or unsupported (e.g., Vercel)
  useEffect(() => {
    if (wsConnected) return;
    const timer = setInterval(() => {
      void fetchState();
    }, 3000);
    return () => clearInterval(timer);
  }, [wsConnected, fetchState]);

  const handleRunDemo = async () => {
    const res = await fetch("/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wait: !realtimeWs }),
    });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
      setTab("compute");
      setComputeMode("images");
    }
  };

  const handleToggleSwarm = async () => {
    if (!state) return;
    const res = await fetch(state.running ? "/api/swarm/stop" : "/api/swarm/start", {
      method: "POST",
    });
    if (res.ok) setState(await res.json());
  };

  const handleToggleNode = async (nodeId: string) => {
    const res = await fetch(`/api/nodes/${nodeId}/toggle`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
    }
  };

  const handleInjectFault = async (nodeId: string) => {
    const res = await fetch(`/api/nodes/${nodeId}/fault`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
    }
  };

  const handleToggleAuthorize = async (node: NodeInfo) => {
    const res = await fetch(`/api/nodes/${node.node_id}/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorized: !node.authorized }),
    });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    const res = await fetch(`/api/jobs/${jobId}/cancel`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    const res = await fetch(`/api/jobs/${jobId}/retry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wait: !realtimeWs }),
    });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
    }
  };

  const handleSubmitImage = async (e: FormEvent) => {
    e.preventDefault();
    if (!imgPrompt.trim() || submittingImg) return;
    setSubmittingImg(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: imgPrompt.trim(),
          mode: imgMode,
          width: 512,
          height: 512,
          steps: imgSteps,
          priority: imgPriority,
          cfg_scale: 7.5,
          seed: imgSeed.trim() ? Number(imgSeed) : null,
          model: imgModel,
          require_capabilities: [imgCap],
          wait: !realtimeWs,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setError(null);
      }
    } finally {
      setSubmittingImg(false);
    }
  };

  const handleSubmitVideo = async (e: FormEvent) => {
    e.preventDefault();
    if (!vidPrompt.trim() || submittingVid) return;
    setSubmittingVid(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: vidPrompt.trim(),
          mode: JobMode.VIDEO_LATENT,
          frame_count: frameCount,
          overlap_ratio: overlapRatio,
          width: 640,
          height: 360,
          steps: vidSteps,
          priority: vidPriority,
          cfg_scale: 7.5,
          wait: !realtimeWs,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setError(null);
      }
    } finally {
      setSubmittingVid(false);
    }
  };

  const handleAddNode = async (e: FormEvent) => {
    e.preventDefault();
    if (!nodeName.trim()) return;
    const res = await fetch("/api/nodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: nodeName.trim(),
        host: nodeHost.trim(),
        soc: nodeSoc.trim(),
        condition: nodeCondition.trim(),
        cpu_cores: nodeCores,
        ram_mb: nodeRam,
        thermal_limit_c: nodeTempLimit,
        capabilities: nodeCaps.length > 0 ? nodeCaps : [Capability.SD_TXT2IMG],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
      setNodeName("");
      setShowAddNode(false);
    }
  };

  const toggleNodeCap = (cap: Capability) => {
    setNodeCaps((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]
    );
  };

  const nodes: NodeInfo[] = state ? Object.values(state.nodes) : [];
  const jobs: Job[] = state
    ? Object.values(state.jobs).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
    : [];
  const imageJobs = jobs.filter(
    (j) => j.mode === JobMode.IMAGE_TILES || j.mode === JobMode.IMAGE_SINGLE
  );
  const videoJobs = jobs.filter((j) => j.mode === JobMode.VIDEO_LATENT);

  const onlineNodes = nodes.filter(
    (n) =>
      n.status === NodeStatus.ONLINE ||
      n.status === NodeStatus.BUSY ||
      n.status === NodeStatus.THERMAL_THROTTLE
  ).length;

  const navItems: Array<{ key: TabKey; label: string }> = [
    { key: "overview", label: "Overview" },
    { key: "compute", label: "Compute" },
    { key: "models", label: "Models" },
    { key: "system", label: "System" },
    { key: "setup", label: "Setup" },
  ];

  const renderNodeTable = (compact = false) => (
    <section className="cd-glass overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#AAB7C8]/20 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-xl font-medium text-[#F4F3EF]">Swarm Nodes</h2>
          <span className="font-mono text-xs tabular-nums text-[#AAB7C8]">
            {onlineNodes} / {nodes.length} active
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!compact && (
            <button
              type="button"
              onClick={handleToggleSwarm}
              disabled={!state}
              className="cd-btn-metallic font-nav inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] whitespace-nowrap shrink-0"
            >
              {state?.running ? (
                <>
                  <Square className="h-3 w-3" /> Stop Swarm
                </>
              ) : (
                <>
                  <Power className="h-3 w-3" /> Start Swarm
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddNode((v) => !v)}
            className="cd-btn-metallic font-nav inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] whitespace-nowrap shrink-0"
          >
            {showAddNode ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showAddNode ? "Close" : "Add Phone"}
          </button>
        </div>
      </div>

      {showAddNode && (
        <form
          onSubmit={handleAddNode}
          className="grid gap-4 border-b border-[#315D91]/20 bg-[#030509]/70 p-5 sm:grid-cols-4"
        >
          <div>
            <label className="block text-xs text-[#929CAB]">Device name</label>
            <input
              required
              value={nodeName}
              onChange={(e) => setNodeName(e.target.value)}
              placeholder="OnePlus-6T-Wraith"
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#080F1D] px-3 py-2 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Hardware SoC</label>
            <input
              value={nodeSoc}
              onChange={(e) => setNodeSoc(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#080F1D] px-3 py-2 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Condition</label>
            <input
              value={nodeCondition}
              onChange={(e) => setNodeCondition(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#080F1D] px-3 py-2 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">LAN IP</label>
            <input
              value={nodeHost}
              onChange={(e) => setNodeHost(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#080F1D] px-3 py-2 font-mono text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">CPU cores</label>
            <input
              type="number"
              min={1}
              max={32}
              value={nodeCores}
              onChange={(e) => setNodeCores(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#080F1D] px-3 py-2 font-mono text-sm tabular-nums text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">RAM (MB)</label>
            <input
              type="number"
              min={512}
              max={65536}
              step={512}
              value={nodeRam}
              onChange={(e) => setNodeRam(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#080F1D] px-3 py-2 font-mono text-sm tabular-nums text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Thermal limit (°C)</label>
            <input
              type="number"
              min={50}
              max={100}
              value={nodeTempLimit}
              onChange={(e) => setNodeTempLimit(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#080F1D] px-3 py-2 font-mono text-sm tabular-nums text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-md border border-[#C8A96B]/60 bg-[#C8A96B]/20 px-4 py-2 text-xs font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/30 whitespace-nowrap"
            >
              Register Phone
            </button>
          </div>
          <div className="sm:col-span-4 flex flex-wrap gap-2">
            {ALL_CAPABILITIES.map((cap) => {
              const active = nodeCaps.includes(cap);
              return (
                <button
                  key={cap}
                  type="button"
                  onClick={() => toggleNodeCap(cap)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors whitespace-nowrap ${
                    active
                      ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                      : "border-[#315D91]/30 bg-[#080F1D] text-[#929CAB]"
                  }`}
                >
                  {cap}
                </button>
              );
            })}
          </div>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#315D91]/20 text-xs text-[#929CAB]">
            <tr>
              <th className="px-5 py-2.5 font-medium">Device</th>
              <th className="px-4 py-2.5 font-medium">Hardware</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 text-right font-medium">Health</th>
              <th className="px-4 py-2.5 text-right font-medium">Temp</th>
              <th className="px-4 py-2.5 text-right font-medium">RAM Free</th>
              <th className="px-4 py-2.5 text-right font-medium">Latency</th>
              <th className="px-5 py-2.5 text-right font-medium">Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#315D91]/15">
            {nodes.map((n) => (
              <tr key={n.node_id} className="hover:bg-[#315D91]/5">
                <td className="px-5 py-3">
                  <div className="text-sm font-medium text-[#D9E0E8]">{n.name}</div>
                  <div className="font-mono text-[11px] text-[#929CAB]">
                    {n.node_id} · {n.source === "real" ? "Real" : "Simulated"} ·{" "}
                    {n.charging ? "AC" : `${n.battery_pct}%`}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-[#929CAB]">
                  {String(n.metadata.soc ?? "—")} · {Math.round(n.ram_mb / 1024)} GB
                </td>
                <td className="px-4 py-3 text-xs font-medium">
                  {n.authorized ? (
                    <span className={STATUS_TEXT_COLOR[n.status]}>
                      {STATUS_LABEL[n.status]}
                    </span>
                  ) : (
                    <span className="text-red-400">Blocked</span>
                  )}
                  {n.active_chunks > 0 && (
                    <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#929CAB]">
                      ({n.active_chunks})
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#C8A96B]">
                  {n.health_score}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#D9E0E8]">
                  {n.current_temp_c.toFixed(1)}°C
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#929CAB]">
                  {(n.ram_free_mb / 1024).toFixed(1)} GB
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#929CAB]">
                  {n.status === NodeStatus.OFFLINE ? "—" : `${n.network_latency_ms} ms`}
                </td>
                <td className="px-5 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleInjectFault(n.node_id)}
                      disabled={n.status === NodeStatus.OFFLINE || !n.authorized}
                      title="Simulate thermal spike to trigger automatic failover"
                      className="inline-flex items-center gap-1 rounded border border-[#315D91]/35 px-2.5 py-1 text-xs text-[#929CAB] hover:border-red-500/50 hover:text-red-300 disabled:opacity-35 whitespace-nowrap"
                    >
                      <Flame className="h-3 w-3" />
                      Fault
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleNode(n.node_id)}
                      disabled={!n.authorized}
                      className="rounded border border-[#315D91]/35 px-2.5 py-1 text-xs text-[#D9E0E8] hover:border-[#C8A96B]/60 hover:text-[#C8A96B] disabled:opacity-35 whitespace-nowrap"
                    >
                      {n.status === NodeStatus.OFFLINE ? "Online" : "Offline"}
                    </button>
                    {!compact && (
                      <button
                        type="button"
                        onClick={() => handleToggleAuthorize(n)}
                        className="rounded border border-[#315D91]/35 px-2.5 py-1 text-xs text-[#929CAB] hover:border-[#C8A96B]/60 hover:text-[#D9E0E8] whitespace-nowrap"
                      >
                        {n.authorized ? "Block" : "Allow"}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="min-h-screen text-[#D9E0E8]">
      <CelestialProgressBar />

      {/* Strict 3-Zone Transparent Midnight Glass Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#AAB7C8]/20 bg-[#030509]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
          <button
            type="button"
            onClick={() => setTab("overview")}
            className="flex items-center gap-3 text-left whitespace-nowrap shrink-0"
          >
            <CloudDynastyEmblem className="h-8 w-8" />
            <span className="flex flex-col leading-none">
              <span className="font-display text-xl font-semibold tracking-[0.06em] text-[#F4F3EF]">
                Cloud Dynasty
              </span>
              <span className="font-mono mt-0.5 text-[10px] uppercase tracking-[0.22em] text-[#C8A96B]">
                Phantom Swarm
              </span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-8 font-nav text-xs uppercase tracking-[0.16em]">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                data-active={tab === item.key}
                onClick={() => setTab(item.key)}
                className={`cd-nav-underline py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.key
                    ? "text-[#F4F3EF]"
                    : "text-[#AAB7C8] hover:text-[#F4F3EF]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleRunDemo}
            disabled={!state || state.demo_running}
            className="cd-btn-gold font-nav inline-flex items-center gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            {state?.demo_running ? "Running Demo" : "Run Demo"}
          </button>
        </div>

        <div className="flex items-center gap-6 overflow-x-auto border-t border-[#AAB7C8]/15 px-5 py-2.5 font-nav md:hidden">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`text-[11px] uppercase tracking-[0.14em] transition-colors whitespace-nowrap shrink-0 ${
                tab === item.key ? "font-semibold text-[#C8A96B]" : "text-[#AAB7C8]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-12 px-5 py-10 sm:px-8">
        {error && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
            {error}
          </div>
        )}

        {tab === "overview" && (
          <div className="space-y-16">
            {/* 01 · THE ENTRANCE */}
            <section className="cd-reveal grid items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-center space-y-6 lg:col-span-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#C8A96B]">
                  01 · The Entrance — The Dynasty Begins
                </p>
                <div className="space-y-2">
                  <h1 className="font-display text-4xl font-medium leading-[1.06] text-[#F4F3EF] [text-wrap:balance] sm:text-5xl lg:text-6xl">
                    Compute forged from forgotten silicon
                  </h1>
                  <p className="font-serif-accent text-2xl italic text-[#AAB7C8] sm:text-3xl">
                    Beyond Boundaries, Beyond Time.
                  </p>
                </div>
                <p className="max-w-lg text-sm leading-relaxed text-[#929CAB]">
                  Coordinate discarded Android phones over Termux with live WebSocket
                  sync, pluggable scheduling policies, thermal failover, model
                  compatibility checks, 4-tile image splitting, and latent-parallel video
                  sequences.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTab("compute");
                      setComputeMode("images");
                    }}
                    className="cd-btn-gold font-nav px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] whitespace-nowrap"
                  >
                    Open Compute
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("models")}
                    className="cd-btn-metallic font-nav px-6 py-2.5 text-xs font-medium uppercase tracking-[0.14em] whitespace-nowrap"
                  >
                    Explore Models
                  </button>
                </div>
              </div>

              <div className="cd-reveal cd-reveal-delay-1 cd-glass overflow-hidden lg:col-span-7">
                <img
                  src={heroSwarmImg}
                  alt="Four discarded smartphone motherboards arranged symmetrically on matte black aluminum"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </section>

            {/* Live Telemetry Strip */}
            <section className="cd-reveal cd-reveal-delay-2 grid grid-cols-2 divide-y divide-[#AAB7C8]/20 border-y border-[#AAB7C8]/25 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="py-5 sm:pr-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#AAB7C8]">
                  Active phones
                </p>
                <p className="mt-1.5 font-mono text-2xl tabular-nums text-[#C8A96B]">
                  {onlineNodes}{" "}
                  <span className="text-sm text-[#929CAB]">/ {nodes.length}</span>
                </p>
              </div>
              <div className="py-5 sm:px-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#AAB7C8]">
                  Mean health score
                </p>
                <p className="mt-1.5 font-mono text-2xl tabular-nums text-[#F4F3EF]">
                  {state?.analytics.avg_health_score ?? 0}
                  <span className="text-sm text-[#929CAB]"> / 100</span>
                </p>
              </div>
              <div className="py-5 sm:px-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#AAB7C8]">
                  Automatic failovers
                </p>
                <p className="mt-1.5 font-mono text-2xl tabular-nums text-[#F4F3EF]">
                  {state?.total_failovers ?? 0}
                </p>
              </div>
              <div className="flex items-center justify-between py-5 sm:pl-6">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#AAB7C8]">
                    Sync channel
                  </p>
                  <p className="mt-1.5 font-mono text-lg text-[#F4F3EF]">
                    {wsConnected ? "Live WS" : "HTTP"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleSwarm}
                  disabled={!state}
                  className="cd-btn-metallic font-nav px-3.5 py-1.5 text-[11px] uppercase tracking-[0.14em] whitespace-nowrap"
                >
                  {state?.running ? "Stop" : "Start"}
                </button>
              </div>
            </section>

            {renderNodeTable(true)}

            {/* 02 · THE IDENTITY */}
            <IdentityPillar />

            {/* 04 · THE CREATION — Reference Scenes */}
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#C8A96B]">
                    04 · The Creation — Ideas Into Reality
                  </p>
                  <h2 className="font-display text-3xl font-medium text-[#F4F3EF] sm:text-4xl">
                    Reference Scenes
                  </h2>
                </div>
                <p className="text-xs text-[#929CAB]">
                  Load any preset directly into the distributed tile renderer or video
                  latent lab.
                </p>
              </div>
              <div className="grid gap-6 md:grid-cols-3">
                {REFERENCE_SCENES.map((scene) => (
                  <article
                    key={scene.title}
                    className="cd-glass cd-glass-interactive flex flex-col overflow-hidden"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-[#030509]">
                      <img
                        src={scene.image}
                        alt={scene.alt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                      <div className="space-y-1.5">
                        <h3 className="font-display text-xl font-medium text-[#F4F3EF]">
                          {scene.title}
                        </h3>
                        <p className="text-xs leading-relaxed text-[#929CAB]">
                          {scene.prompt}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 border-t border-[#AAB7C8]/20 pt-3 font-nav text-xs uppercase tracking-[0.12em]">
                        <button
                          type="button"
                          onClick={() => {
                            setImgPrompt(scene.prompt);
                            setTab("compute");
                            setComputeMode("images");
                          }}
                          className="text-[#C8A96B] hover:underline whitespace-nowrap"
                        >
                          Render tiles
                        </button>
                        <span aria-hidden="true" className="text-[#315D91]">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setVidPrompt(scene.prompt);
                            setTab("compute");
                            setComputeMode("video");
                          }}
                          className="text-[#F4F3EF] hover:underline whitespace-nowrap"
                        >
                          Split video
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* 03 · THE EMPIRE, 05 · THE LIGHT REALM, 06 · THE LEGACY */}
            <EmpireAndLightPillars
              state={state}
              onlineNodes={onlineNodes}
              totalNodes={nodes.length}
              onNavigate={(nextTab, nextComputeMode) => {
                setTab(nextTab);
                if (nextComputeMode) setComputeMode(nextComputeMode);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </div>
        )}

        {tab === "compute" && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1 rounded-md border border-[#315D91]/30 bg-[#080F1D] p-1">
                <button
                  type="button"
                  onClick={() => setComputeMode("images")}
                  className={`rounded px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    computeMode === "images"
                      ? "bg-[#C8A96B]/20 text-[#C8A96B]"
                      : "text-[#929CAB] hover:text-[#D9E0E8]"
                  }`}
                >
                  Image Swarm
                </button>
                <button
                  type="button"
                  onClick={() => setComputeMode("video")}
                  className={`rounded px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    computeMode === "video"
                      ? "bg-[#C8A96B]/20 text-[#C8A96B]"
                      : "text-[#929CAB] hover:text-[#D9E0E8]"
                  }`}
                >
                  Video Latent Lab
                </button>
              </div>
              <span className="font-mono text-xs text-[#929CAB]">
                {wsConnected ? "WebSocket connected" : "Reconnecting…"}
              </span>
            </div>

            {computeMode === "images" ? (
              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleSubmitImage}
                  className="space-y-4 rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 lg:col-span-7"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#315D91]/20 pb-3">
                    <h2 className="text-sm font-semibold text-[#D9E0E8]">
                      Distributed Image Job
                    </h2>
                    <div className="flex items-center gap-1 rounded-md border border-[#315D91]/30 bg-[#030509] p-1">
                      <button
                        type="button"
                        onClick={() => setImgMode(JobMode.IMAGE_TILES)}
                        className={`rounded px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                          imgMode === JobMode.IMAGE_TILES
                            ? "bg-[#C8A96B]/20 text-[#C8A96B]"
                            : "text-[#929CAB] hover:text-[#D9E0E8]"
                        }`}
                      >
                        4-Tile Split
                      </button>
                      <button
                        type="button"
                        onClick={() => setImgMode(JobMode.IMAGE_SINGLE)}
                        className={`rounded px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                          imgMode === JobMode.IMAGE_SINGLE
                            ? "bg-[#C8A96B]/20 text-[#C8A96B]"
                            : "text-[#929CAB] hover:text-[#D9E0E8]"
                        }`}
                      >
                        Single Node
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#929CAB]">Prompt</label>
                    <textarea
                      rows={3}
                      required
                      value={imgPrompt}
                      onChange={(e) => setImgPrompt(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="block text-xs text-[#929CAB]">Steps</label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={imgSteps}
                        onChange={(e) => setImgSteps(Number(e.target.value))}
                        className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#929CAB]">Priority</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={imgPriority}
                        onChange={(e) => setImgPriority(Number(e.target.value))}
                        className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#929CAB]">Seed</label>
                      <input
                        type="number"
                        value={imgSeed}
                        onChange={(e) => setImgSeed(e.target.value)}
                        placeholder="Random"
                        className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#929CAB]">Capability</label>
                      <select
                        value={imgCap}
                        onChange={(e) => setImgCap(e.target.value as Capability)}
                        className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-2.5 py-2 font-mono text-xs text-[#D9E0E8]"
                      >
                        {ALL_CAPABILITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#929CAB]">Model (enforces RAM, CPU &amp; storage compatibility)</label>
                    <select
                      value={imgModel}
                      onChange={(e) => setImgModel(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs text-[#D9E0E8]"
                    >
                      {(state?.models ?? [])
                        .filter((m) => m.task === "image")
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} — {m.compatible_node_count} compatible node{m.compatible_node_count === 1 ? "" : "s"}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-[#929CAB]">
                      Trigger <span className="text-[#D9E0E8]">Fault</span> on any phone mid-run to
                      verify automatic failover.
                    </p>
                    <button
                      type="submit"
                      disabled={submittingImg || !imgPrompt.trim()}
                      className="inline-flex items-center gap-2 rounded-md border border-[#C8A96B]/70 bg-[#C8A96B] px-5 py-2 text-xs font-semibold text-[#030509] hover:bg-[#d5b87d] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Dispatch Job
                    </button>
                  </div>
                </form>

                <section className="flex flex-col rounded-lg border border-[#315D91]/30 bg-[#080F1D] lg:col-span-5">
                  <div className="border-b border-[#315D91]/20 px-4 py-3.5 text-sm font-semibold text-[#D9E0E8]">
                    Orchestrator Events
                  </div>
                  <div className="max-h-64 overflow-y-auto p-4 font-mono text-[11px] leading-relaxed">
                    {state?.logs.length ? (
                      <ul className="space-y-1.5">
                        {state.logs.slice(0, 20).map((entry) => (
                          <li key={entry.id} className="flex gap-2">
                            <span className="shrink-0 tabular-nums text-[#929CAB]/70">
                              {new Date(entry.timestamp).toLocaleTimeString()}
                            </span>
                            <span
                              className={
                                entry.level === "success"
                                  ? "text-emerald-400"
                                  : entry.level === "error"
                                  ? "text-red-400"
                                  : entry.level === "warn"
                                  ? "text-[#C8A96B]"
                                  : "text-[#D9E0E8]"
                              }
                            >
                              {entry.message}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[#929CAB]">No events yet.</p>
                    )}
                  </div>
                </section>
              </div>
            ) : (
              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleSubmitVideo}
                  className="space-y-4 rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 lg:col-span-7"
                >
                  <div className="border-b border-[#315D91]/20 pb-3">
                    <h2 className="text-sm font-semibold text-[#D9E0E8]">
                      Video Diffusion Latent Parallelism
                    </h2>
                  </div>

                  <div>
                    <label className="block text-xs text-[#929CAB]">Prompt</label>
                    <textarea
                      rows={3}
                      required
                      value={vidPrompt}
                      onChange={(e) => setVidPrompt(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="block text-xs text-[#929CAB]">Keyframes</label>
                      <select
                        value={frameCount}
                        onChange={(e) => setFrameCount(Number(e.target.value) === 8 ? 8 : 4)}
                        className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-2.5 py-2 font-mono text-xs text-[#D9E0E8]"
                      >
                        <option value={4}>4 frames</option>
                        <option value={8}>8 frames</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#929CAB]">Overlap</label>
                      <input
                        type="number"
                        step={0.05}
                        min={0.1}
                        max={0.5}
                        value={overlapRatio}
                        onChange={(e) => setOverlapRatio(Number(e.target.value))}
                        className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#929CAB]">Steps / frame</label>
                      <input
                        type="number"
                        min={4}
                        max={40}
                        value={vidSteps}
                        onChange={(e) => setVidSteps(Number(e.target.value))}
                        className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#929CAB]">Priority</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={vidPriority}
                        onChange={(e) => setVidPriority(Number(e.target.value))}
                        className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={submittingVid || !vidPrompt.trim()}
                      className="inline-flex items-center gap-2 rounded-md border border-[#C8A96B]/70 bg-[#C8A96B] px-5 py-2 text-xs font-semibold text-[#030509] hover:bg-[#d5b87d] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Render Sequence
                    </button>
                  </div>
                </form>

                <div className="space-y-3 rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 lg:col-span-5">
                  <h3 className="border-b border-[#315D91]/20 pb-3 text-sm font-semibold text-[#D9E0E8]">
                    Temporal Window Strategy
                  </h3>
                  <ol className="space-y-2.5 text-xs leading-relaxed text-[#929CAB]">
                    <li>
                      <span className="font-mono text-[#C8A96B]">01</span> — Splits prompt into{" "}
                      {frameCount} overlapping windows ({Math.round(overlapRatio * 100)}% overlap).
                    </li>
                    <li>
                      <span className="font-mono text-[#C8A96B]">02</span> — Prefers{" "}
                      <span className="font-mono text-[#D9E0E8]">latent_parallel</span> nodes and
                      spills excess frames to healthy peers.
                    </li>
                    <li>
                      <span className="font-mono text-[#C8A96B]">03</span> — Mid-frame faults trigger
                      automatic migration without discarding completed frames.
                    </li>
                  </ol>
                </div>
              </div>
            )}

            {renderNodeTable()}

            {computeMode === "images" ? (
              <section className="space-y-4">
                <h2 className="text-sm font-semibold text-[#D9E0E8]">
                  Rendered Outputs ({imageJobs.length})
                </h2>
                {imageJobs.length === 0 ? (
                  <div className="rounded-lg border border-[#315D91]/25 bg-[#080F1D] p-10 text-center">
                    <p className="text-sm text-[#929CAB]">
                      No image renders yet. Dispatch a 4-tile job above or run the demo.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-6 md:grid-cols-2">
                    {imageJobs.map((job) => (
                      <div
                        key={job.job_id}
                        className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5"
                      >
                        <TileCompositeView
                          job={job}
                          onCancel={handleCancelJob}
                          onRetry={handleRetryJob}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="space-y-4">
                <h2 className="text-sm font-semibold text-[#D9E0E8]">
                  Video Sequences ({videoJobs.length})
                </h2>
                {videoJobs.length === 0 ? (
                  <div className="rounded-lg border border-[#315D91]/25 bg-[#080F1D] p-10 text-center">
                    <p className="text-sm text-[#929CAB]">
                      No video sequences yet. Dispatch a 4-frame or 8-frame job above.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {videoJobs.map((job) => (
                      <div
                        key={job.job_id}
                        className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5"
                      >
                        <VideoSequencePlayer
                          job={job}
                          onCancel={handleCancelJob}
                          onRetry={handleRetryJob}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {tab === "models" && state && (
          <ModelsView state={state} onStateUpdate={setState} />
        )}

        {tab === "system" && state && (
          <SystemView state={state} onStateUpdate={setState} />
        )}

        {tab === "setup" && <TermuxSetupView />}
      </main>

      <CloudDynastyFooter onNavigate={(nextTab) => setTab(nextTab)} />
    </div>
  );
}
