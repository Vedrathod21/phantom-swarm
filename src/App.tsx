import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Activity,
  Cpu,
  Flame,
  Play,
  Plus,
  Power,
  Send,
  Square,
  Terminal,
  X,
} from "lucide-react";
import {
  ALL_CAPABILITIES,
  Capability,
  Job,
  JobStatus,
  NodeInfo,
  NodeStatus,
  SwarmState,
} from "./types.ts";

const STATUS_STYLES: Record<NodeStatus, string> = {
  [NodeStatus.ONLINE]: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
  [NodeStatus.BUSY]: "text-[#C8A96B] border-[#C8A96B]/50 bg-[#C8A96B]/10",
  [NodeStatus.THERMAL_THROTTLE]: "text-red-400 border-red-500/40 bg-red-500/10",
  [NodeStatus.OFFLINE]: "text-[#929CAB] border-[#929CAB]/30 bg-white/5",
  [NodeStatus.DEGRADED]: "text-amber-400 border-amber-500/40 bg-amber-500/10",
  [NodeStatus.RECOVERING]: "text-sky-400 border-sky-500/40 bg-sky-500/10",
};

const JOB_STATUS_COLOR: Record<JobStatus, string> = {
  [JobStatus.PENDING]: "text-[#929CAB]",
  [JobStatus.SCHEDULED]: "text-sky-400",
  [JobStatus.RUNNING]: "text-[#C8A96B]",
  [JobStatus.COMPLETED]: "text-emerald-400",
  [JobStatus.FAILED]: "text-red-400",
  [JobStatus.CANCELLED]: "text-[#929CAB]",
  [JobStatus.PARTIAL]: "text-amber-400",
};

