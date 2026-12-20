import { FormEvent, useState } from "react";
import { Plus, X } from "lucide-react";
import {
  ALL_CAPABILITIES,
  BackendId,
  Capability,
  SwarmState,
} from "../types.ts";

interface ModelsViewProps {
  state: SwarmState;
  onStateUpdate: (next: SwarmState) => void;
}

const AVAILABILITY_LABEL = {
  simulated: "Simulated",
  requires_weights: "Requires weights",
  installed: "Installed",
};

export function ModelsView({ state, onStateUpdate }: ModelsViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [backend, setBackend] = useState<BackendId>("llama.cpp");
  const [task, setTask] = useState<"image" | "llm" | "embedding" | "video">("llm");
  const [quantization, setQuantization] = useState("Q4_K_M");
  const [ramReq, setRamReq] = useState(2048);
  const [storageReq, setStorageReq] = useState(1200);
  const [minCores, setMinCores] = useState(4);
  const [cap, setCap] = useState<Capability>(Capability.LLM_INFERENCE);
  const [error, setError] = useState<string | null>(null);

  const totalNodes = Object.keys(state.nodes).length;

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        name,
        backend,
        task,
        quantization,
        ram_required_mb: ramReq,
        storage_required_mb: storageReq,
        min_cores: minCores,
        required_capability: cap,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not register model");
      return;
    }
    onStateUpdate(data.state);
    setId("");
    setName("");
    setShowForm(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.26em] text-[#C8A96B]">
            Cloud Dynasty · Compute Registry
          </p>
          <h2 className="font-display text-4xl font-medium text-[#F4F3EF]">
            Model Registry &amp; Engine Backends
          </h2>
          <p className="text-sm text-[#929CAB]">
            Compatibility is evaluated live against every registered phone’s RAM, storage, CPU
            cores, and declared capabilities.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="cd-btn-metallic font-nav inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] whitespace-nowrap"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showForm ? "Close" : "Register Model"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleRegister}
          className="grid gap-4 rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 sm:grid-cols-4"
        >
          {error && (
            <p className="sm:col-span-4 text-xs text-red-400">{error}</p>
          )}
          <div>
            <label className="block text-xs text-[#929CAB]">Model ID</label>
            <input
              required
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="qwen2-1.5b-q4"
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs text-[#D9E0E8]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#929CAB]">Display name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Qwen 2 1.5B Instruct (Q4_K_M)"
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 text-xs text-[#D9E0E8]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Backend engine</label>
            <select
              value={backend}
              onChange={(e) => setBackend(e.target.value as BackendId)}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-2.5 py-2 font-mono text-xs text-[#D9E0E8]"
            >
              <option value="stable-diffusion.cpp">stable-diffusion.cpp</option>
              <option value="llama.cpp">llama.cpp</option>
              <option value="onnx-runtime">onnx-runtime</option>
              <option value="simulated-svg">simulated-svg</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Task</label>
            <select
              value={task}
              onChange={(e) =>
                setTask(e.target.value as "image" | "llm" | "embedding" | "video")
              }
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-2.5 py-2 font-mono text-xs text-[#D9E0E8]"
            >
              <option value="llm">llm</option>
              <option value="image">image</option>
              <option value="video">video</option>
              <option value="embedding">embedding</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">RAM required (MB)</label>
            <input
              type="number"
              min={256}
              max={65536}
              value={ramReq}
              onChange={(e) => setRamReq(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Storage (MB)</label>
            <input
              type="number"
              min={10}
              value={storageReq}
              onChange={(e) => setStorageReq(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Capability</label>
            <select
              value={cap}
              onChange={(e) => setCap(e.target.value as Capability)}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-2.5 py-2 font-mono text-xs text-[#D9E0E8]"
            >
              {ALL_CAPABILITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Quantization</label>
            <input
              value={quantization}
              onChange={(e) => setQuantization(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs text-[#D9E0E8]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929CAB]">Min CPU cores</label>
            <input
              type="number"
              min={1}
              max={32}
              value={minCores}
              onChange={(e) => setMinCores(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 font-mono text-xs tabular-nums text-[#D9E0E8]"
            />
          </div>
          <div className="sm:col-span-2 flex items-end justify-end">
            <button
              type="submit"
              className="rounded-md border border-[#C8A96B]/70 bg-[#C8A96B] px-5 py-2 text-xs font-semibold text-[#030509] hover:bg-[#d5b87d]"
            >
              Save Model
            </button>
          </div>
        </form>
      )}

      {/* Models Compatibility Table */}
      <section className="rounded-lg border border-[#315D91]/30 bg-[#080F1D]">
        <div className="border-b border-[#315D91]/20 px-5 py-3.5 text-sm font-semibold text-[#D9E0E8]">
          Registered Models ({state.models.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#315D91]/20 text-xs text-[#929CAB]">
              <tr>
                <th className="px-5 py-2.5 font-medium">Model</th>
                <th className="px-4 py-2.5 font-medium">Backend</th>
                <th className="px-4 py-2.5 font-medium">Quant</th>
                <th className="px-4 py-2.5 text-right font-medium">RAM / Disk</th>
                <th className="px-4 py-2.5 text-right font-medium">Compatible</th>
                <th className="px-5 py-2.5 font-medium">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#315D91]/15">
              {state.models.map((m) => (
                <tr key={m.id} className="hover:bg-[#315D91]/5">
                  <td className="px-5 py-3">
                    <div className="text-sm font-medium text-[#D9E0E8]">{m.name}</div>
                    <div className="mt-0.5 text-xs text-[#929CAB]">{m.notes}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#929CAB]">
                    {m.backend}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#929CAB]">
                    {m.quantization}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#D9E0E8]">
                    {(m.ram_required_mb / 1024).toFixed(1)} GB ·{" "}
                    {(m.storage_required_mb / 1024).toFixed(1)} GB
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    <span
                      className={
                        m.compatible_node_count > 0 ? "text-emerald-400" : "text-red-400"
                      }
                    >
                      {m.compatible_node_count}
                    </span>
                    <span className="text-[#929CAB]"> / {totalNodes}</span>
                  </td>
                  <td className="px-5 py-3 text-xs text-[#929CAB]">
                    {AVAILABILITY_LABEL[m.availability]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Engine Backends */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[#D9E0E8]">
          Pluggable Compute Backends
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {state.backends.map((b) => (
            <div
              key={b.id}
              className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#D9E0E8]">{b.label}</h4>
                <span
                  className={`text-xs ${
                    b.status === "active" ? "text-emerald-400" : "text-[#C8A96B]"
                  }`}
                >
                  {b.status === "active" ? "Active" : "Requires Termux binary"}
                </span>
              </div>
              <p className="font-mono text-[11px] text-[#929CAB]">
                {b.binary_name} · {b.tasks.join(", ")}
              </p>
              <p className="text-xs leading-relaxed text-[#929CAB]">{b.notes}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
