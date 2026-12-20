import { useEffect, useState } from "react";
import { Check, Copy, Download } from "lucide-react";

export function TermuxSetupView() {
  const [script, setScript] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const registerCurl = `curl -X POST ${origin}/api/nodes \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <NODE_TOKEN>" \\
  -d '{
    "name": "Pixel-4a-Lab",
    "host": "192.168.1.42",
    "source": "real",
    "soc": "Snapdragon 730G",
    "cpu_cores": 8,
    "ram_mb": 6144,
    "thermal_limit_c": 76,
    "capabilities": ["sd_txt2img", "latent_parallel"]
  }'

# Then start live telemetry heartbeats on the phone:
SWARM_URL="${origin}" \\
NODE_ID="<node_id_from_response>" \\
NODE_TOKEN="<NODE_TOKEN>" \\
bash ~/phantom_node/start_agent.sh`;

  useEffect(() => {
    fetch("/api/setup-script")
      .then((res) => {
        if (!res.ok) throw new Error("Could not load setup_node.sh");
        return res.json();
      })
      .then((data) => setScript(data.content || ""))
      .catch(() => setScript("# Unable to load scripts/setup_node.sh from server."))
      .finally(() => setLoading(false));
  }, []);

  const copyText = async (text: string, onDone: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone(true);
      setTimeout(() => onDone(false), 1800);
    } catch {
      onDone(false);
    }
  };

  const downloadScript = () => {
    const blob = new Blob([script], { type: "text/x-shellscript" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "setup_node.sh";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.26em] text-[#C8A96B]">
          Cloud Dynasty · Edge Node Onboarding
        </p>
        <h2 className="font-display text-4xl font-medium text-[#F4F3EF]">
          Connect Discarded Android Phones
        </h2>
        <p className="text-sm leading-relaxed text-[#929CAB]">
          Turn any Android device with a working motherboard into a headless compute node
          using Termux and <span className="font-mono text-[#D9E0E8]">stable-diffusion.cpp</span> or{" "}
          <span className="font-mono text-[#D9E0E8]">llama.cpp</span>.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-4 border-y border-[#315D91]/25 py-6">
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-[#C8A96B]">01</p>
          <h3 className="text-sm font-semibold text-[#D9E0E8]">Install Termux</h3>
          <p className="text-xs leading-relaxed text-[#929CAB]">
            Sideload Termux from F-Droid on each salvaged phone and grant local Wi-Fi access.
          </p>
        </div>
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-[#C8A96B]">02</p>
          <h3 className="text-sm font-semibold text-[#D9E0E8]">Run Bootstrap</h3>
          <p className="text-xs leading-relaxed text-[#929CAB]">
            Execute <span className="font-mono text-[#D9E0E8]">setup_node.sh</span> to install compilers,
            Termux API, and the node listener.
          </p>
        </div>
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-[#C8A96B]">03</p>
          <h3 className="text-sm font-semibold text-[#D9E0E8]">Start Agent</h3>
          <p className="text-xs leading-relaxed text-[#929CAB]">
            Launch <span className="font-mono text-[#D9E0E8]">bash ~/phantom_node/start_agent.sh</span>{" "}
            and note each phone’s LAN IP address.
          </p>
        </div>
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-[#C8A96B]">04</p>
          <h3 className="text-sm font-semibold text-[#D9E0E8]">Register Node</h3>
          <p className="text-xs leading-relaxed text-[#929CAB]">
            POST each device to <span className="font-mono text-[#D9E0E8]">/api/nodes</span> or use
            the Register Node form on Overview.
          </p>
        </div>
      </div>

      {/* Registration curl */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#D9E0E8]">Register a Real Device</h3>
          <button
            type="button"
            onClick={() => copyText(registerCurl, setCopiedCurl)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#315D91]/40 px-3 py-1.5 text-xs text-[#D9E0E8] hover:border-[#C8A96B]/60 whitespace-nowrap shrink-0"
          >
            {copiedCurl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedCurl ? "Copied" : "Copy command"}
          </button>
        </div>
        <pre className="overflow-x-auto rounded-md border border-[#315D91]/30 bg-[#080F1D] p-4 font-mono text-xs leading-relaxed text-[#D9E0E8]">
          {registerCurl}
        </pre>
      </section>

      {/* setup_node.sh */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#D9E0E8]">scripts/setup_node.sh</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(script, setCopiedScript)}
              disabled={!script}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#315D91]/40 px-3 py-1.5 text-xs text-[#D9E0E8] hover:border-[#C8A96B]/60 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {copiedScript ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedScript ? "Copied" : "Copy script"}
            </button>
            <button
              type="button"
              onClick={downloadScript}
              disabled={!script}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-3 py-1.5 text-xs font-medium text-[#C8A96B] hover:bg-[#C8A96B]/25 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>
        </div>
        <pre className="max-h-[420px] overflow-auto rounded-md border border-[#315D91]/30 bg-[#080F1D] p-4 font-mono text-xs leading-relaxed text-[#D9E0E8]">
          {loading ? "Loading scripts/setup_node.sh…" : script}
        </pre>
      </section>
    </div>
  );
}
