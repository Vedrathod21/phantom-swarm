import { useState } from "react";
import { RotateCcw, XCircle } from "lucide-react";
import { ChunkStatus, Job, JobMode, JobStatus } from "../types.ts";

interface TileCompositeViewProps {
  job: Job;
  onCancel?: (jobId: string) => void;
  onRetry?: (jobId: string) => void;
}

const CHUNK_STATUS_LABEL: Record<ChunkStatus, string> = {
  [ChunkStatus.PENDING]: "Queued",
  [ChunkStatus.RUNNING]: "Computing",
  [ChunkStatus.REASSIGNED]: "Failover",
  [ChunkStatus.COMPLETED]: "Done",
  [ChunkStatus.FAILED]: "Failed",
};

export function TileCompositeView({ job, onCancel, onRetry }: TileCompositeViewProps) {
  const [showGridMeta, setShowGridMeta] = useState(true);
  const isTileMode = job.mode === JobMode.IMAGE_TILES;
  const sortedChunks = [...job.chunks].sort((a, b) => a.index - b.index);
  const isActive = job.status === JobStatus.RUNNING || job.status === JobStatus.PENDING;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#929CAB]">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          <span className="text-[#C8A96B]">Job {job.job_id.slice(0, 8)}</span>
          <span aria-hidden="true">·</span>
          <span>P{job.request.priority}</span>
          <span aria-hidden="true">·</span>
          <span>{isTileMode ? "4-tile split" : "Single node"}</span>
          <span aria-hidden="true">·</span>
          <span>{job.status}</span>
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
          {isTileMode && (
            <button
              type="button"
              onClick={() => setShowGridMeta((v) => !v)}
              className="text-xs text-[#929CAB] underline-offset-4 hover:text-[#D9E0E8] hover:underline whitespace-nowrap shrink-0"
            >
              {showGridMeta ? "Hide overlay" : "Show overlay"}
            </button>
          )}
        </div>
      </div>

      {isTileMode ? (
        <div
          className={`relative grid aspect-square w-full grid-cols-2 grid-rows-2 overflow-hidden rounded-md border border-[#315D91]/35 bg-[#030509] ${
            showGridMeta ? "gap-px bg-[#315D91]/30" : "gap-0"
          }`}
        >
          {sortedChunks.map((chunk) => (
            <div key={chunk.chunk_id} className="relative h-full w-full bg-[#080F1D]">
              {chunk.image_base64 ? (
                <img
                  src={`data:${chunk.image_mime};base64,${chunk.image_base64}`}
                  alt={`${chunk.label} rendered by ${chunk.node_name ?? "swarm"}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center">
                  <span className="text-xs text-[#D9E0E8]">{chunk.label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#929CAB]">
                    {CHUNK_STATUS_LABEL[chunk.status]} · {Math.round(chunk.progress * 100)}%
                  </span>
                </div>
              )}

              {showGridMeta && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2.5 pb-2 pt-6 font-mono text-[10px] leading-tight text-[#D9E0E8]">
                  <div className="truncate">{chunk.node_name ?? "Waiting"}</div>
                  <div className="text-[#929CAB] tabular-nums">
                    {chunk.label.split("·")[0].trim()}
                    {chunk.reassigned_from.length > 0
                      ? ` · Recovered (${chunk.attempts})`
                      : chunk.duration_sec > 0
                      ? ` · ${chunk.duration_sec.toFixed(1)}s`
                      : ` · ${CHUNK_STATUS_LABEL[chunk.status]}`}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="aspect-[16/10] w-full overflow-hidden rounded-md border border-[#315D91]/35 bg-[#080F1D]">
          {sortedChunks[0]?.image_base64 ? (
            <img
              src={`data:${sortedChunks[0].image_mime};base64,${sortedChunks[0].image_base64}`}
              alt={job.request.prompt}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center font-mono text-xs text-[#929CAB]">
              <span className="text-[#D9E0E8]">{job.status}</span>
              <span className="tabular-nums">{Math.round(job.progress * 100)}%</span>
            </div>
          )}
        </div>
      )}

      <p className="text-sm leading-relaxed text-[#D9E0E8]">{job.request.prompt}</p>

      {job.logs.length > 0 && (
        <div className="border-t border-[#315D91]/20 pt-3 font-mono text-[11px] leading-relaxed text-[#929CAB]">
          {job.logs.slice(-3).map((line, i) => (
            <p key={i} className="truncate">
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
