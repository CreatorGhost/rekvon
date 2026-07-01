"use client";

import { ChunkResult } from "@/lib/types";
import {
  CheckCircle2,
  Loader2,
  AlertCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
} from "lucide-react";
import { useState } from "react";

interface Props {
  results: ChunkResult[];
}

function ChunkCard({ result }: { result: ChunkResult }) {
  const [expanded, setExpanded] = useState(result.status === "done");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (result.rewritten) {
      await navigator.clipboard.writeText(result.rewritten);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const statusIcon = {
    pending: <Clock className="w-4 h-4 text-ash" />,
    processing: (
      <Loader2 className="w-4 h-4 text-red animate-spin" />
    ),
    done: <CheckCircle2 className="w-4 h-4 text-success" />,
    error: <AlertCircle className="w-4 h-4 text-danger" />,
  }[result.status];

  const statusBorder = {
    pending: "border-line",
    processing: "border-red/50 processing-glow",
    done: "border-success/30",
    error: "border-danger/30",
  }[result.status];

  return (
    <div
      className={`rounded-sm border ${statusBorder} panel overflow-hidden transition-colors duration-300`}
    >
      {/* Header */}
      <div className="w-full flex items-center justify-between gap-3 hover:bg-[rgba(236,228,214,0.04)] transition-colors">
        <button
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="flex flex-1 min-w-0 items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            {statusIcon}
            <span className="text-sm font-medium text-bone truncate">{result.label}</span>
            {result.status === "processing" && (
              <span className="text-xs text-red shrink-0">Rewriting…</span>
            )}
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-bone-dim shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-bone-dim shrink-0" aria-hidden="true" />
          )}
        </button>
        {result.status === "done" && (
          <button
            onClick={handleCopy}
            className="mr-4 shrink-0 p-1 hover:bg-[rgba(236,228,214,0.08)] rounded-sm transition-colors"
            title="Copy rewritten text"
            aria-label="Copy rewritten text"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-success" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-bone-dim" />
            )}
          </button>
        )}
      </div>

      {/* Content */}
      {expanded && (
        <div className="px-4 pb-4 space-y-3 hair-top pt-3">
          {result.error && (
            <div className="p-3 rounded-sm bg-danger/10 border border-danger/30 text-sm text-danger">
              {result.error}
            </div>
          )}

          {result.status === "done" && result.rewritten && (
            <div>
              <p className="kicker !text-[0.625rem] mb-2">
                Rewritten Script
              </p>
              <div className="p-3 rounded-sm bg-ink border border-line text-sm leading-relaxed whitespace-pre-wrap text-bone-dim">
                {result.rewritten}
              </div>
            </div>
          )}

          <details className="group">
            <summary className="text-xs text-bone-dim cursor-pointer hover:text-bone transition-colors">
              View original transcript for this part
            </summary>
            <div className="mt-2 p-3 rounded-sm bg-ink/60 border border-line text-xs text-ash leading-relaxed whitespace-pre-wrap">
              {result.original}
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

export default function ProgressTracker({ results }: Props) {
  const doneCount = results.filter((r) => r.status === "done").length;
  const progress =
    results.length > 0 ? (doneCount / results.length) * 100 : 0;

  return (
    <div className="space-y-4">
      {/* Progress Bar */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <span className="kicker text-bone">Progress</span>
          <span className="text-xs text-bone-dim tnum">
            {doneCount} / {results.length} parts complete
          </span>
        </div>
        <div className="h-1.5 bg-[rgba(236,228,214,0.08)] rounded-sm overflow-hidden">
          <div
            className="h-full bg-red rounded-sm transition-[width] duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Chunk Cards */}
      <div className="space-y-2">
        {results.map((result) => (
          <ChunkCard key={result.index} result={result} />
        ))}
      </div>
    </div>
  );
}
