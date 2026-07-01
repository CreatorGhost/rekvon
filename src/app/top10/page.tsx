"use client";

import { useState, useCallback, useId, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import BackHome from "@/components/BackHome";
import RunStopButton from "@/components/RunStopButton";
import AIProviderSelector from "@/components/AIProviderSelector";
import { AIConfig } from "@/lib/types";
import { STYLE_OPTIONS } from "@/lib/prompts";
import { DURATION_OPTIONS } from "@/lib/duration";
import { CATEGORY_GROUPS, Category } from "@/lib/top10-categories";
import { addTextUsage, estimateTokens } from "@/lib/usage";
import { logAI, logError } from "@/lib/logger";
import {
  ListOrdered,
  AlertCircle,
  Copy,
  Check,
  Download,
  Sparkles,
  Swords,
  Theater,
  Skull,
  Layers,
  Users,
  BookOpen,
  Pencil,
  Megaphone,
  ClipboardList,
  Volume2,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";

const STORAGE_KEY = "rekvon_top10_last_script";

const GROUP_ICONS: Record<string, React.ReactNode> = {
  swords: <Swords className="w-4 h-4" />,
  drama: <Theater className="w-4 h-4" />,
  skull: <Skull className="w-4 h-4" />,
  layers: <Layers className="w-4 h-4" />,
  users: <Users className="w-4 h-4" />,
  book: <BookOpen className="w-4 h-4" />,
};

export default function Top10Page() {
  const router = useRouter();
  const fieldId = useId();

  const [aiConfig, setAIConfig] = useState<AIConfig>({
    provider: "openai",
    apiKey: "",
    model: "gpt-4o",
  });

  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null
  );
  const [customTopic, setCustomTopic] = useState("");
  const [inputMode, setInputMode] = useState<"category" | "custom" | "mylist">(
    "custom"
  );
  const [style, setStyle] = useState("engaging-and-dramatic");
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [customCTA, setCustomCTA] = useState("");
  const [myList, setMyList] = useState("");
  const [myListTopic, setMyListTopic] = useState("");
  const [script, setScript] = useState("");
  const [status, setStatus] = useState<
    "idle" | "generating" | "done" | "error"
  >("idle");
  const [error, setError] = useState("");
  const [authError, setAuthError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [handoffError, setHandoffError] = useState("");
  const [restored, setRestored] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const abortRef = useRef<AbortController | null>(null);

  // Rehydrate the last generated script + config on mount.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        script?: string;
        style?: string;
        durationMinutes?: number;
        customCTA?: string;
        inputMode?: "category" | "custom" | "mylist";
        customTopic?: string;
        myList?: string;
        myListTopic?: string;
      };
      if (saved.script) {
        setScript(saved.script);
        setStatus("done");
        if (typeof saved.style === "string") setStyle(saved.style);
        if (typeof saved.durationMinutes === "number")
          setDurationMinutes(saved.durationMinutes);
        if (typeof saved.customCTA === "string") setCustomCTA(saved.customCTA);
        if (saved.inputMode) setInputMode(saved.inputMode);
        if (typeof saved.customTopic === "string")
          setCustomTopic(saved.customTopic);
        if (typeof saved.myList === "string") setMyList(saved.myList);
        if (typeof saved.myListTopic === "string")
          setMyListTopic(saved.myListTopic);
        setRestored(true);
      }
    } catch {
      // Corrupt/unavailable storage — start fresh, no note.
    }
  }, []);

  // Elapsed-seconds counter while generating.
  useEffect(() => {
    if (status !== "generating") return;
    setElapsed(0);
    const started = Date.now();
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [status]);

  const handleGenerate = useCallback(async () => {
    if (!aiConfig.apiKey.trim()) return;
    if (inputMode === "category" && !selectedCategory) return;
    if (inputMode === "custom" && !customTopic.trim()) return;
    if (inputMode === "mylist" && (!myList.trim() || !myListTopic.trim()))
      return;

    setStatus("generating");
    setError("");
    setAuthError(false);
    setHandoffError("");
    setRestored(false);
    setScript("");

    const controller = new AbortController();
    abortRef.current = controller;

    let categoryPrompt = "";
    let customTopicValue: string | undefined;

    if (inputMode === "category") {
      categoryPrompt = selectedCategory?.prompt || "";
    } else if (inputMode === "custom") {
      customTopicValue = customTopic;
    } else if (inputMode === "mylist") {
      customTopicValue = `${myListTopic}\n\nIMPORTANT: The creator has provided their own specific list. You MUST use EXACTLY these entries in this EXACT order. Do NOT replace or change any of them. Write the script around these entries:\n\n${myList}`;
    }

    try {
      const res = await fetch("/api/top10", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryPrompt,
          customTopic: customTopicValue,
          style,
          config: aiConfig,
          customCTA: customCTA.trim() || undefined,
          durationMinutes,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let rawError = "";
        try {
          const err = await res.json();
          rawError = err.error || "";
        } catch {
          // non-JSON error body
        }
        if (res.status === 401 || res.status === 403) {
          setAuthError(true);
          throw new Error("Check your API key in Settings");
        }
        if (res.status === 429 || /quota|rate limit/i.test(rawError)) {
          throw new Error("Rate limited — try again shortly");
        }
        throw new Error(rawError || "Failed to generate script");
      }

      const data = await res.json();
      setScript(data.script);
      setStatus("done");

      // Persist script + the inputs that produced it for rehydration.
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            script: data.script,
            style,
            durationMinutes,
            customCTA,
            inputMode,
            customTopic,
            myList,
            myListTopic,
          })
        );
      } catch {
        // Storage full/unavailable — non-fatal, script still shows in-session.
      }

      // Track usage
      const inputEst = estimateTokens(
        (customTopicValue || categoryPrompt) + style + (customCTA || "")
      );
      const outputEst = estimateTokens(data.script);
      addTextUsage(aiConfig.model, inputEst, outputEst);
      logAI("script", `Top 10 script generated (${outputEst} tokens)`, aiConfig.provider, aiConfig.model, inputEst, outputEst);
    } catch (err: unknown) {
      // Stop was pressed — abort quietly, return to idle, no error UI.
      if (
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError")
      ) {
        setStatus("idle");
        return;
      }
      const message = err instanceof Error ? err.message : "Unknown error";
      setError(message);
      setStatus("error");
      logError("script", "Top 10 script failed", message, aiConfig.provider, aiConfig.model);
    } finally {
      abortRef.current = null;
    }
  }, [
    aiConfig,
    selectedCategory,
    customTopic,
    inputMode,
    style,
    customCTA,
    durationMinutes,
    myList,
    myListTopic,
  ]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("idle");
  }, []);

  const handleCopy = async () => {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Try a legacy fallback before declaring failure.
      try {
        const ta = document.createElement("textarea");
        ta.value = script;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("execCommand copy failed");
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Clipboard unavailable — show a visible, honest failure state.
        setCopyFailed(true);
        setTimeout(() => setCopyFailed(false), 4000);
      }
    }
  };

  const handleDownload = () => {
    try {
      const blob = new Blob([script], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `top10-script-${Date.now()}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2000);
    } catch {
      setHandoffError("Download failed — try Copy instead.");
    }
  };

  const handleSendToAudio = () => {
    if (!script) return;
    setHandoffError("");
    try {
      localStorage.setItem("manhuascript_pending_audio", script);
      router.push("/audio");
    } catch {
      setHandoffError(
        "Couldn't hand off to Audio (storage unavailable). Copy the script and paste it in the Audio tool."
      );
    }
  };

  const canGenerate =
    aiConfig.apiKey.trim().length > 0 &&
    ((inputMode === "category" && selectedCategory !== null) ||
      (inputMode === "custom" && customTopic.trim().length > 0) ||
      (inputMode === "mylist" &&
        myList.trim().length > 0 &&
        myListTopic.trim().length > 0)) &&
    status !== "generating";

  return (
    <div className="min-h-screen flex flex-col bg-ink">
      <Header />

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-[1400px] w-full mx-auto px-5 sm:px-8 py-12">
        <BackHome className="mb-10" />

        {/* Title */}
        <div className="mb-12 hair-bottom pb-10">
          <p className="kicker kicker-red mb-5">Studio · Ranked Scripts</p>
          <h1 className="display text-[clamp(2.25rem,5vw,4rem)] text-bone flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-line text-red">
              <ListOrdered className="w-6 h-6" />
            </span>
            <span>
              Top 10 <span className="em-serif text-red">script</span> generator
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-bone-dim">
            Write a topic, pick a category, or hand over your own ranked list —
            and walk away with a complete, voiceover-ready YouTube script.
          </p>
        </div>

        <h2 className="kicker kicker-red mb-4">Configure your script</h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-px bg-line border border-line mb-8">
          {/* Left: AI Config only */}
          <div className="lg:col-span-1 bg-ink">
            <div className="p-6 sticky top-24">
              <AIProviderSelector config={aiConfig} onChange={setAIConfig} />
            </div>
          </div>

          {/* Right: Topic + Options */}
          <div className="lg:col-span-2 bg-ink p-6 space-y-px">
            {/* Topic Selection Card */}
            <div className="panel rounded-sm p-6">
              {/* Toggle Tabs */}
              <p className="kicker mb-4">Source</p>
              <div className="flex flex-wrap gap-2 mb-6">
                <button
                  onClick={() => setInputMode("custom")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-sm text-sm font-medium border transition-colors ${
                    inputMode === "custom"
                      ? "border-red bg-red/10 text-bone"
                      : "border-line text-bone-dim hover:text-bone hover:border-line-2"
                  }`}
                >
                  <Pencil className="w-4 h-4" />
                  Custom Topic
                </button>
                <button
                  onClick={() => setInputMode("category")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-sm text-sm font-medium border transition-colors ${
                    inputMode === "category"
                      ? "border-red bg-red/10 text-bone"
                      : "border-line text-bone-dim hover:text-bone hover:border-line-2"
                  }`}
                >
                  <ListOrdered className="w-4 h-4" />
                  Pick a Category
                </button>
                <button
                  onClick={() => setInputMode("mylist")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-sm text-sm font-medium border transition-colors ${
                    inputMode === "mylist"
                      ? "border-red bg-red/10 text-bone"
                      : "border-line text-bone-dim hover:text-bone hover:border-line-2"
                  }`}
                >
                  <ClipboardList className="w-4 h-4" />
                  My Own List
                </button>
              </div>

              {inputMode === "custom" ? (
                <div className="space-y-3">
                  <label htmlFor={`${fieldId}-custom-topic`} className="kicker block">
                    Write your own topic <span className="text-red">*</span>
                  </label>
                  <input
                    id={`${fieldId}-custom-topic`}
                    type="text"
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    placeholder='e.g., "Top 10 Anime Where MC Hides His Power" or "Top 15 Best Isekai of 2024"'
                    disabled={status === "generating"}
                    className="field"
                  />
                  <p className="text-xs leading-relaxed text-ash">
                    Any anime, manga, or manhwa list topic works — and it is not
                    locked to ten. Top 5, Top 15, Top 20: your call.
                  </p>
                </div>
              ) : inputMode === "mylist" ? (
                <div className="space-y-4">
                  <div>
                    <label htmlFor={`${fieldId}-mylist-topic`} className="kicker block mb-2">
                      Video title / topic <span className="text-red">*</span>
                    </label>
                    <input
                      id={`${fieldId}-mylist-topic`}
                      type="text"
                      value={myListTopic}
                      onChange={(e) => setMyListTopic(e.target.value)}
                      placeholder='e.g., "Top 10 Overpowered MC Anime" or "Top 5 Underrated Isekai"'
                      disabled={status === "generating"}
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor={`${fieldId}-mylist`} className="kicker block mb-2">
                      Your list, one per line <span className="text-red">*</span>
                    </label>
                    <textarea
                      id={`${fieldId}-mylist`}
                      value={myList}
                      onChange={(e) => setMyList(e.target.value)}
                      disabled={status === "generating"}
                      placeholder={`#10 - Mob Psycho 100\n#9 - The Irregular at Magic High School\n#8 - Overlord\n#7 - That Time I Got Reincarnated as a Slime\n#6 - Sword Art Online\n#5 - Classroom of the Elite\n#4 - One Punch Man\n#3 - Dragon Ball Super\n#2 - Naruto Shippuden\n#1 - Solo Leveling`}
                      rows={10}
                      className="field resize-y font-mono leading-relaxed"
                    />
                    <p className="text-xs leading-relaxed text-ash mt-2">
                      The studio keeps <strong className="text-bone-dim">exactly your picks</strong> in
                      your order and writes a full script around them.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2">
                  {CATEGORY_GROUPS.map((group) => (
                    <div key={group.name}>
                      <div className="flex items-center gap-2.5 mb-3 sticky top-0 bg-ink-2 py-1.5 z-10">
                        <span className="flex h-7 w-7 items-center justify-center border border-line text-red shrink-0">
                          {GROUP_ICONS[group.icon]}
                        </span>
                        <h3 className="kicker">
                          {group.name}
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {group.categories.map((cat) => (
                          <button
                            key={cat.id}
                            onClick={() => setSelectedCategory(cat)}
                            disabled={status === "generating"}
                            className={`text-left px-3.5 py-2.5 rounded-sm border transition-colors text-sm disabled:opacity-50 ${
                              selectedCategory?.id === cat.id
                                ? "border-red bg-red/10 text-bone"
                                : "border-line text-bone-dim hover:border-line-2 hover:text-bone"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              {selectedCategory?.id === cat.id && (
                                <Check className="w-3.5 h-3.5 text-red shrink-0" />
                              )}
                              <span className="leading-snug">{cat.label}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Duration + Narration Style + CTA — below the topic area */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-px">
              {/* Video Duration */}
              <div className="panel rounded-sm p-5">
                <label htmlFor={`${fieldId}-duration`} className="kicker block mb-2.5">
                  Video duration
                </label>
                <select
                  id={`${fieldId}-duration`}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  disabled={status === "generating"}
                  className="field"
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.words})
                    </option>
                  ))}
                </select>
              </div>

              {/* Narration Style */}
              <div className="panel rounded-sm p-5">
                <label htmlFor={`${fieldId}-style`} className="kicker block mb-2.5">
                  Narration style
                </label>
                <select
                  id={`${fieldId}-style`}
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  disabled={status === "generating"}
                  className="field"
                >
                  {STYLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom CTA */}
              <div className="panel rounded-sm p-5">
                <div className="flex items-center gap-2 mb-2.5">
                  <Megaphone className="w-3.5 h-3.5 text-red" aria-hidden="true" />
                  <label htmlFor={`${fieldId}-cta`} className="kicker">
                    Shoutout / CTA
                  </label>
                  <span className="kicker !tracking-[0.18em] text-ash">Optional</span>
                </div>
                <textarea
                  id={`${fieldId}-cta`}
                  value={customCTA}
                  onChange={(e) => setCustomCTA(e.target.value)}
                  disabled={status === "generating"}
                  placeholder={`e.g., Join my Discord`}
                  rows={2}
                  className="field resize-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Generate / Stop Button */}
        <div className="flex flex-col items-center gap-3 mb-10">
          <RunStopButton
            running={status === "generating"}
            onRun={handleGenerate}
            onStop={handleStop}
            disabled={!canGenerate}
            idleLabel={script ? "Regenerate script" : "Generate script"}
            runningLabel="Stop"
            idleIcon={
              script ? (
                <RotateCcw className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              )
            }
            className="px-8 py-3.5"
          />
          {status === "generating" && (
            <p
              className="text-xs text-ash tnum"
              role="status"
              aria-live="polite"
            >
              Writing your script… {elapsed}s elapsed — you can Stop anytime.
            </p>
          )}
        </div>

        {/* Error */}
        {status === "error" && error && (
          <div className="mb-6 p-4 rounded-sm bg-danger/10 border border-danger/30 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-danger">Generation failed</p>
                <p className="text-sm text-danger/80 mt-1">{error}</p>
                {authError && (
                  <Link
                    href="/settings"
                    className="link-underline mt-2 inline-block text-sm text-red"
                  >
                    Open Settings
                  </Link>
                )}
              </div>
            </div>
            <button
              onClick={handleGenerate}
              disabled={!canGenerate}
              className="btn btn-ghost px-3 py-2 self-start disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-4 h-4" />
              Try again
            </button>
          </div>
        )}

        {/* Loading skeleton while generating */}
        {status === "generating" && !script && (
          <div className="mb-6 panel rounded-sm p-6" aria-hidden="true">
            <div className="space-y-3">
              <div className="h-3 w-1/3 rounded-sm bg-line animate-pulse" />
              <div className="h-3 w-full rounded-sm bg-line animate-pulse" />
              <div className="h-3 w-11/12 rounded-sm bg-line animate-pulse" />
              <div className="h-3 w-4/5 rounded-sm bg-line animate-pulse" />
              <div className="h-3 w-full rounded-sm bg-line animate-pulse" />
              <div className="h-3 w-2/3 rounded-sm bg-line animate-pulse" />
            </div>
          </div>
        )}

        {/* Generated Script Output */}
        {script && (
          <div className="panel rounded-sm overflow-hidden">
            <div className="flex flex-col gap-4 px-6 py-5 border-b border-line sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center border border-line text-red shrink-0">
                  <ListOrdered className="w-4 h-4" />
                </span>
                <div>
                  <p className="kicker kicker-red">Script ready</p>
                  <p className="text-sm text-bone-dim mt-1">
                    <span className="tnum text-bone">{script
                      .split(/\s+/)
                      .filter((w) => w.length > 0)
                      .length.toLocaleString()}</span>{" "}
                    words
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleGenerate}
                  disabled={!canGenerate}
                  className="btn btn-ghost px-3 py-2 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-4 h-4" />
                  Regenerate
                </button>
                <button
                  onClick={handleCopy}
                  className="btn btn-ghost px-3 py-2"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-success" />
                      Copied
                    </>
                  ) : copyFailed ? (
                    <>
                      <AlertCircle className="w-4 h-4 text-danger" />
                      Copy failed
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  onClick={handleDownload}
                  className="btn btn-ghost px-3 py-2"
                >
                  {downloaded ? (
                    <>
                      <Check className="w-4 h-4 text-success" />
                      Downloaded
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Download
                    </>
                  )}
                </button>
                <button
                  onClick={handleSendToAudio}
                  className="btn btn-primary px-3 py-2"
                >
                  <Volume2 className="w-4 h-4" />
                  Generate Audio
                </button>
              </div>
            </div>
            {restored && (
              <p className="px-6 pt-4 text-xs text-ash" role="status">
                Restored your last script — generate again to replace it.
              </p>
            )}
            {copyFailed && (
              <p className="px-6 pt-4 text-xs text-danger">
                Couldn&apos;t copy automatically — select the text below and copy
                manually.
              </p>
            )}
            {handoffError && (
              <p className="px-6 pt-4 text-xs text-danger" role="alert">
                {handoffError}
              </p>
            )}
            <div className="p-6">
              <div className="max-h-[600px] overflow-y-auto p-5 rounded-sm bg-ink border border-line text-sm leading-relaxed text-bone whitespace-pre-wrap">
                {script}
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {status === "idle" && !script && (
          <div className="text-center py-20">
            <div className="w-16 h-16 rounded-sm bg-ink-2 border border-line flex items-center justify-center mx-auto mb-6">
              <ListOrdered className="w-7 h-7 text-bone-dim" />
            </div>
            <h3 className="display text-2xl text-bone mb-3">
              Pick a source, then generate
            </h3>
            <p className="text-sm leading-relaxed text-bone-dim max-w-md mx-auto">
              Write a custom topic, choose from 30+ curated categories, or hand
              over your own ranked list. The studio returns a complete,
              voiceover-ready script.
            </p>
          </div>
        )}
      </main>

      <footer className="hair-top py-8 text-center">
        <p className="kicker">
          REKVON Studio — your scripts stay private
        </p>
      </footer>
    </div>
  );
}
