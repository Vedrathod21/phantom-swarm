import { ArrowUpRight, Cpu, Film, Layers, Shield, Terminal } from "lucide-react";
import { SwarmState } from "../types.ts";
import { BrandNavTab } from "./CloudDynastyBrand.tsx";

const CORE_PRINCIPLES = [
  {
    index: "I",
    name: "Eternal",
    text: "Timeless architecture built to outlast hardware cycles and transient software trends.",
  },
  {
    index: "II",
    name: "Celestial",
    text: "Quiet depth, disciplined negative space, and coordinated nodes moving like a constellation.",
  },
  {
    index: "III",
    name: "Sovereign",
    text: "Self-hosted orchestration, scrypt-hashed device tokens, and operator-owned compute.",
  },
  {
    index: "IV",
    name: "Intelligent",
    text: "Model-aware placement, thermal headroom protection, and automatic mid-job failover.",
  },
];

interface DynastyPillarsProps {
  state: SwarmState | null;
  onlineNodes: number;
  totalNodes: number;
  onNavigate: (tab: BrandNavTab, computeMode?: "images" | "video") => void;
}

export function IdentityPillar() {
  return (
    <section
      aria-labelledby="pillar-identity"
      className="relative border-y border-[#AAB7C8]/20 py-20"
    >
      <div className="grid gap-12 lg:grid-cols-12 lg:items-end">
        <div className="space-y-6 lg:col-span-7">
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#C8A96B]">
            02 · The Identity — The DNA of a Dynasty
          </p>
          <h2
            id="pillar-identity"
            className="font-display text-4xl font-medium uppercase leading-[1.05] tracking-[0.04em] text-[#F4F3EF] sm:text-5xl lg:text-6xl"
          >
            We were never made to fit the sky.
          </h2>
          <p className="font-serif-accent text-3xl italic text-[#C8A96B] sm:text-4xl">
            We were made to redefine infinity.
          </p>
          <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#AAB7C8]">
            Cloud Dynasty · Founding Philosophy
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:col-span-5">
          {CORE_PRINCIPLES.map((item) => (
            <div
              key={item.name}
              className="border-t border-[#AAB7C8]/25 pt-4 space-y-1.5"
            >
              <div className="flex items-baseline justify-between">
                <h3 className="font-display text-2xl font-medium text-[#F4F3EF]">
                  {item.name}
                </h3>
                <span className="font-mono text-[11px] text-[#C8A96B]">
                  {item.index}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#929CAB]">
                {item.text}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function EmpireAndLightPillars({
  state,
  onlineNodes,
  totalNodes,
  onNavigate,
}: DynastyPillarsProps) {
  const divisions: Array<{
    code: string;
    title: string;
    subtitle: string;
    icon: typeof Layers;
    tab: BrandNavTab;
    computeMode?: "images" | "video";
  }> = [
    {
      code: "01",
      title: "Image Swarm",
      subtitle:
        "Split cinematic prompts across 4 parallel tile workers with automatic failover.",
      icon: Layers,
      tab: "compute",
      computeMode: "images",
    },
    {
      code: "02",
      title: "Video Latent Lab",
      subtitle:
        "Schedule ordered keyframes with progressive seeds and overlapping temporal windows.",
      icon: Film,
      tab: "compute",
      computeMode: "video",
    },
    {
      code: "03",
      title: "Model Registry",
      subtitle:
        "Evaluate live RAM, CPU core, storage, and capability compatibility per node.",
      icon: Cpu,
      tab: "models",
    },
    {
      code: "04",
      title: "System & Policies",
      subtitle:
        "Switch scheduler policies at runtime, issue device tokens, and inspect audit logs.",
      icon: Shield,
      tab: "system",
    },
    {
      code: "05",
      title: "Termux Edge Nodes",
      subtitle:
        "Bootstrap salvaged Android motherboards with live telemetry and opt-in HTTP dispatch.",
      icon: Terminal,
      tab: "setup",
    },
  ];

  const milestones = [
    {
      label: "Active Phones",
      value: `${onlineNodes} / ${totalNodes}`,
      detail: "Online swarm capacity",
    },
    {
      label: "Completed Jobs",
      value: String(state?.completed_jobs ?? 0),
      detail: "Recorded in persistent store",
    },
    {
      label: "Thermal Failovers",
      value: String(state?.total_failovers ?? 0),
      detail: "Self-healed chunk migrations",
    },
    {
      label: "Registered Models",
      value: String(state?.models.length ?? 0),
      detail: `Active policy: ${state?.active_scheduler ?? "balanced"}`,
    },
  ];

  return (
    <div className="space-y-24">
      {/* 03 · THE EMPIRE */}
      <section aria-labelledby="pillar-empire" className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#C8A96B]">
              03 · The Empire — The Ecosystem
            </p>
            <h2
              id="pillar-empire"
              className="font-display text-3xl font-medium text-[#F4F3EF] sm:text-4xl"
            >
              One Sovereign Control Plane
            </h2>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-[#929CAB]">
            Every division inside Phantom Swarm operates as an interconnected unit—
            royal in presence, precise in execution.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {divisions.map((div) => {
            const Icon = div.icon;
            return (
              <button
                key={div.code}
                type="button"
                onClick={() => onNavigate(div.tab, div.computeMode)}
                className="cd-glass cd-glass-interactive group flex flex-col justify-between gap-6 p-6 text-left"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#AAB7C8]/25 bg-[#030509]/70 text-[#C8A96B]">
                    <Icon className="h-4 w-4" strokeWidth={1.6} />
                  </div>
                  <span className="font-mono text-[11px] tracking-[0.2em] text-[#AAB7C8]/70">
                    {div.code}
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-2xl font-medium text-[#F4F3EF]">
                      {div.title}
                    </h3>
                    <ArrowUpRight className="h-4 w-4 text-[#C8A96B] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                  <p className="text-xs leading-relaxed text-[#929CAB]">
                    {div.subtitle}
                  </p>
                </div>
              </button>
            );
          })}

          <div className="flex flex-col justify-between rounded-[14px] border border-[#C8A96B]/25 bg-gradient-to-br from-[#080F1D] via-[#101827]/90 to-[#315D91]/20 p-6">
            <span className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#C8A96B]">
              Signature Lines
            </span>
            <div className="space-y-2.5 pt-6">
              <p className="font-serif-accent text-2xl italic leading-snug text-[#F4F3EF]">
                “The Future Has No Ceiling.”
              </p>
              <p className="text-xs leading-relaxed text-[#AAB7C8]">
                An Empire of Infinite Possibilities — Where Vision Becomes Legacy.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 05 · THE LIGHT REALM */}
      <section
        aria-labelledby="pillar-light-realm"
        className="overflow-hidden rounded-[16px] border border-[#AAB7C8]/40 bg-[#F4F3EF] px-7 py-16 text-[#030509] shadow-[0_24px_70px_rgba(0,0,0,0.55)] sm:px-12 lg:py-20"
      >
        <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
          <div className="space-y-5 lg:col-span-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#315D91]">
              A Different Dimension · 05 · The Vision
            </p>
            <h2
              id="pillar-light-realm"
              className="font-display text-4xl font-medium leading-[1.06] text-[#030509] sm:text-5xl lg:text-6xl"
            >
              Not everything extraordinary lives in darkness.
            </h2>
            <p className="font-serif-accent text-3xl italic text-[#315D91] sm:text-4xl">
              Some things are born in light.
            </p>
            <p className="max-w-xl text-sm leading-relaxed text-[#252F3D]">
              A space dedicated to clarity, imagination, and the limitless possibilities
              of creation—turning forgotten silicon into accessible intelligence beyond
              the horizon.
            </p>
          </div>
          <div className="flex flex-col items-start gap-4 lg:col-span-4 lg:items-end">
            <button
              type="button"
              onClick={() => onNavigate("compute", "video")}
              className="font-nav inline-flex items-center gap-2 rounded-[10px] border border-[#030509] bg-[#030509] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#F4F3EF] transition-colors hover:bg-[#080F1D]"
            >
              Discover the Vision
              <ArrowUpRight className="h-4 w-4 text-[#C8A96B]" />
            </button>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#315D91]">
              Born Beyond the Ordinary
            </p>
          </div>
        </div>
      </section>

      {/* 06 · THE LEGACY */}
      <section aria-labelledby="pillar-legacy" className="space-y-6">
        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#C8A96B]">
            06 · The Legacy — Stories That Remain
          </p>
          <h2
            id="pillar-legacy"
            className="font-display text-3xl font-medium text-[#F4F3EF] sm:text-4xl"
          >
            Live Swarm Milestones
          </h2>
        </div>

        <div className="grid grid-cols-2 divide-y divide-[#AAB7C8]/20 border-y border-[#AAB7C8]/25 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {milestones.map((m) => (
            <div key={m.label} className="py-6 lg:px-6 lg:first:pl-0 lg:last:pr-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#AAB7C8]">
                {m.label}
              </p>
              <p className="mt-2 font-display text-4xl font-medium tabular-nums text-[#F4F3EF]">
                {m.value}
              </p>
              <p className="mt-1 text-xs text-[#929CAB]">{m.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
