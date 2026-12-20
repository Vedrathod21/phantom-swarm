import { FormEvent, useState } from "react";
import { Check, Copy, KeyRound, ShieldOff } from "lucide-react";
import { JobMode, SwarmState } from "../types.ts";

interface SystemViewProps {
  state: SwarmState;
  onStateUpdate: (next: SwarmState) => void;
}

export function SystemView({ state, onStateUpdate }: SystemViewProps) {
  const [tokenLabel, setTokenLabel] = useState("");
  const [issuedPlaintext, setIssuedPlaintext] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [switchingPolicy, setSwitchingPolicy] = useState<string | null>(null);

  const { analytics } = state;

  const handleSelectScheduler = async (policy: SwarmState["active_scheduler"]) => {
    if (policy === state.active_scheduler || switchingPolicy) return;
    setSwitchingPolicy(policy);
    try {
      const res = await fetch("/api/scheduler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policy }),
      });
      if (res.ok) {
        const data = await res.json();
        onStateUpdate(data.state);
      }
    } finally {
      setSwitchingPolicy(null);
    }
  };

  const handleIssueToken = async (e: FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: tokenLabel.trim() || "Termux Device" }),
    });
    if (res.ok) {
      const data = await res.json();
      setIssuedPlaintext(data.plaintext);
      onStateUpdate(data.state);
      setTokenLabel("");
    }
  };

  const handleRevoke = async (id: string) => {
    const res = await fetch(`/api/tokens/${id}/revoke`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      onStateUpdate(data.state);
    }
  };

  const copyToken = async () => {
    if (!issuedPlaintext) return;
    await navigator.clipboard.writeText(issuedPlaintext);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 1800);
  };

  const modeRows: Array<{ label: string; key: JobMode }> = [
    { label: "4-Tile Distributed Image", key: JobMode.IMAGE_TILES },
    { label: "Video Latent Sequence", key: JobMode.VIDEO_LATENT },
    { label: "Single-Node Image", key: JobMode.IMAGE_SINGLE },
  ];

  return (
    <div className="space-y-10">
      <div className="max-w-2xl space-y-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.26em] text-[#C8A96B]">
          Cloud Dynasty · Sovereignty &amp; Control
        </p>
        <h2 className="font-display text-4xl font-medium text-[#F4F3EF]">
          Analytics, Security &amp; Persistence
        </h2>
        <p className="text-sm text-[#929CAB]">
          Live metrics computed from actual swarm jobs, runtime scheduler policy
          selection, device token access control, and durable audit history.
        </p>
      </div>

      {/* Key Metrics */}
      <section className="grid grid-cols-2 divide-y divide-[#315D91]/20 border-y border-[#315D91]/25 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="py-5 sm:pr-6">
          <p className="text-xs text-[#929CAB]">Success rate</p>
          <p className="mt-1 font-mono text-2xl tabular-nums text-emerald-400">
            {analytics.success_rate_pct}%
          </p>
        </div>
        <div className="py-5 sm:px-6">
          <p className="text-xs text-[#929CAB]">Average render</p>
          <p className="mt-1 font-mono text-2xl tabular-nums text-[#D9E0E8]">
            {analytics.avg_duration_sec.toFixed(1)}s
          </p>
        </div>
        <div className="py-5 sm:px-6">
          <p className="text-xs text-[#929CAB]">Mean health score</p>
          <p className="mt-1 font-mono text-2xl tabular-nums text-[#C8A96B]">
            {analytics.avg_health_score}
            <span className="text-sm text-[#929CAB]"> / 100</span>
          </p>
        </div>
        <div className="py-5 sm:pl-6">
          <p className="text-xs text-[#929CAB]">Pooled free RAM</p>
          <p className="mt-1 font-mono text-2xl tabular-nums text-[#D9E0E8]">
            {(analytics.free_ram_mb / 1024).toFixed(1)}
            <span className="text-sm text-[#929CAB]">
              {" "}
              / {(analytics.total_ram_mb / 1024).toFixed(0)} GB
            </span>
          </p>
        </div>
      </section>

      {/* Node Performance + Mode Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 lg:col-span-7 space-y-4">
          <h3 className="text-sm font-semibold text-[#D9E0E8]">Node Health Comparison</h3>
          <div className="space-y-3.5">
            {analytics.node_performance.map((n) => (
              <div key={n.node_id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#D9E0E8]">
                    {n.name}{" "}
                    <span className="text-[#929CAB]">
                      · {n.source === "real" ? "Real device" : "Simulated"}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-[#929CAB]">
                    Score {n.health_score} · {n.temp_c.toFixed(1)}°C · {n.jobs_completed} done
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded bg-[#030509]">
                  <div
                    className="h-full bg-[#C8A96B] transition-all"
                    style={{ width: `${n.health_score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 lg:col-span-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#D9E0E8]">Workload Breakdown</h3>
          <div className="divide-y divide-[#315D91]/15">
            {modeRows.map((row) => {
              const s = analytics.by_mode[row.key];
              return (
                <div
                  key={row.key}
                  className="flex items-center justify-between py-3 text-xs"
                >
                  <span className="text-[#D9E0E8]">{row.label}</span>
                  <span className="font-mono tabular-nums text-[#929CAB]">
                    {s.count} run{s.count === 1 ? "" : "s"} · {s.avg_duration_sec.toFixed(1)}s avg
                  </span>
                </div>
              );
            })}
          </div>
          <div className="border-t border-[#315D91]/20 pt-3 text-xs text-[#929CAB] space-y-1">
            <p>
              Storage adapter:{" "}
              <span className="font-mono text-[#D9E0E8]">{state.persistence.adapter}</span>
            </p>
            <p>
              Store file:{" "}
              <span className="font-mono text-[#D9E0E8]">{state.persistence.path}</span>
            </p>
            <p>
              Realtime sockets:{" "}
              <span className="font-mono tabular-nums text-[#D9E0E8]">
                {state.ws_clients} connected
              </span>
            </p>
          </div>
        </section>
      </div>

      {/* Scheduler Policy */}
      <section className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#D9E0E8]">
              Orchestrator Scheduler Policy
            </h3>
            <p className="mt-0.5 text-xs text-[#929CAB]">
              Swap node ranking strategy at runtime without restarting the swarm. Active
              policy applies to every newly dispatched chunk and failover retry.
            </p>
          </div>
          <span className="font-mono text-xs text-[#C8A96B]">
            active: {state.active_scheduler}
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {state.schedulers.map((sched) => {
            const isActive = state.active_scheduler === sched.id;
            const isBusy = switchingPolicy === sched.id;
            return (
              <button
                key={sched.id}
                type="button"
                disabled={isBusy}
                onClick={() => handleSelectScheduler(sched.id)}
                className={`rounded-md border p-4 text-left transition-colors ${
                  isActive
                    ? "border-[#C8A96B]/80 bg-[#C8A96B]/10"
                    : "border-[#315D91]/30 bg-[#030509] hover:border-[#C8A96B]/45"
                } ${isBusy ? "opacity-70" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#D9E0E8]">
                    {sched.label}
                  </span>
                  <span
                    className={`font-mono text-[11px] ${
                      isActive ? "text-[#C8A96B]" : "text-[#929CAB]"
                    }`}
                  >
                    {isBusy ? "Applying…" : isActive ? "Selected" : sched.id}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#929CAB]">
                  {sched.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Security Tokens */}
      <section className="rounded-lg border border-[#315D91]/30 bg-[#080F1D] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#D9E0E8]">
              External Device Authorization Tokens
            </h3>
            <p className="mt-0.5 text-xs text-[#929CAB]">
              Tokens are hashed with scrypt on the server and shown only once. When at least
              one token exists (or <span className="font-mono">SWARM_NODE_SECRET</span> is set),
              external Termux heartbeats and registrations require a valid Bearer token.
            </p>
          </div>
        </div>

        <form onSubmit={handleIssueToken} className="flex flex-wrap items-center gap-3">
          <input
            value={tokenLabel}
            onChange={(e) => setTokenLabel(e.target.value)}
            placeholder="Phone label (e.g. Pixel-4a-Lab)"
            className="min-w-[220px] flex-1 rounded-md border border-[#315D91]/35 bg-[#030509] px-3 py-2 text-sm text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-md border border-[#C8A96B]/70 bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-[#030509] hover:bg-[#d5b87d] whitespace-nowrap"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Issue Token
          </button>
        </form>

        {issuedPlaintext && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#C8A96B]/50 bg-[#030509] px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#C8A96B]">
                Copy this token now — it will not be shown again:
              </p>
              <p className="mt-1 truncate font-mono text-xs text-[#D9E0E8]">
                {issuedPlaintext}
              </p>
            </div>
            <button
              type="button"
              onClick={copyToken}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#315D91]/40 px-3 py-1.5 text-xs text-[#D9E0E8] hover:border-[#C8A96B]/60 whitespace-nowrap"
            >
              {copiedToken ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedToken ? "Copied" : "Copy"}
            </button>
          </div>
        )}

        {state.tokens.length > 0 && (
          <div className="overflow-x-auto border-t border-[#315D91]/20 pt-2">
            <table className="w-full text-left text-xs">
              <thead className="text-[#929CAB]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Label</th>
                  <th className="py-2 pr-4 font-medium">Prefix</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Last used</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#315D91]/15 font-mono">
                {state.tokens.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-4 font-sans text-[#D9E0E8]">{t.label}</td>
                    <td className="py-2.5 pr-4 text-[#929CAB]">{t.prefix}…</td>
                    <td className="py-2.5 pr-4">
                      <span className={t.revoked ? "text-red-400" : "text-emerald-400"}>
                        {t.revoked ? "Revoked" : "Active"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-[#929CAB]">
                      {t.last_used_at
                        ? new Date(t.last_used_at).toLocaleTimeString()
                        : "Never"}
                    </td>
                    <td className="py-2.5 text-right">
                      {!t.revoked && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(t.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#315D91]/35 px-2.5 py-1 text-[11px] font-sans text-[#929CAB] hover:border-red-500/50 hover:text-red-300"
                        >
                          <ShieldOff className="h-3 w-3" />
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Audit Log */}
      <section className="rounded-lg border border-[#315D91]/30 bg-[#080F1D]">
        <div className="border-b border-[#315D91]/20 px-5 py-3.5 text-sm font-semibold text-[#D9E0E8]">
          Audit Log ({state.audit_logs.length})
        </div>
        <div className="max-h-72 overflow-y-auto">
          {state.audit_logs.length === 0 ? (
            <p className="p-5 text-xs text-[#929CAB]">No audit entries recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <tbody className="divide-y divide-[#315D91]/15 font-mono">
                {state.audit_logs.slice(0, 40).map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap px-5 py-2.5 tabular-nums text-[#929CAB]">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-3 py-2.5 text-[#C8A96B]">{entry.action}</td>
                    <td className="px-3 py-2.5 text-[#D9E0E8]">{entry.target}</td>
                    <td className="px-3 py-2.5 font-sans text-[#929CAB]">{entry.detail}</td>
                    <td
                      className={`px-5 py-2.5 text-right ${
                        entry.status === "ok"
                          ? "text-emerald-400"
                          : entry.status === "denied"
                          ? "text-amber-400"
                          : "text-red-400"
                      }`}
                    >
                      {entry.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