export default function App() {
  const [state, setState] = useState<SwarmState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(
    "A cinematic wide shot of an ancient library floating in deep space, golden light, volumetric clouds, 8k"
  );
  const [negativePrompt, setNegativePrompt] = useState(
    "blurry, low quality, text, watermark"
  );
  const [width, setWidth] = useState(512);
  const [height, setHeight] = useState(512);
  const [steps, setSteps] = useState(20);
  const [cfgScale, setCfgScale] = useState(7.5);
  const [seed, setSeed] = useState("");
  const [requiredCap, setRequiredCap] = useState<Capability>(Capability.SD_TXT2IMG);
  const [submitting, setSubmitting] = useState(false);

  const [showAddNode, setShowAddNode] = useState(false);
  const [nodeName, setNodeName] = useState("");
  const [nodeHost, setNodeHost] = useState("10.0.0.15");
  const [nodeSoc, setNodeSoc] = useState("Snapdragon 730");
  const [nodeCores, setNodeCores] = useState(8);
  const [nodeRam, setNodeRam] = useState(6144);
  const [nodeTempLimit, setNodeTempLimit] = useState(76);
  const [nodeCaps, setNodeCaps] = useState<Capability[]>([Capability.SD_TXT2IMG]);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: SwarmState = await res.json();
      setState(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach orchestrator");
    }
  }, []);

  useEffect(() => {
    void fetchState();
    const timer = setInterval(() => {
      void fetchState();
    }, 1000);
    return () => clearInterval(timer);
  }, [fetchState]);

  const handleToggleSwarm = async () => {
    if (!state) return;
    const endpoint = state.running ? "/api/swarm/stop" : "/api/swarm/start";
    const res = await fetch(endpoint, { method: "POST" });
    if (res.ok) {
      setState(await res.json());
    }
  };

  const handleToggleNode = async (nodeId: string) => {
    const res = await fetch(`/api/nodes/${nodeId}/toggle`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
    }
  };

  const handleRunDemo = async () => {
    const res = await fetch("/api/demo", { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setState(data.state);
    }
  };

  const handleSubmitJob = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          negative_prompt: negativePrompt.trim(),
          width,
          height,
          steps,
          cfg_scale: cfgScale,
          seed: seed.trim() ? Number(seed) : null,
          priority: 7,
          require_capabilities: [requiredCap],
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Failed to submit job");
      } else {
        const data = await res.json();
        setState(data.state);
        setError(null);
      }
    } finally {
      setSubmitting(false);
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
  const onlineCount = nodes.filter(
    (n) =>
      n.status === NodeStatus.ONLINE ||
      n.status === NodeStatus.BUSY ||
      n.status === NodeStatus.THERMAL_THROTTLE
  ).length;

  return (
    <div className="min-h-screen bg-[#030509] text-[#D9E0E8]">
      {/* Header */}
      <header className="border-b border-[#C8A96B]/20 bg-[#080F1D]/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#C8A96B]">
              Cloud Dynasty · Infinity Dynasty
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-wider text-[#D9E0E8]">
              PHANTOM SWARM
            </h1>
            <p className="text-xs text-[#929CAB]">
              Beyond Waste. Beyond Limits. E-Waste Supercomputer Orchestrator v0.1
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleRunDemo}
              disabled={!state || state.demo_running}
              className="inline-flex items-center gap-2 rounded-md border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#C8A96B] transition hover:bg-[#C8A96B]/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {state?.demo_running ? "Running Demo…" : "Run Demo (3 Jobs)"}
            </button>

            <button
              onClick={handleToggleSwarm}
              disabled={!state}
              className={`inline-flex items-center gap-2 rounded-md border px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
                state?.running
                  ? "border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              {state?.running ? (
                <>
                  <Square className="h-3.5 w-3.5" /> Stop Swarm
                </>
              ) : (
                <>
                  <Power className="h-3.5 w-3.5" /> Start Swarm
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-6">
        {error && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Summary Counters */}
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#929CAB]">
              Active Nodes
            </p>
            <p className="mt-1 font-mono text-2xl font-medium text-[#C8A96B]">
              {onlineCount} <span className="text-sm text-[#929CAB]">/ {nodes.length}</span>
            </p>
          </div>
          <div className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#929CAB]">
              Total Jobs
            </p>
            <p className="mt-1 font-mono text-2xl font-medium text-[#D9E0E8]">
              {state?.total_jobs ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#929CAB]">
              Completed
            </p>
            <p className="mt-1 font-mono text-2xl font-medium text-emerald-400">
              {state?.completed_jobs ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#929CAB]">
              Failed
            </p>
            <p className="mt-1 font-mono text-2xl font-medium text-red-400">
              {state?.failed_jobs ?? 0}
            </p>
          </div>
        </section>

        {/* Node Status Table */}
        <section className="rounded-lg border border-[#315D91]/35 bg-[#080F1D]">
          <div className="flex items-center justify-between border-b border-[#315D91]/25 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#C8A96B]" />
              <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-[#D9E0E8]">
                Swarm Nodes
              </h2>
            </div>
            <button
              onClick={() => setShowAddNode((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded border border-[#315D91]/50 bg-[#315D91]/15 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#D9E0E8] hover:bg-[#315D91]/30"
            >
              {showAddNode ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showAddNode ? "Close" : "Register Node"}
            </button>
          </div>

          {showAddNode && (
            <form
              onSubmit={handleAddNode}
              className="grid gap-3 border-b border-[#315D91]/25 bg-[#030509]/60 p-5 sm:grid-cols-3"
            >
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Device Name
                </label>
                <input
                  required
                  value={nodeName}
                  onChange={(e) => setNodeName(e.target.value)}
                  placeholder="OnePlus-6T-Wraith"
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#080F1D] px-3 py-1.5 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Host IP
                </label>
                <input
                  value={nodeHost}
                  onChange={(e) => setNodeHost(e.target.value)}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#080F1D] px-3 py-1.5 font-mono text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  SoC
                </label>
                <input
                  value={nodeSoc}
                  onChange={(e) => setNodeSoc(e.target.value)}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#080F1D] px-3 py-1.5 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  CPU Cores
                </label>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={nodeCores}
                  onChange={(e) => setNodeCores(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#080F1D] px-3 py-1.5 font-mono text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  RAM (MB)
                </label>
                <input
                  type="number"
                  min={512}
                  max={65536}
                  step={512}
                  value={nodeRam}
                  onChange={(e) => setNodeRam(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#080F1D] px-3 py-1.5 font-mono text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Thermal Limit (°C)
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={nodeTempLimit}
                  onChange={(e) => setNodeTempLimit(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#080F1D] px-3 py-1.5 font-mono text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Capabilities
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_CAPABILITIES.map((cap) => {
                    const active = nodeCaps.includes(cap);
                    return (
                      <button
                        type="button"
                        key={cap}
                        onClick={() => toggleNodeCap(cap)}
                        className={`rounded border px-2.5 py-1 font-mono text-[11px] transition ${
                          active
                            ? "border-[#C8A96B] bg-[#C8A96B]/20 text-[#C8A96B]"
                            : "border-[#315D91]/40 bg-[#080F1D] text-[#929CAB]"
                        }`}
                      >
                        {cap}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="rounded border border-[#C8A96B]/60 bg-[#C8A96B]/20 px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-[#C8A96B] hover:bg-[#C8A96B]/30"
                >
                  Add to Swarm
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#315D91]/20 font-mono text-[11px] uppercase tracking-wider text-[#929CAB]">
                <tr>
                  <th className="px-5 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">SoC</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Load</th>
                  <th className="px-4 py-3 text-right">Temp °C</th>
                  <th className="px-4 py-3 text-right">Jobs ✓/✗</th>
                  <th className="px-4 py-3">Capabilities</th>
                  <th className="px-5 py-3 text-right">Power</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#315D91]/15 font-mono text-xs">
                {nodes.map((n) => (
                  <tr key={n.node_id} className="hover:bg-[#315D91]/5">
                    <td className="px-5 py-3 font-medium text-[#C8A96B]">{n.node_id}</td>
                    <td className="px-4 py-3 font-sans text-sm text-[#D9E0E8]">{n.name}</td>
                    <td className="px-4 py-3 text-[#929CAB]">
                      {String(n.metadata.soc ?? "—")}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[10px] uppercase tracking-wider ${STATUS_STYLES[n.status]}`}
                      >
                        {n.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">{Math.round(n.load * 100)}%</td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1">
                        {n.current_temp_c >= n.thermal_limit_c - 5 && (
                          <Flame className="h-3 w-3 text-red-400" />
                        )}
                        {n.current_temp_c.toFixed(1)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="text-emerald-400">{n.jobs_completed}</span>
                      <span className="text-[#929CAB]"> / </span>
                      <span className="text-red-400">{n.jobs_failed}</span>
                    </td>
                    <td className="px-4 py-3 text-[#929CAB]">
                      {n.capabilities.join(", ")}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => handleToggleNode(n.node_id)}
                        className="rounded border border-[#315D91]/40 px-2.5 py-1 text-[10px] uppercase tracking-wider text-[#D9E0E8] hover:border-[#C8A96B]/60 hover:text-[#C8A96B]"
                      >
                        {n.status === NodeStatus.OFFLINE ? "Online" : "Offline"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Job Composer + Logs */}
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSubmitJob}
            className="space-y-4 rounded-lg border border-[#315D91]/35 bg-[#080F1D] p-5 lg:col-span-2"
          >
            <div className="flex items-center gap-2 border-b border-[#315D91]/25 pb-3">
              <Send className="h-4 w-4 text-[#C8A96B]" />
              <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-[#D9E0E8]">
                Submit Compute Job
              </h2>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                Prompt
              </label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                required
                placeholder="Describe a scene for the swarm to compute..."
                className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#030509] px-3 py-2 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                Negative Prompt
              </label>
              <input
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#030509] px-3 py-1.5 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Width
                </label>
                <select
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#030509] px-2.5 py-1.5 font-mono text-xs text-[#D9E0E8]"
                >
                  <option value={256}>256</option>
                  <option value={512}>512</option>
                  <option value={768}>768</option>
                  <option value={1024}>1024</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Height
                </label>
                <select
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#030509] px-2.5 py-1.5 font-mono text-xs text-[#D9E0E8]"
                >
                  <option value={256}>256</option>
                  <option value={512}>512</option>
                  <option value={768}>768</option>
                  <option value={1024}>1024</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Steps
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={steps}
                  onChange={(e) => setSteps(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#030509] px-2.5 py-1.5 font-mono text-xs text-[#D9E0E8]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  CFG Scale
                </label>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={20}
                  value={cfgScale}
                  onChange={(e) => setCfgScale(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#030509] px-2.5 py-1.5 font-mono text-xs text-[#D9E0E8]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Seed (optional)
                </label>
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  placeholder="Random"
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#030509] px-2.5 py-1.5 font-mono text-xs text-[#D9E0E8]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#929CAB]">
                  Capability
                </label>
                <select
                  value={requiredCap}
                  onChange={(e) => setRequiredCap(e.target.value as Capability)}
                  className="mt-1 w-full rounded border border-[#315D91]/40 bg-[#030509] px-2.5 py-1.5 font-mono text-xs text-[#D9E0E8]"
                >
                  {ALL_CAPABILITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting || !prompt.trim()}
                className="inline-flex items-center gap-2 rounded-md border border-[#C8A96B] bg-[#C8A96B]/20 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#C8A96B] transition hover:bg-[#C8A96B]/30 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Dispatch to Swarm
              </button>
            </div>
          </form>

          {/* Orchestrator Log */}
          <section className="flex flex-col rounded-lg border border-[#315D91]/35 bg-[#080F1D]">
            <div className="flex items-center gap-2 border-b border-[#315D91]/25 px-4 py-3.5">
              <Terminal className="h-4 w-4 text-[#C8A96B]" />
              <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-[#D9E0E8]">
                Orchestrator Log
              </h2>
            </div>
            <div className="h-72 overflow-y-auto p-4 font-mono text-[11px] leading-relaxed">
              {state?.logs.length ? (
                <ul className="space-y-1.5">
                  {state.logs.map((entry) => (
                    <li key={entry.id} className="flex gap-2">
                      <span className="shrink-0 text-[#929CAB]/70">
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
                <p className="text-[#929CAB]">Waiting for events…</p>
              )}
            </div>
          </section>
        </div>

        {/* Jobs & Outputs */}
        <section className="rounded-lg border border-[#315D91]/35 bg-[#080F1D] p-5">
          <div className="mb-4 flex items-center gap-2 border-b border-[#315D91]/25 pb-3">
            <Activity className="h-4 w-4 text-[#C8A96B]" />
            <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-[#D9E0E8]">
              Jobs &amp; Generated Outputs ({jobs.length})
            </h2>
          </div>

          {jobs.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#929CAB]">
              No jobs submitted yet. Click <span className="text-[#C8A96B]">Run Demo (3 Jobs)</span> or submit a prompt above.
            </p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {jobs.map((job) => (
                <article
                  key={job.job_id}
                  className="overflow-hidden rounded-lg border border-[#315D91]/30 bg-[#030509]"
                >
                  <div className="aspect-square w-full bg-[#080F1D]">
                    {job.result?.image_base64 ? (
                      <img
                        src={`data:${job.result.image_mime};base64,${job.result.image_base64}`}
                        alt={job.request.prompt}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center p-6 text-center font-mono text-xs text-[#929CAB]">
                        <p className={JOB_STATUS_COLOR[job.status]}>
                          {job.status.toUpperCase()}
                        </p>
                        {job.status === JobStatus.RUNNING && (
                          <div className="mt-3 h-1.5 w-40 overflow-hidden rounded-full bg-[#315D91]/20">
                            <div
                              className="h-full bg-[#C8A96B] transition-all"
                              style={{ width: `${Math.round(job.progress * 100)}%` }}
                            />
                          </div>
                        )}
                        {job.result?.error && (
                          <p className="mt-2 text-red-400">{job.result.error}</p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 p-4">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                      <span className="text-[#C8A96B]">#{job.job_id.slice(0, 8)}</span>
                      <span className={JOB_STATUS_COLOR[job.status]}>{job.status}</span>
                    </div>
                    <p className="line-clamp-2 text-xs text-[#D9E0E8]">
                      {job.request.prompt}
                    </p>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-[#315D91]/20 pt-2 font-mono text-[10px] text-[#929CAB]">
                      <span>
                        Node:{" "}
                        <span className="text-[#D9E0E8]">
                          {job.result?.node_id ?? job.assigned_nodes[0] ?? "—"}
                        </span>
                      </span>
                      {job.result?.seed_used !== null && job.result?.seed_used !== undefined && (
                        <span>
                          Seed: <span className="text-[#D9E0E8]">{job.result.seed_used}</span>
                        </span>
                      )}
                      {job.result?.duration_sec ? (
                        <span>
                          {job.result.duration_sec.toFixed(2)}s
                        </span>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
