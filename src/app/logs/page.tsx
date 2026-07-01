"use client";

import { useState, useEffect } from "react";
import Header from "@/components/Header";
import BackHome from "@/components/BackHome";
import { getLogs, clearLogs, LogEntry, LogType } from "@/lib/logger";
import { formatCost, loadCurrency } from "@/lib/usage";
import {
  Cpu, AlertCircle, Coins, Info, Trash2,
  Filter, RefreshCw, Download, Copy, Check, AlertTriangle,
} from "lucide-react";

const TYPE_CONFIG: Record<LogType, { label: string; icon: React.ReactNode; color: string; border: string }> = {
  ai: { label: "AI Call", icon: <Cpu className="w-3.5 h-3.5" />, color: "text-red", border: "border-red/40" },
  error: { label: "Error", icon: <AlertCircle className="w-3.5 h-3.5" />, color: "text-danger", border: "border-danger/40" },
  cost: { label: "Cost", icon: <Coins className="w-3.5 h-3.5" />, color: "text-warning", border: "border-warning/40" },
  info: { label: "Info", icon: <Info className="w-3.5 h-3.5" />, color: "text-ash", border: "border-line" },
};

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export default function LogsPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState<LogType | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [mounted, setMounted] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const currency = typeof window !== "undefined" ? loadCurrency() : "USD";

  useEffect(() => {
    setMounted(true);
    setLogs(getLogs());
    // Auto-refresh so timestamps and live activity stay current without a manual
    // reload — matches the Header/cooldown live-polling pattern.
    const interval = setInterval(() => setLogs(getLogs()), 2500);
    return () => clearInterval(interval);
  }, []);

  const refresh = () => setLogs(getLogs());

  const handleClear = () => {
    // Two-step confirm so a single click can't wipe the whole ledger.
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 4000);
      return;
    }
    clearLogs();
    setLogs([]);
    setConfirmClear(false);
  };

  const filtered = logs.filter(l => {
    if (filter !== "all" && l.type !== filter) return false;
    if (categoryFilter !== "all" && l.category !== categoryFilter) return false;
    return true;
  });

  const download = (content: string, mime: string, ext: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekvon-logs-${new Date().toISOString().slice(0, 10)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportJSON = () => {
    download(JSON.stringify(filtered, null, 2), "application/json", "json");
  };

  const exportCSV = () => {
    const cols = [
      "timestamp", "type", "category", "message",
      "provider", "model", "inputTokens", "outputTokens", "costUSD", "error",
    ];
    const esc = (v: unknown) => {
      const s = v === undefined || v === null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = filtered.map(l => [
      new Date(l.timestamp).toISOString(),
      l.type, l.category, l.message,
      l.details?.provider, l.details?.model,
      l.details?.inputTokens, l.details?.outputTokens,
      l.details?.costUSD, l.details?.error,
    ].map(esc).join(","));
    download([cols.join(","), ...rows].join("\n"), "text/csv", "csv");
  };

  const copyRow = async (log: LogEntry) => {
    const text = [
      `[${new Date(log.timestamp).toISOString()}] ${log.type.toUpperCase()} / ${log.category}`,
      log.message,
      log.details?.error ? `Error: ${log.details.error}` : "",
      log.details?.provider ? `${log.details.provider} / ${log.details.model ?? ""}` : "",
    ].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(log.id);
      setTimeout(() => setCopiedId(c => (c === log.id ? null : c)), 1500);
    } catch {
      // Clipboard unavailable (e.g. insecure context) — silently no-op.
    }
  };

  const categories = [...new Set(logs.map(l => l.category).filter(Boolean))];
  const totalCost = logs.filter(l => l.details?.costUSD).reduce((sum, l) => sum + (l.details?.costUSD || 0), 0);
  const errorCount = logs.filter(l => l.type === "error").length;
  const aiCallCount = logs.filter(l => l.type === "ai").length;

  if (!mounted) return null;

  return (
    <div className="min-h-screen flex flex-col bg-ink">
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 w-full mx-auto max-w-[1400px] px-5 sm:px-8 py-12 sm:py-16">
        <BackHome className="mb-10" />

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between hair-bottom pb-8">
          <div>
            <p className="kicker kicker-red mb-4">Activity ledger</p>
            <h1 className="display text-[clamp(2.2rem,5vw,3.75rem)] text-bone">
              Every <span className="em-serif text-red">call</span>, logged.
            </h1>
            <p className="mt-4 max-w-md text-pretty text-bone-dim">
              A running record of AI generations, errors, and spend across the studio. Kept locally for the last five hours.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={refresh} aria-label="Refresh logs" className="btn btn-ghost !px-3 !py-3 text-bone-dim hover:text-bone">
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              onClick={exportJSON}
              disabled={filtered.length === 0}
              aria-label="Export logs as JSON"
              title="Export as JSON"
              className="btn btn-ghost !px-3 !py-3 text-bone-dim hover:text-bone disabled:opacity-40 disabled:pointer-events-none"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span className="kicker !tracking-[0.16em] ml-1.5 hidden sm:inline">JSON</span>
            </button>
            <button
              onClick={exportCSV}
              disabled={filtered.length === 0}
              aria-label="Export logs as CSV"
              title="Export as CSV"
              className="btn btn-ghost !px-3 !py-3 text-bone-dim hover:text-bone disabled:opacity-40 disabled:pointer-events-none"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span className="kicker !tracking-[0.16em] ml-1.5 hidden sm:inline">CSV</span>
            </button>
            <button
              onClick={handleClear}
              aria-label={confirmClear ? "Confirm clear all logs" : "Clear all logs"}
              className={`btn btn-ghost !px-3 !py-3 transition-colors ${
                confirmClear
                  ? "text-danger !border-danger/60"
                  : "text-bone-dim hover:text-danger hover:!border-danger/60"
              }`}
            >
              {confirmClear ? <AlertTriangle className="w-4 h-4" aria-hidden="true" /> : <Trash2 className="w-4 h-4" aria-hidden="true" />}
              <span className="kicker !tracking-[0.16em] ml-1.5 hidden sm:inline">{confirmClear ? "Confirm?" : "Clear"}</span>
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-3 mt-10">
          <div className="bg-ink p-6">
            <p className="display tnum text-[clamp(1.75rem,4vw,2.75rem)] text-red">{aiCallCount}</p>
            <p className="kicker mt-2">AI calls</p>
          </div>
          <div className="bg-ink p-6">
            <p className="display tnum text-[clamp(1.75rem,4vw,2.75rem)] text-bone">{errorCount}</p>
            <p className="kicker mt-2">Errors</p>
          </div>
          <div className="bg-ink p-6">
            <p className="display tnum text-[clamp(1.75rem,4vw,2.75rem)] text-bone">{formatCost(totalCost, currency)}</p>
            <p className="kicker mt-2">Total cost</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 mt-12 mb-5 flex-wrap">
          <Filter className="w-3.5 h-3.5 text-ash shrink-0" aria-hidden="true" />
          {(["all", "ai", "error", "cost", "info"] as const).map(t => (
            <button key={t} onClick={() => setFilter(t)} aria-pressed={filter === t}
              className={`kicker !tracking-[0.16em] inline-flex items-center min-h-[24px] rounded-sm border px-2.5 py-2 transition-colors ${filter === t ? "border-red text-red" : "border-line text-ash hover:text-bone-dim hover:border-line-2"}`}>
              {t === "all" ? "All" : TYPE_CONFIG[t].label}{t !== "all" && ` (${logs.filter(l => l.type === t).length})`}
            </button>
          ))}
          <span className="w-px h-4 bg-line mx-1" aria-hidden="true" />
          <button onClick={() => setCategoryFilter("all")} aria-pressed={categoryFilter === "all"}
            className={`kicker !tracking-[0.16em] inline-flex items-center min-h-[24px] rounded-sm border px-2.5 py-2 transition-colors ${categoryFilter === "all" ? "border-red text-red" : "border-line text-ash hover:text-bone-dim hover:border-line-2"}`}>
            All categories
          </button>
          {categories.map(c => (
            <button key={c} onClick={() => setCategoryFilter(c)} aria-pressed={categoryFilter === c}
              className={`kicker !tracking-[0.16em] inline-flex items-center min-h-[24px] rounded-sm border px-2.5 py-2 transition-colors ${categoryFilter === c ? "border-red text-red" : "border-line text-ash hover:text-bone-dim hover:border-line-2"}`}>
              {c}
            </button>
          ))}
        </div>

        {/* Log entries */}
        <div className="border border-line divide-y divide-line">
          {filtered.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-20 text-center">
              <span className="flex h-10 w-10 items-center justify-center border border-line text-ash">
                <Info className="w-4 h-4" aria-hidden="true" />
              </span>
              <p className="text-sm text-bone-dim">Nothing logged yet</p>
              <p className="text-xs text-ash">Run a generation and its activity lands here.</p>
            </div>
          )}
          {filtered.map(log => {
            const typeConf = TYPE_CONFIG[log.type];
            const isError = log.type === "error";
            return (
              <div key={log.id} className="group flex items-start gap-4 px-4 py-3.5 transition-colors hover:bg-surface-1/40">
                {/* Type icon — hairline frame, single-hue accent per type */}
                <span className={`flex h-7 w-7 items-center justify-center rounded-sm border ${typeConf.border} ${typeConf.color} shrink-0 mt-0.5`}>
                  {typeConf.icon}
                </span>
                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="kicker !tracking-[0.18em] text-ash">{log.category}</span>
                    <span className={`text-sm ${isError ? "text-danger" : "text-bone"}`}>{log.message}</span>
                  </div>
                  {/* Details */}
                  {log.details && (
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {/* Provider + Model */}
                      {log.details.provider && (
                        <span className="text-[10px] font-medium tracking-wide text-bone-dim px-2 py-0.5 rounded-sm border border-line">
                          {log.details.provider} / {log.details.model}
                        </span>
                      )}
                      {/* Tokens */}
                      {log.details.inputTokens !== undefined && log.details.inputTokens > 0 && (
                        <span className="text-[10px] tnum text-ash px-2 py-0.5 rounded-sm border border-line">
                          {log.details.inputTokens.toLocaleString()} {log.details.outputTokens ? `→ ${log.details.outputTokens.toLocaleString()}` : ""} tokens
                        </span>
                      )}
                      {/* Cost */}
                      {log.details.costUSD !== undefined && log.details.costUSD > 0 && (
                        <span className="text-[10px] font-semibold tnum text-warning px-2 py-0.5 rounded-sm border border-warning/30">
                          {formatCost(log.details.costUSD, currency)}
                        </span>
                      )}
                      {/* Error */}
                      {log.details.error && (
                        <span className="text-[10px] text-danger px-2 py-0.5 rounded-sm border border-danger/30">{log.details.error}</span>
                      )}
                      {log.details.panelNumber && (
                        <span className="text-[10px] text-ash">Panel #{log.details.panelNumber}</span>
                      )}
                    </div>
                  )}
                </div>
                {/* Time + per-row copy */}
                <div className="flex items-center gap-2 shrink-0 mt-0.5">
                  <span className="text-[10px] tnum text-ash">{timeAgo(log.timestamp)}</span>
                  <button
                    type="button"
                    onClick={() => copyRow(log)}
                    aria-label="Copy this log entry"
                    title="Copy entry"
                    className="flex h-6 w-6 items-center justify-center rounded-sm text-ash opacity-0 transition-opacity hover:text-bone focus:opacity-100 group-hover:opacity-100"
                  >
                    {copiedId === log.id ? (
                      <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
