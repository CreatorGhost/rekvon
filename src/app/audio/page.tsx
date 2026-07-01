"use client";

import { useState, useEffect, useRef } from "react";
import Header from "@/components/Header";
import BackHome from "@/components/BackHome";
import RunStopButton from "@/components/RunStopButton";
import {
  AudioProvider,
  OPENAI_VOICES,
  GEMINI_VOICES,
  splitTextIntoChunks,
  enhanceScript,
} from "@/lib/audio-utils";
import { getApiKey } from "@/lib/api-keys";
import { addTTSUsage, loadDefaultVoice, saveDefaultVoice } from "@/lib/usage";
import { logAI, logError } from "@/lib/logger";
import { addCooldown } from "@/lib/cooldowns";
import {
  Volume2,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Download,
  Trash2,
  Clipboard,
  Mic,
  Save,
  X,
  BookmarkCheck,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";

// ── Provider persistence ──
const AUDIO_PROVIDER_KEY = "manhuascript_audio_provider";

function loadSavedProvider(): AudioProvider {
  if (typeof window === "undefined") return "openai";
  return (localStorage.getItem(AUDIO_PROVIDER_KEY) as AudioProvider) || "openai";
}
function saveProvider(p: AudioProvider) {
  if (typeof window !== "undefined") localStorage.setItem(AUDIO_PROVIDER_KEY, p);
}

// ── Voice Presets (save provider + voice config, NOT audio) ──
const VOICE_PRESETS_KEY = "manhuascript_voice_presets";

interface VoicePreset {
  label: string;
  provider: AudioProvider;
  voice: string;
}

type VoicePresets = [VoicePreset | null, VoicePreset | null, VoicePreset | null];

function loadVoicePresets(): VoicePresets {
  if (typeof window === "undefined") return [null, null, null];
  try {
    const raw = localStorage.getItem(VOICE_PRESETS_KEY);
    if (!raw) return [null, null, null];
    const parsed = JSON.parse(raw);
    return [parsed[0] || null, parsed[1] || null, parsed[2] || null];
  } catch {
    return [null, null, null];
  }
}

function persistVoicePresets(presets: VoicePresets) {
  if (typeof window === "undefined") return;
  localStorage.setItem(VOICE_PRESETS_KEY, JSON.stringify(presets));
}

// ══════════════════════════════════════
export default function AudioPage() {
  const [script, setScript] = useState("");
  const [audioProvider, setAudioProvider] = useState<AudioProvider>("openai");
  const [selectedVoice, setSelectedVoice] = useState("cedar");
  const [status, setStatus] = useState<"idle" | "generating" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [errorHint, setErrorHint] = useState<"key" | "rate" | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  // Partial-render flag: how many sections failed and the total, so we keep
  // the rendered audio and offer a retry of the failed sections.
  const [partial, setPartial] = useState<{ failed: number; total: number } | null>(null);

  // Voice preview (short one-sentence audition for the selected voice)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);

  // AbortController for the in-flight TTS run (Stop wires to this).
  const abortRef = useRef<AbortController | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);

  // Voice presets
  const [voicePresets, setVoicePresets] = useState<VoicePresets>([null, null, null]);
  const [savingSlot, setSavingSlot] = useState<number | null>(null);
  const [presetLabel, setPresetLabel] = useState("");

  // Load saved defaults on mount
  useEffect(() => {
    const savedProvider = loadSavedProvider();
    setAudioProvider(savedProvider);
    const savedVoice = loadDefaultVoice();
    const voices = savedProvider === "gemini" ? GEMINI_VOICES : OPENAI_VOICES;
    if (voices.some((v) => v.value === savedVoice)) {
      setSelectedVoice(savedVoice);
    } else {
      setSelectedVoice(voices[0].value);
    }
    setVoicePresets(loadVoicePresets());
  }, []);

  useEffect(() => {
    const pending = localStorage.getItem("manhuascript_pending_audio");
    if (pending) {
      setScript(pending);
      localStorage.removeItem("manhuascript_pending_audio");
    }
  }, []);

  // Revoke object URLs and abort any in-flight render on unmount/navigation
  // so we never leak blobs or leave a request running in the background.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      previewAbortRef.current?.abort();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Map the active provider to its TTS model id (for cooldown tracking).
  const ttsModelId = (p: AudioProvider) =>
    p === "openai" ? "gpt-4o-mini-tts" : "gemini-2.5-flash-preview-tts";

  const handleProviderChange = (p: AudioProvider) => {
    setAudioProvider(p);
    saveProvider(p);
    const voices = p === "gemini" ? GEMINI_VOICES : OPENAI_VOICES;
    const savedVoice = loadDefaultVoice();
    if (voices.some((v) => v.value === savedVoice)) {
      setSelectedVoice(savedVoice);
    } else {
      setSelectedVoice(voices[0].value);
      saveDefaultVoice(voices[0].value);
    }
  };

  const handleVoiceSelect = (voice: string) => {
    setSelectedVoice(voice);
    saveDefaultVoice(voice);
  };

  const handlePaste = async () => {
    try { const text = await navigator.clipboard.readText(); setScript(text); } catch {}
  };

  // Translate an HTTP status / message into a user-facing error + hint, and
  // record a cooldown on rate-limit/quota so the Header chip warns the user.
  const reportError = (status: number, rawMsg: string) => {
    const lower = rawMsg.toLowerCase();
    const isAuth = status === 401 || status === 403;
    const isRate =
      status === 429 || lower.includes("quota") || lower.includes("rate limit");

    if (isAuth) {
      setError("Check your API key in Settings.");
      setErrorHint("key");
    } else if (isRate) {
      setError("Rate limited — try again shortly.");
      setErrorHint("rate");
      addCooldown(ttsModelId(audioProvider), audioProvider, "audio", rawMsg);
    } else {
      setError(rawMsg || "Audio generation failed");
      setErrorHint(null);
    }
    setStatus("error");
    logError("audio", "Audio generation failed", rawMsg, audioProvider, selectedVoice);
  };

  const handleGenerate = async () => {
    if (!script.trim()) return;
    const apiKey = getApiKey(audioProvider === "gemini" ? "gemini" : "openai");
    if (!apiKey) {
      setError("Check your API key in Settings.");
      setErrorHint("key");
      setStatus("error");
      return;
    }
    setStatus("generating");
    setError("");
    setErrorHint(null);
    setPartial(null);
    // Revoke the previous render's URL up front so it's never retained.
    if (audioUrl) { URL.revokeObjectURL(audioUrl); setAudioUrl(null); }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script, voice: selectedVoice, provider: audioProvider, apiKey }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed" }));
        reportError(res.status, err.error || "Audio generation failed");
        return;
      }
      const blob = await res.blob();
      setAudioUrl(URL.createObjectURL(blob));
      setStatus("done");

      // Surface a partial render (some sections failed) without discarding the
      // audio that did render — offer a retry via the player banner.
      const total = parseInt(res.headers.get("X-Total-Chunks") || "0", 10);
      const failedRaw = res.headers.get("X-Failed-Chunks") || "";
      const failed = failedRaw.split(",").filter((s) => s.trim()).length;
      if (failed > 0 && total > 0) {
        setPartial({ failed, total });
        const partialStatus = parseInt(res.headers.get("X-Partial-Status") || "0", 10);
        const partialErr = decodeURIComponent(res.headers.get("X-Partial-Error") || "");
        if (partialStatus === 429 || partialErr.toLowerCase().includes("quota")) {
          addCooldown(ttsModelId(audioProvider), audioProvider, "audio", partialErr || "Rate limited");
        }
      }

      addTTSUsage(script.length);
      const ttsCost = (script.length / 1000000) * 15; // $15 per 1M chars
      logAI("audio", `Audio generated — ${wordCount} words, ${script.length} chars, ${(blob.size/1024).toFixed(0)}KB`, audioProvider, `${ttsModelId(audioProvider)} / ${selectedVoice}`, script.length, 0, ttsCost);
    } catch (err: unknown) {
      // Stop pressed → abort: benign cancel, reset to idle silently.
      if (err instanceof DOMException && err.name === "AbortError") {
        setStatus("idle");
        setError("");
        setErrorHint(null);
        return;
      }
      const msg = err instanceof Error ? err.message : "Unknown error";
      reportError(0, msg);
    } finally {
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  // Audition the selected voice with a fixed one-sentence sample — cheap way to
  // hear a voice without rendering (and paying for) the full script.
  const PREVIEW_SENTENCE =
    "This is how your narration will sound in REKVON Studio.";

  const handlePreviewVoice = async () => {
    const apiKey = getApiKey(audioProvider === "gemini" ? "gemini" : "openai");
    if (!apiKey) {
      setError("Check your API key in Settings.");
      setErrorHint("key");
      setStatus("error");
      return;
    }
    previewAbortRef.current?.abort();
    if (previewUrl) { URL.revokeObjectURL(previewUrl); setPreviewUrl(null); }
    setPreviewing(true);
    const controller = new AbortController();
    previewAbortRef.current = controller;
    try {
      const res = await fetch("/api/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script: PREVIEW_SENTENCE, voice: selectedVoice, provider: audioProvider, apiKey }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed" }));
        reportError(res.status, err.error || "Voice preview failed");
        return;
      }
      const blob = await res.blob();
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const msg = err instanceof Error ? err.message : "Unknown error";
      reportError(0, msg);
    } finally {
      previewAbortRef.current = null;
      setPreviewing(false);
    }
  };

  const handleDownload = () => {
    if (!audioUrl) return;
    const ext = audioProvider === "gemini" ? "wav" : "mp3";
    const a = document.createElement("a");
    a.href = audioUrl;
    a.download = `rekvon-audio-${Date.now()}.${ext}`;
    a.click();
  };

  // ── Preset handlers ──
  const handleSavePreset = (slot: number) => {
    const preset: VoicePreset = {
      label: presetLabel.trim(),
      provider: audioProvider,
      voice: selectedVoice,
    };
    const updated: VoicePresets = [...voicePresets];
    updated[slot] = preset;
    setVoicePresets(updated);
    persistVoicePresets(updated);
    setSavingSlot(null);
    setPresetLabel("");
  };

  const handleLoadPreset = (slot: number) => {
    const preset = voicePresets[slot];
    if (!preset) return;
    setAudioProvider(preset.provider);
    saveProvider(preset.provider);
    setSelectedVoice(preset.voice);
    saveDefaultVoice(preset.voice);
  };

  const handleDeletePreset = (slot: number) => {
    const updated: VoicePresets = [...voicePresets];
    updated[slot] = null;
    setVoicePresets(updated);
    persistVoicePresets(updated);
  };

  const voices = audioProvider === "gemini" ? GEMINI_VOICES : OPENAI_VOICES;
  const wordCount = script.trim().split(/\s+/).filter((w) => w.length > 0).length;
  const estimatedMinutes = Math.ceil(wordCount / 150);
  const canGenerate = script.trim().length > 0 && status !== "generating";
  // Expected number of TTS sections, mirroring the server's chunking, so we can
  // show a determinate "rendering N sections" state instead of a silent spinner.
  const expectedChunks = script.trim()
    ? splitTextIntoChunks(
        audioProvider === "gemini" ? script : enhanceScript(script),
        4000
      ).length
    : 0;

  return (
    <div className="min-h-screen flex flex-col bg-ink text-bone">
      <Header />

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 py-12 sm:py-16">
        <BackHome className="mb-10" />

        <div className="mb-12">
          <div className="flex items-center gap-3 mb-5">
            <span className="flex h-11 w-11 items-center justify-center border border-line text-red">
              <Volume2 className="w-5 h-5" />
            </span>
            <span className="kicker kicker-red">Studio / Voiceover</span>
          </div>
          <h1 className="display text-[clamp(2rem,5vw,3.5rem)] text-bone">
            Give the script a <span className="em-serif text-red">voice.</span>
          </h1>
          <p className="text-pretty text-base leading-relaxed text-bone-dim mt-5 max-w-xl">
            Run your narration through OpenAI or Gemini text-to-speech, choose from dozens of cinematic
            voices, and render a finished voiceover ready to drop into the cut.
          </p>
        </div>

        {/* ═══════ VOICE PRESETS ═══════ */}
        <div className="panel rounded-sm p-5 mb-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <BookmarkCheck className="w-4 h-4 text-red" />
              <h2 className="kicker text-bone">Voice Presets</h2>
            </div>
            <span className="text-xs text-ash">Click to load, or save your current selection</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[0, 1, 2].map((slot) => {
              const preset = voicePresets[slot];
              if (preset) {
                const voiceList = preset.provider === "gemini" ? GEMINI_VOICES : OPENAI_VOICES;
                const voiceName = voiceList.find((v) => v.value === preset.voice)?.label || preset.voice;
                const isActive = audioProvider === preset.provider && selectedVoice === preset.voice;

                return (
                  <div key={slot} className={`rounded-sm border p-3 transition-colors ${isActive ? "border-red bg-red/[0.06]" : "border-line hover:border-line-2"}`}>
                    {/* Top row */}
                    <div className="flex items-center justify-between mb-2">
                      <span className={`kicker !text-[0.625rem] ${isActive ? "kicker-red" : ""}`}>Preset {slot + 1}</span>
                      <button onClick={() => handleDeletePreset(slot)} className="text-ash hover:text-danger transition-colors" aria-label={`Delete preset ${slot + 1}`} title="Delete preset">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {/* Label */}
                    {preset.label && (
                      <p className="text-xs text-bone-dim mb-1.5 leading-snug line-clamp-2">{preset.label}</p>
                    )}
                    {/* Voice info */}
                    <p className="text-xs text-bone-dim mb-3">
                      {preset.provider === "openai" ? "OpenAI" : "Gemini"} — <span className="text-bone font-medium">{voiceName}</span>
                    </p>
                    {/* Load button */}
                    <button onClick={() => handleLoadPreset(slot)}
                      className={`w-full px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${isActive ? "border border-red text-red" : "border border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                      {isActive ? "Currently active" : "Load this preset"}
                    </button>
                  </div>
                );
              }

              // Empty slot
              return (
                <button key={slot}
                  onClick={() => { setSavingSlot(slot); setPresetLabel(""); }}
                  className="group rounded-sm border border-dashed border-line p-4 flex flex-col items-center justify-center gap-2 text-bone-dim hover:text-red hover:border-red transition-colors min-h-[120px]">
                  <Save className="w-5 h-5" />
                  <span className="text-xs font-medium">Save to Preset {slot + 1}</span>
                </button>
              );
            })}
          </div>

          {/* Save dialog */}
          {savingSlot !== null && (
            <div className="mt-4 p-4 rounded-sm border border-red/30 bg-red/[0.04]">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-bone">
                  Save current voice to Preset {savingSlot + 1}
                </p>
                <button onClick={() => setSavingSlot(null)} className="text-ash hover:text-bone transition-colors" aria-label="Cancel saving preset">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-bone-dim mb-3">
                Saving: <span className="text-bone font-medium">{audioProvider === "openai" ? "OpenAI" : "Gemini"}</span> — <span className="text-bone font-medium">{voices.find((v) => v.value === selectedVoice)?.label || selectedVoice}</span>
              </p>
              <input
                type="text"
                value={presetLabel}
                onChange={(e) => {
                  const words = e.target.value.split(/\s+/);
                  if (words.length <= 50) setPresetLabel(e.target.value);
                }}
                aria-label="Preset description"
                placeholder="What is this preset for? e.g., For my manhwa explanation videos (optional, max 50 words)"
                className="field mb-3"
              />
              <div className="flex items-center justify-between">
                <p className="text-xs text-ash">
                  {presetLabel.trim() ? presetLabel.trim().split(/\s+/).filter((w) => w).length : 0}/50 words
                </p>
                <button onClick={() => handleSavePreset(savingSlot)}
                  className="btn btn-primary">
                  <Save className="w-3.5 h-3.5" /> Save preset
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── Provider ── */}
        <div className="flex gap-3 mb-4">
          <button onClick={() => handleProviderChange("openai")} disabled={status === "generating"}
            className={`flex items-center gap-2.5 px-5 py-3 rounded-sm text-sm font-semibold transition-colors disabled:opacity-50 ${audioProvider === "openai" ? "border border-red bg-red/[0.06] text-bone" : "panel text-bone-dim hover:text-bone hover:border-line-2"}`}>
            <span className={`w-6 h-6 rounded-sm border flex items-center justify-center font-mono text-xs font-bold ${audioProvider === "openai" ? "border-red text-red" : "border-line text-ash"}`}>O</span>
            OpenAI TTS
          </button>
          <button onClick={() => handleProviderChange("gemini")} disabled={status === "generating"}
            className={`flex items-center gap-2.5 px-5 py-3 rounded-sm text-sm font-semibold transition-colors disabled:opacity-50 ${audioProvider === "gemini" ? "border border-red bg-red/[0.06] text-bone" : "panel text-bone-dim hover:text-bone hover:border-line-2"}`}>
            <span className={`w-6 h-6 rounded-sm border flex items-center justify-center font-mono text-xs font-bold ${audioProvider === "gemini" ? "border-red text-red" : "border-line text-ash"}`}>G</span>
            Gemini TTS
          </button>
        </div>

        {/* ── Voice Selection ── */}
        <div className="panel rounded-sm p-5 mb-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <Mic className="w-4 h-4 text-red" />
              <h2 className="kicker text-bone">
                Voice — {audioProvider === "openai" ? "OpenAI" : "Gemini"}{" "}
                <span className="text-ash">({voices.length})</span>
              </h2>
            </div>
            <span className="text-xs text-ash">
              Selected: <span className="text-bone font-semibold">{voices.find((v) => v.value === selectedVoice)?.label || selectedVoice}</span>
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
            {voices.map((voice) => (
              <button key={voice.value} onClick={() => handleVoiceSelect(voice.value)} disabled={status === "generating"}
                className={`text-left px-3 py-2.5 rounded-sm border transition-colors duration-200 disabled:opacity-50 ${selectedVoice === voice.value ? "border-red bg-red/[0.06]" : "border-transparent hover:border-line hover:bg-bone/[0.03]"}`}>
                <span className="text-sm font-semibold text-bone">{voice.label}</span>
                <p className="text-[11px] text-bone-dim mt-0.5 leading-snug">{voice.description}</p>
              </button>
            ))}
          </div>
        </div>

        {/* ── Script Input ── */}
        <div className="panel rounded-sm p-5 mb-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="kicker text-bone">Script</h2>
            <div className="flex items-center gap-4">
              <button onClick={handlePaste} disabled={status === "generating"} className="flex items-center gap-1.5 text-xs text-bone-dim hover:text-red transition-colors disabled:opacity-50">
                <Clipboard className="w-3 h-3" /> Paste
              </button>
              {script && (
                <button onClick={() => setScript("")} disabled={status === "generating"} className="flex items-center gap-1.5 text-xs text-bone-dim hover:text-danger transition-colors disabled:opacity-50">
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              )}
            </div>
          </div>
          <textarea value={script} onChange={(e) => setScript(e.target.value)} disabled={status === "generating"}
            aria-label="Narration script" placeholder="Paste your narration here — the script you want voiced…" rows={10}
            className="field resize-y leading-relaxed" />
          {wordCount > 0 && (
            <div className="flex items-center justify-between mt-3">
              <p className="text-xs text-ash tnum">{wordCount.toLocaleString()} words</p>
              <p className="text-xs text-ash tnum">~{estimatedMinutes} min audio</p>
            </div>
          )}
        </div>

        {/* ── In-progress panel (determinate section count + Stop) ── */}
        {status === "generating" && (
          <div className="mb-6 panel rounded-sm p-5" role="status" aria-live="polite">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-bone flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-red" />
                {expectedChunks > 1
                  ? `Rendering voiceover — ${expectedChunks} sections…`
                  : "Rendering voiceover…"}
              </p>
              <span className="text-xs text-ash tnum">~{estimatedMinutes} min audio</span>
            </div>
            {/* Indeterminate bar — the server renders sections without streaming
                progress, so we animate rather than fake a percentage. */}
            <div className="w-full bg-surface-2 rounded-sm h-1.5 overflow-hidden">
              <div className="h-full w-1/3 bg-red animate-pulse" />
            </div>
          </div>
        )}

        {/* ── Generate / Stop + Preview voice ── */}
        <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
          <RunStopButton
            running={status === "generating"}
            onRun={handleGenerate}
            onStop={handleStop}
            disabled={!canGenerate}
            idleLabel={status === "done" || partial ? "Regenerate audio" : "Generate audio"}
            runningLabel="Stop"
            idleIcon={status === "done" || partial ? <RotateCcw className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            className="px-8 py-3.5"
          />
          <button
            onClick={handlePreviewVoice}
            disabled={status === "generating" || previewing}
            className="flex items-center gap-2 px-5 py-3.5 rounded-sm border border-line text-bone-dim hover:text-red hover:border-red transition-colors text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
            title="Hear a one-sentence sample of the selected voice"
          >
            {previewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
            Preview voice
          </button>
        </div>

        {/* Voice preview sample */}
        {previewUrl && (
          <div className="mb-6 panel rounded-sm p-4 flex items-center gap-4">
            <div className="flex-1">
              <p className="text-xs text-ash kicker">Voice sample</p>
              <p className="text-sm text-bone-dim mt-0.5">
                {audioProvider === "openai" ? "OpenAI" : "Gemini"} — {voices.find((v) => v.value === selectedVoice)?.label || selectedVoice}
              </p>
            </div>
            <audio src={previewUrl} controls autoPlay className="rounded-sm" style={{ height: "36px" }} />
          </div>
        )}

        {/* Error */}
        {status === "error" && error && (
          <div className="mb-6 p-4 rounded-sm bg-danger/[0.08] border border-danger/25 flex items-start gap-3" role="alert" aria-live="assertive">
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-danger">Something went wrong</p>
              <p className="text-sm text-danger/80 mt-1">{error}</p>
              <div className="flex items-center gap-4 mt-3">
                <button
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-danger hover:text-bone transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Try again
                </button>
                {errorHint === "key" && (
                  <Link href="/settings" className="link-underline text-xs font-semibold text-bone-dim hover:text-red transition-colors">
                    Open Settings
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Audio Player ── */}
        {audioUrl && (
          <div className="panel rounded-sm p-6" role="status" aria-live="polite">
            <div className="flex items-center gap-3 mb-5">
              <span className="flex h-10 w-10 items-center justify-center border border-line text-red">
                <Volume2 className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-bone flex items-center gap-2">
                  {partial ? "Voiceover ready (partial)" : "Voiceover ready"}
                  <span className={`h-1.5 w-1.5 rounded-full ${partial ? "bg-danger" : "bg-success"}`} aria-hidden="true" />
                </h2>
                <p className="text-xs text-bone-dim">
                  {audioProvider === "openai" ? "OpenAI" : "Gemini"} — {voices.find((v) => v.value === selectedVoice)?.label || selectedVoice}
                </p>
              </div>
            </div>

            {/* Partial-render banner — keep what rendered, flag failed sections,
                offer a retry of the whole render. */}
            {partial && (
              <div className="mb-4 p-4 rounded-sm bg-danger/[0.08] border border-danger/25 flex items-start gap-3" role="alert">
                <AlertTriangle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-danger">
                    Rendered {partial.total - partial.failed} of {partial.total} sections
                  </p>
                  <p className="text-sm text-danger/80 mt-1">
                    {partial.failed} section{partial.failed === 1 ? "" : "s"} failed — the audio below is missing those parts.
                  </p>
                  <button
                    onClick={handleGenerate}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-danger hover:text-bone transition-colors mt-3"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Retry failed sections
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-4 p-4 rounded-sm bg-ink-2 border border-line mb-4">
              <div className="flex-1">
                <p className="text-sm font-medium text-bone">REKVON voiceover</p>
                <p className="text-xs text-bone-dim tnum">{wordCount.toLocaleString()} words / ~{estimatedMinutes} min</p>
              </div>
              <button
                onClick={handleGenerate}
                disabled={status === "generating"}
                className="flex items-center gap-2 px-4 py-2 rounded-sm border border-line text-bone-dim hover:border-red hover:text-red transition-colors text-sm font-medium disabled:opacity-40"
                title="Render again with the current voice"
              >
                <RotateCcw className="w-4 h-4" /> Regenerate
              </button>
              <button onClick={handleDownload} className="flex items-center gap-2 px-4 py-2 rounded-sm border border-line text-bone hover:border-red hover:text-red transition-colors text-sm font-medium">
                <Download className="w-4 h-4" /> {audioProvider === "gemini" ? "WAV" : "MP3"}
              </button>
            </div>

            <audio src={audioUrl} controls className="w-full rounded-sm" style={{ height: "40px" }} />
          </div>
        )}

        {/* Empty State */}
        {status === "idle" && !audioUrl && !script && (
          <div className="text-center py-16">
            <div className="w-16 h-16 rounded-sm border border-line flex items-center justify-center mx-auto mb-5 text-ash">
              <Volume2 className="w-7 h-7" />
            </div>
            <h2 className="font-display text-lg font-bold text-bone mb-2">Nothing rendered yet</h2>
            <p className="text-sm text-bone-dim max-w-md mx-auto leading-relaxed">
              Paste a script, pick a voice, and hit generate. Save the voices you reach for again as presets.
            </p>
          </div>
        )}
      </main>

      <footer className="hair-top py-6 text-center">
        <p className="kicker text-ash">REKVON Studio — voiceover via OpenAI &amp; Gemini TTS</p>
      </footer>
    </div>
  );
}
