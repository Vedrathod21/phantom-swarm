import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";

/**
 * Original geometric Cloud Dynasty emblem.
 * Minimal concentric celestial orbit enclosing a sovereign diamond crest.
 */
export function CloudDynastyEmblem({
  className = "h-8 w-8",
  animated = true,
}: {
  className?: string;
  animated?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="32"
        cy="32"
        r="29"
        stroke="url(#cd-ring-grad)"
        strokeWidth="1"
        strokeDasharray="4 6"
        className={animated ? "cd-orbit-slow" : undefined}
      />
      <circle
        cx="32"
        cy="32"
        r="22"
        stroke="rgba(170,183,200,0.35)"
        strokeWidth="1"
      />
      {/* Sovereign horizon & infinity axis */}
      <path
        d="M12 32C18 22 26 22 32 32C38 42 46 42 52 32"
        stroke="url(#cd-gold-grad)"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M32 10L44 32L32 54L20 32L32 10Z"
        stroke="#F4F3EF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="32" r="2.6" fill="#C8A96B" />
      <defs>
        <linearGradient id="cd-ring-grad" x1="0" y1="0" x2="64" y2="64">
          <stop offset="0%" stopColor="#315D91" />
          <stop offset="50%" stopColor="#AAB7C8" />
          <stop offset="100%" stopColor="#C8A96B" />
        </linearGradient>
        <linearGradient id="cd-gold-grad" x1="12" y1="32" x2="52" y2="32">
          <stop offset="0%" stopColor="#315D91" />
          <stop offset="50%" stopColor="#C8A96B" />
          <stop offset="100%" stopColor="#6550A0" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/**
 * Hairline celestial scroll progress indicator.
 */
export function CelestialProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const update = () => {
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
      setProgress(pct);
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-40 h-[2px] bg-[#080F1D]/60 pointer-events-none"
    >
      <div
        className="cd-progress-fill h-full transition-[width] duration-150 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

export type BrandNavTab = "overview" | "compute" | "models" | "system" | "setup";

/**
 * Pillar 07 · THE CONNECTION — Monumental Cloud Dynasty Footer.
 */
export function CloudDynastyFooter({
  onNavigate,
}: {
  onNavigate: (tab: BrandNavTab) => void;
}) {
  const links: Array<{ label: string; tab: BrandNavTab }> = [
    { label: "Overview", tab: "overview" },
    { label: "Compute", tab: "compute" },
    { label: "Models", tab: "models" },
    { label: "System", tab: "system" },
    { label: "Termux Setup", tab: "setup" },
  ];

  return (
    <footer className="mt-24 border-t border-[#AAB7C8]/20 bg-[#030509]/90">
      <div className="mx-auto max-w-[1440px] px-5 pt-16 pb-12 sm:px-8">
        <div className="grid gap-10 pb-14 md:grid-cols-12">
          <div className="space-y-4 md:col-span-7">
            <div className="flex items-center gap-3">
              <CloudDynastyEmblem className="h-9 w-9" />
              <span className="font-mono text-[11px] uppercase tracking-[0.26em] text-[#C8A96B]">
                07 · The Connection — Enter the Dynasty
              </span>
            </div>
            <h2 className="font-display text-3xl font-medium leading-tight text-[#F4F3EF] sm:text-4xl">
              Built on Vision,{" "}
              <span className="font-serif-accent italic text-[#C8A96B]">
                United by Purpose,
              </span>{" "}
              Defined by Infinity.
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[#929CAB]">
              Phantom Swarm transforms discarded Android motherboards into a sovereign,
              self-healing AI compute network under the Cloud Dynasty design architecture.
            </p>
          </div>

          <div className="flex flex-col justify-between gap-6 md:col-span-5 md:items-end">
            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap gap-x-6 gap-y-3 md:justify-end"
            >
              {links.map((link) => (
                <button
                  key={link.tab}
                  type="button"
                  onClick={() => {
                    onNavigate(link.tab);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="font-nav inline-flex items-center gap-1 text-xs uppercase tracking-[0.16em] text-[#AAB7C8] transition-colors hover:text-[#F4F3EF]"
                >
                  {link.label}
                  <ArrowUpRight className="h-3 w-3 text-[#C8A96B]" />
                </button>
              ))}
            </nav>

            <div className="space-y-1 md:text-right">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#D9E0E8]">
                Official Tagline
              </p>
              <p className="font-serif-accent text-lg italic text-[#C8A96B]">
                Beyond Boundaries. Beyond Time.
              </p>
            </div>
          </div>
        </div>

        {/* Monumental Dynasty Wordmark */}
        <div className="border-t border-[#AAB7C8]/15 pt-10">
          <p
            aria-label="Cloud Dynasty"
            className="font-display select-none text-center text-[clamp(2.6rem,9.2vw,8.4rem)] font-medium uppercase leading-none tracking-[0.14em] text-transparent bg-gradient-to-b from-[#F4F3EF] via-[#AAB7C8] to-[#315D91]/40 bg-clip-text"
          >
            Cloud Dynasty
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#252F3D] pt-6 text-[11px] text-[#929CAB]">
            <span className="font-mono uppercase tracking-[0.2em]">
              Phantom Swarm · Sovereign Compute Division
            </span>
            <span className="font-mono uppercase tracking-[0.18em] text-[#AAB7C8]">
              Infinite Possibilities · One Eternal Dynasty
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
