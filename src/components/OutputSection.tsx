"use client";

import { ChunkResult } from "@/lib/types";
import { Copy, Check, Download, FileText, Volume2 } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  results: ChunkResult[];
}

export default function OutputSection({ results }: Props) {
  const [copied, setCopied] = useState(false);
  const router = useRouter();

  const allDone = results.length > 0 && results.every((r) => r.status === "done");

  const fullScript = results
    .filter((r) => r.status === "done" && r.rewritten)
    .map((r) => r.rewritten)
    .join("\n\n");

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(fullScript);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard write failed (insecure context or permission denied);
      // don't fire the misleading "Copied" success state.
    }
  };

  const handleDownload = () => {
    const blob = new Blob([fullScript], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rewritten-script-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateAudio = () => {
    localStorage.setItem("manhuascript_pending_audio", fullScript);
    router.push("/audio");
  };

  if (!allDone) return null;

  const totalWords = fullScript.split(/\s+/).filter((w) => w.length > 0).length;

  return (
    <div className="rounded-sm panel border border-success/30 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-line">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-sm border border-success/40 text-success">
            <FileText className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-bone">
              Complete Rewritten Script
            </h3>
            <p className="kicker !text-[0.625rem] mt-0.5">
              {totalWords.toLocaleString()} words / {results.length} parts
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button
            onClick={handleCopyAll}
            className="flex items-center gap-1.5 px-3 py-2 rounded-sm border border-line-2 text-bone hover:border-red hover:text-red transition-colors text-sm font-medium"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-success" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Copy All
              </>
            )}
          </button>
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-2 rounded-sm border border-line-2 text-bone hover:border-red hover:text-red transition-colors text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
          <button
            onClick={handleGenerateAudio}
            className="btn btn-primary !px-3 !py-2 text-sm"
          >
            <Volume2 className="w-4 h-4" />
            Generate Audio
          </button>
        </div>
      </div>

      {/* Full Script Preview */}
      <div className="p-5">
        <div className="max-h-96 overflow-y-auto p-4 rounded-sm bg-ink border border-line text-sm leading-relaxed whitespace-pre-wrap text-bone-dim">
          {fullScript}
        </div>
      </div>
    </div>
  );
}
