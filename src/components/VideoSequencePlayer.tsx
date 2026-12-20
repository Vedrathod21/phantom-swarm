import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, XCircle } from "lucide-react";
import { ChunkStatus, Job, JobStatus } from "../types.ts";

interface VideoSequencePlayerProps {
  job: Job;
  onCancel?: (jobId: string) => void;
  onRetry?: (jobId: string) => void;
}

export function VideoSequencePlayer({ job, onCancel, onRetry }: VideoSequencePlayerProps) {
  const frames = [...job.chunks].sort((a, b) => a.index - b.index);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [fps, setFps] = useState(4);

  const readyCount = frames.filter((f) => Boolean(f.image_base64)).length;
  const isActive = job.status === JobStatus.RUNNING || job.status === JobStatus.PENDING;

  useEffect(() => {
    if (!playing || readyCount < 2) return;
    const timer = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % frames.length);
    }, Math.round(1000 / fps));
    return () => clearInterval(timer);
  }, [playing, fps, readyCount, frames.length]);

  const activeFrame = frames[frameIdx] ?? frames[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#929CAB]">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          <span className="text-[#C8A96B]">Sequence {job.job_id.slice(0, 8)}</span>
          <span aria-hidden="true">·</span>
          <span>P{job.request.priority}</span>
          <span aria-hidden="true">·</span>
          <span>
            {readyCount}/{frames.length} keyframes
          </span>
          <span aria-hidden="true">·</span>
          <span>Overlap {Math.round(job.request.overlap_ratio * 100)}%</span>
          {job.failovers > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#C8A96B]">{job.failovers} failover</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          {isActive && onCancel && (
            <button
              type="button"
              onClick={() => onCancel(job.job_id)}
              className="inline-flex items-center gap-1 text-xs text-red-300 hover:underline whitespace-nowrap shrink-0"
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
          {!isActive && onRetry && (
            <button
              type="button"
              onClick={() => onRetry(job.job_id)}
              className="inline-flex items-center gap-1 text-xs text-[#D9E0E8] hover:underline whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          )}
          <span className="font-mono tabular-nums text-[#D9E0E8]">{job.status}</span>
        </div>
      </div>

      <div className="aspect-video w-full overflow-hidden rounded-md border border-[#315D91]/35 bg-[#030509]">
        {activeFrame?.image_base64 ? (
          <img
            src={`data:${activeFrame.image_mime};base64,${activeFrame.image_base64}`}
            alt={`${activeFrame.label} of ${job.request.prompt}`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center font-mono text-xs text-[#929CAB]">
            <span className="text-[#D9E0E8]">
              {activeFrame?.label ?? "Preparing keyframes"}
            </span>
            <span className="tabular-nums">
              {activeFrame ? `${Math.round(activeFrame.progress * 100)}%` : "0%"}
              {activeFrame?.node_name ? ` · ${activeFrame.node_name}` : ""}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => setPlaying((v) => !v)}
          disabled={readyCount < 2}
          className="inline-flex items-center gap-2 rounded-md border border-[#315D91]/50 bg-[#030509] px-3.5 py-2 text-xs font-medium text-[#D9E0E8] transition-colors hover:border-[#C8A96B]/60 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing ? "Pause" : "Play"}
        </button>

        <input
          type="range"
          min={0}
          max={Math.max(0, frames.length - 1)}
          value={Math.min(frameIdx, Math.max(0, frames.length - 1))}
          onChange={(e) => {
            setPlaying(false);
            setFrameIdx(Number(e.target.value));
          }}
          aria-label="Scrub keyframe timeline"
          className="min-w-[140px] flex-1 accent-[#C8A96B]"
        />

        <div className="flex items-center gap-1 rounded-md border border-[#315D91]/25 bg-[#030509] p-1">
          {[2, 4, 8].map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => setFps(rate)}
              className={`rounded px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                fps === rate
                  ? "bg-[#C8A96B]/20 text-[#C8A96B]"
                  : "text-[#929CAB] hover:text-[#D9E0E8]"
              }`}
            >
              {rate} fps
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-[#315D91]/20 pt-3 sm:grid-cols-4">
        {frames.map((frame, i) => {
          const isSelected = i === frameIdx;
          const isRecovered = frame.reassigned_from.length > 0;
          return (
            <button
              key={frame.chunk_id}
              type="button"
              onClick={() => {
                setPlaying(false);
                setFrameIdx(i);
              }}
              className={`rounded-md border p-2.5 text-left transition-colors ${
                isSelected
                  ? "border-[#C8A96B]/70 bg-[#C8A96B]/10"
                  : "border-[#315D91]/25 bg-[#030509] hover:border-[#315D91]/55"
              }`}
            >
              <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                <span className="text-[#D9E0E8]">{frame.label}</span>
                <span className="text-[#929CAB]">
                  {frame.frame_meta?.latent_window ?? "—"}
                </span>
              </div>
              <div className="mt-1 truncate text-[11px] text-[#929CAB]">
                {frame.node_name ?? "Queued"}
              </div>
              <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#929CAB]">
                {frame.status === ChunkStatus.COMPLETED
                  ? `${frame.duration_sec.toFixed(1)}s${isRecovered ? " · recovered" : ""}`
                  : frame.status === ChunkStatus.REASSIGNED
                  ? "Migrating"
                  : `${Math.round(frame.progress * 100)}%`}
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-sm leading-relaxed text-[#D9E0E8]">{job.request.prompt}</p>
    </div>
  );
}
