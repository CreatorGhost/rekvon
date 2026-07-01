"use client";

import { Loader2, Square } from "lucide-react";
import type { ReactNode } from "react";

/**
 * One Run/Stop control for every long-running generation in the studio.
 * While `running`, it turns into a red Stop button wired to `onStop` (which
 * should abort the in-flight request via AbortController). Idle, it shows the
 * run label and fires `onRun`. Keeps the pattern identical across tools.
 */
export default function RunStopButton({
  running,
  onRun,
  onStop,
  disabled,
  idleLabel = "Generate",
  runningLabel = "Stop",
  idleIcon,
  className = "",
}: {
  running: boolean;
  onRun: () => void;
  onStop: () => void;
  disabled?: boolean;
  idleLabel?: ReactNode;
  runningLabel?: string;
  idleIcon?: ReactNode;
  className?: string;
}) {
  if (running) {
    return (
      <button
        type="button"
        onClick={onStop}
        className={`btn btn-primary justify-center ${className}`}
        aria-label={runningLabel}
      >
        <Square className="h-4 w-4 fill-current" aria-hidden />
        {runningLabel}
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onRun}
      disabled={disabled}
      className={`btn btn-primary justify-center ${className}`}
    >
      {idleIcon}
      {idleLabel}
    </button>
  );
}
