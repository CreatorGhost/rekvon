"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Header from "@/components/Header";
import BackHome from "@/components/BackHome";
import RunStopButton from "@/components/RunStopButton";
import { addTextUsage, addTTSUsage, estimateTokens, loadDefaultVoice } from "@/lib/usage";
import { getApiKey } from "@/lib/api-keys";
import { AudioProvider, OPENAI_VOICES, GEMINI_VOICES } from "@/lib/audio-utils";
import { roughSplitIntoChunks, fallbackSplitIntoScenes } from "@/lib/scene-splitter";
import { logAI, logError, logCost, logInfo } from "@/lib/logger";
import { addCooldown } from "@/lib/cooldowns";
import {
  Film, Sparkles, Loader2, AlertCircle, Image as ImageIcon,
  Volume2, FileText, Check, ChevronDown, ChevronUp, Download, Pencil,
  Cpu, KeyRound, Play, Pause, Languages, RefreshCw, Copy, RotateCcw,
} from "lucide-react";
import Link from "next/link";

// ── Types ──
interface Panel {
  panel: number;
  narration: string;
  imagePrompt: string;
  imageUrl?: string;
  imageStatus: "pending" | "generating" | "done" | "error";
  imageError?: string;
  audioUrl?: string;
  audioStatus: "pending" | "generating" | "done" | "error";
}

interface VoicePreset { label: string; provider: AudioProvider; voice: string; }

type StepStatus = "pending" | "running" | "done" | "error";

// ── Pipeline state saved to localStorage ──
const PIPELINE_KEY = "ss_youtube_pipeline";

interface SavedPipeline {
  novelName: string;
  style: string;
  script: string;
  scriptStatus: StepStatus;
  audioStatus: StepStatus;
  audioBase64: string | null; // Not used anymore but kept for type compat
  audioMime: string;
  panelStatus: StepStatus;
  panels: Panel[];
  imageStatus: "pending" | "running" | "done";
  voiceInfo: { provider: string; voice: string; presetLabel: string | null };
}

function savePipeline(state: SavedPipeline) {
  try {
    // Strip heavy data before saving to prevent memory crash
    const light = {
      ...state,
      audioBase64: null, // Never save audio — too large
      panels: state.panels.map(p => ({
        ...p,
        imageUrl: undefined, // Don't save image data URLs — too large (each is 100KB-1MB)
        // Keep imageStatus so we know which ones need regenerating
      })),
    };
    localStorage.setItem(PIPELINE_KEY, JSON.stringify(light));
  } catch (e) {
    // localStorage full — try saving without script text
    try {
      const minimal = {
        ...state,
        audioBase64: null,
        script: state.script.slice(0, 5000) + "\n\n[TRUNCATED — full script was too large for storage]",
        panels: state.panels.map(p => ({
          panel: p.panel,
          narration: p.narration.slice(0, 200),
          imagePrompt: p.imagePrompt,
          imageStatus: p.imageStatus,
        })),
      };
      localStorage.setItem(PIPELINE_KEY, JSON.stringify(minimal));
    } catch { /* storage completely full — nothing we can do */ }
  }
}
function loadPipeline(): SavedPipeline | null {
  try {
    const raw = localStorage.getItem(PIPELINE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function clearPipeline() { localStorage.removeItem(PIPELINE_KEY); }

// ── Text AI models (for script + scene splitting) ──
const TEXT_MODELS = [
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", provider: "anthropic", tier: "recommended" },
  { id: "claude-opus-4-6", label: "Claude Opus 4.6", provider: "anthropic", tier: "best" },
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", provider: "anthropic", tier: "fast" },
  { id: "gpt-4.1", label: "GPT-4.1", provider: "openai", tier: "recommended" },
  { id: "gpt-5.4", label: "GPT-5.4", provider: "openai", tier: "best" },
  { id: "gpt-4o-mini", label: "GPT-4o Mini", provider: "openai", tier: "fast" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", provider: "gemini", tier: "recommended" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", provider: "gemini", tier: "best" },
  { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite", provider: "gemini", tier: "fast" },
  { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B (Free · Groq)", provider: "groq", tier: "best" },
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (Free · Groq)", provider: "groq", tier: "recommended" },
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B (Free · Groq)", provider: "groq", tier: "fast" },
];

// ── Image generation models ──
const IMAGE_MODELS = [
  // OpenAI
  { id: "gpt-image-1.5", label: "ChatGPT Images 2.0 (Newest)", provider: "openai" },
  { id: "gpt-image-1", label: "GPT Image 1", provider: "openai" },
  { id: "gpt-image-1-mini", label: "GPT Image 1 Mini (Fast)", provider: "openai" },
  // Gemini
  { id: "gemini-3-pro-image-preview", label: "Gemini 3 Pro Image (Best, 4K)", provider: "gemini" },
  { id: "gemini-3.1-flash-image-preview", label: "Gemini 3.1 Flash Image", provider: "gemini" },
  { id: "gemini-2.5-flash-image", label: "Gemini 2.5 Flash Image (Fast)", provider: "gemini" },
];

function getScriptConfig(selectedModel?: string) {
  if (selectedModel) {
    const model = TEXT_MODELS.find(m => m.id === selectedModel);
    if (model) {
      const key = getApiKey(model.provider as "openai" | "anthropic" | "gemini" | "groq");
      if (key) return { provider: model.provider, model: model.id, apiKey: key };
    }
  }
  // Auto fallback
  const ck = getApiKey("anthropic");
  if (ck) return { provider: "anthropic", model: "claude-sonnet-4-6", apiKey: ck };
  const ok = getApiKey("openai");
  if (ok) return { provider: "openai", model: "gpt-4.1", apiKey: ok };
  const gk = getApiKey("gemini");
  if (gk) return { provider: "gemini", model: "gemini-2.5-flash", apiKey: gk };
  return null;
}
function getImageConfig(selectedModel?: string) {
  if (selectedModel) {
    const model = IMAGE_MODELS.find(m => m.id === selectedModel);
    if (model) {
      const key = getApiKey(model.provider as "openai" | "gemini");
      if (key) return { provider: model.provider, model: model.id, apiKey: key };
    }
  }
  const gk = getApiKey("gemini");
  if (gk) return { provider: "gemini", model: "gemini-2.5-flash-image", apiKey: gk };
  const ok = getApiKey("openai");
  if (ok) return { provider: "openai", model: "gpt-image-1", apiKey: ok };
  return null;
}
function getImageApiKey(imgModel?: string) {
  if (imgModel) {
    const m = IMAGE_MODELS.find(x => x.id === imgModel);
    if (m) { const k = getApiKey(m.provider as "openai" | "gemini"); if (k) return k; }
  }
  return getApiKey("gemini") || getApiKey("openai") || null;
}
function getImageProvider(imgModel?: string): "openai" | "gemini" {
  if (imgModel) { const m = IMAGE_MODELS.find(x => x.id === imgModel); if (m) return m.provider as "openai" | "gemini"; }
  return getApiKey("gemini") ? "gemini" : "openai";
}

function loadVoicePresets(): [VoicePreset | null, VoicePreset | null, VoicePreset | null] {
  try { const raw = localStorage.getItem("manhuascript_voice_presets"); if (!raw) return [null,null,null]; const p = JSON.parse(raw); return [p[0]||null,p[1]||null,p[2]||null]; } catch { return [null,null,null]; }
}
function getAutoVoice(): { provider: AudioProvider; voice: string; presetLabel: string | null } {
  const presets = loadVoicePresets();
  const fp = presets.find((p) => p !== null);
  if (fp) { const k = getApiKey(fp.provider === "gemini" ? "gemini" : "openai"); if (k) return { provider: fp.provider, voice: fp.voice, presetLabel: fp.label }; }
  const sv = loadDefaultVoice();
  const sp = (typeof window !== "undefined" ? localStorage.getItem("manhuascript_audio_provider") : null) as AudioProvider | null;
  if (sp && sv) { const k = getApiKey(sp === "gemini" ? "gemini" : "openai"); if (k) return { provider: sp, voice: sv, presetLabel: null }; }
  if (getApiKey("openai")) return { provider: "openai", voice: "cedar", presetLabel: null };
  if (getApiKey("gemini")) return { provider: "gemini", voice: "Kore", presetLabel: null };
  return { provider: "openai", voice: "cedar", presetLabel: null };
}

/**
 * Build audio fallback chain: selected voice → preset 2 → preset 3 → opposite provider default.
 * When primary hits rate limit, automatically tries next option.
 */
function getAudioFallbackChain(primaryProvider: AudioProvider, primaryVoice: string): { provider: AudioProvider; voice: string; apiKey: string }[] {
  const chain: { provider: AudioProvider; voice: string; apiKey: string }[] = [];
  const seen = new Set<string>();

  // 1. Primary selection
  const pk = getApiKey(primaryProvider === "gemini" ? "gemini" : "openai");
  if (pk) { const key = `${primaryProvider}:${primaryVoice}`; chain.push({ provider: primaryProvider, voice: primaryVoice, apiKey: pk }); seen.add(key); }

  // 2. Voice presets from Audio page (preset 2 and 3 as fallbacks)
  const presets = loadVoicePresets();
  for (const preset of presets) {
    if (!preset) continue;
    const key = `${preset.provider}:${preset.voice}`;
    if (seen.has(key)) continue;
    const k = getApiKey(preset.provider === "gemini" ? "gemini" : "openai");
    if (k) { chain.push({ provider: preset.provider, voice: preset.voice, apiKey: k }); seen.add(key); }
  }

  // 3. Opposite provider default (if not already in chain)
  const oppositeProvider: AudioProvider = primaryProvider === "openai" ? "gemini" : "openai";
  const oppKey = getApiKey(oppositeProvider === "gemini" ? "gemini" : "openai");
  if (oppKey) {
    const defaultVoice = oppositeProvider === "openai" ? "cedar" : "Kore";
    const key = `${oppositeProvider}:${defaultVoice}`;
    if (!seen.has(key)) chain.push({ provider: oppositeProvider, voice: defaultVoice, apiKey: oppKey });
  }

  return chain;
}

function isAudioRateLimitError(errorMsg: string): boolean {
  const lower = errorMsg.toLowerCase();
  return lower.includes("quota") || lower.includes("rate limit") || lower.includes("rate_limit") ||
    lower.includes("exceeded") || lower.includes("too many requests") || lower.includes("429") ||
    lower.includes("resource_exhausted") || lower.includes("retry in");
}

// blobToBase64 removed — storing audio/images in localStorage crashes the browser

// ══════════════════════════════════
export default function YouTubePage() {
  const [novelName, setNovelName] = useState("");
  const [userScript, setUserScript] = useState("");
  // Kept for SavedPipeline storage compatibility only — narration style is fixed to the viral rewrite.
  const style = "engaging-and-dramatic";
  const [selectedTextModel, setSelectedTextModel] = useState("claude-sonnet-4-6");
  const [selectedImageModel, setSelectedImageModel] = useState("gpt-image-1.5");
  const [selectedAudioProvider, setSelectedAudioProvider] = useState<"openai" | "gemini">("openai");
  const [selectedAudioVoice, setSelectedAudioVoice] = useState("cedar");
  const [primaryLanguage, setPrimaryLanguage] = useState<"english" | "hindi">("english");

  // Second language version (Hindi if primary is English, English if primary is Hindi)
  const [secondLangPanels, setSecondLangPanels] = useState<Panel[]>([]);
  const [secondLangStatus, setSecondLangStatus] = useState<"idle" | "running" | "done">("idle");
  const [secondLangProgress, setSecondLangProgress] = useState(0);
  const [expandedSecondPanel, setExpandedSecondPanel] = useState<number | null>(null);

  const [phase, setPhase] = useState<"input" | "running" | "paused" | "done">("input");
  const [savedPipelineData, setSavedPipelineData] = useState<SavedPipeline | null>(null);
  const [error, setError] = useState("");

  const [script, setScript] = useState("");
  const [scriptStatus, setScriptStatus] = useState<StepStatus>("pending");

  const [audioStatus, setAudioStatus] = useState<StepStatus>("pending");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [voiceInfo, setVoiceInfo] = useState<{ provider: string; voice: string; presetLabel: string | null }>({ provider: "openai", voice: "cedar", presetLabel: null });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Track individual audio chunks — persist in memory so we can retry only failed ones
  const audioBlobsRef = useRef<(Blob | null)[]>([]);
  const audioChunksRef = useRef<string[]>([]);
  // Character sheet — persists so retries use the same character descriptions
  const characterRefStore = useRef<string>("");

  const [panelStatus, setPanelStatus] = useState<StepStatus>("pending");
  const [panels, setPanels] = useState<Panel[]>([]);
  const [imagesGenerated, setImagesGenerated] = useState(0);
  const [imageStatus, setImageStatus] = useState<"pending" | "running" | "done">("pending");
  const [expandedPanel, setExpandedPanel] = useState<number | null>(null);

  const [hasKeys, setHasKeys] = useState({ openai: false, anthropic: false, gemini: false, groq: false });
  const pipelineRunning = useRef(false);
  // Single AbortController shared by every fetch in the active run — Stop calls .abort().
  const abortRef = useRef<AbortController | null>(null);
  // `running` mirror of pipelineRunning so the UI re-renders Stop/Run correctly.
  const [running, setRunning] = useState(false);
  const [secondLangRunning, setSecondLangRunning] = useState(false);
  // Steps that silently fell back to original text — surfaced as an inline notice, not green "done".
  const [scriptDegraded, setScriptDegraded] = useState(0);
  const [panelsDegraded, setPanelsDegraded] = useState(0);
  // True when a restored pipeline lost its audio/images on reload and they must be regenerated.
  const [mediaLost, setMediaLost] = useState(0);
  // Transient "Copied" feedback for the script copy button.
  const [scriptCopied, setScriptCopied] = useState(false);
  // Index of the single panel currently being re-run via per-panel Retry/Regenerate.
  const [busyPanel, setBusyPanel] = useState<number | null>(null);

  const beginRun = () => { const c = new AbortController(); abortRef.current = c; pipelineRunning.current = true; setRunning(true); return c.signal; };
  const endRun = () => { pipelineRunning.current = false; setRunning(false); abortRef.current = null; };
  const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

  useEffect(() => {
    setHasKeys({ openai: !!getApiKey("openai"), anthropic: !!getApiKey("anthropic"), gemini: !!getApiKey("gemini"), groq: !!getApiKey("groq") });
    setVoiceInfo(getAutoVoice());

    // Restore saved pipeline if exists
    const saved = loadPipeline();
    if (saved && (saved.scriptStatus === "done" || saved.panelStatus === "done")) {
      setNovelName(saved.novelName);
      setScript(saved.script);
      setScriptStatus(saved.scriptStatus);
      setAudioStatus(saved.audioStatus);
      setPanelStatus(saved.panelStatus);
      // Count panels whose media was lost on reload (was "done", now no URL) so we can warn clearly.
      let lost = 0;
      // Restore panels — mark "done" ones without data as "pending" so they get regenerated
      const restoredPanels = saved.panels.map(p => {
        const audioLost = p.audioStatus === "done" && !p.audioUrl;
        const imageLost = p.imageStatus === "done" && !p.imageUrl;
        if (audioLost || imageLost) lost++;
        return {
          ...p,
          // If audio was "done" but URL is lost (page reload), mark as pending for regeneration
          audioStatus: audioLost ? "pending" as const : p.audioStatus,
          // If image was "done" but URL is lost (page reload), mark as pending for regeneration
          imageStatus: imageLost ? "pending" as const : p.imageStatus,
          audioUrl: undefined, // Blob URLs don't survive page reload
          imageUrl: undefined, // Blob URLs don't survive page reload
        };
      });
      setMediaLost(lost);
      setPanels(restoredPanels);
      setImageStatus(saved.imageStatus);
      setVoiceInfo(saved.voiceInfo);
      setImagesGenerated(restoredPanels.filter(p => p.imageStatus === "done" || p.imageStatus === "error").length);

      // Audio is NOT stored in localStorage (too large — crashes browser)
      // User can click "Retry Audio" to regenerate it

      // Check if there's remaining work
      const needsPanels = saved.panelStatus !== "done" && saved.panelStatus !== "error";
      const needsAudio = saved.audioStatus !== "done" && saved.audioStatus !== "error";
      const needsImages = saved.panels.some(p => p.imageStatus === "pending" || p.imageStatus === "generating");

      if (needsPanels || needsAudio || needsImages) {
        // Show paused state with Continue button — don't auto-resume
        setSavedPipelineData(saved);
        setPhase("paused");
      } else {
        setPhase("done");
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Persist state helper ──
  const persistState = useCallback((overrides: Partial<SavedPipeline> = {}) => {
    // We need to read current state via refs/params since setState is async
  }, []);

  // ── Save current state to localStorage ──
  function saveCurrentState(
    s: string, ss: StepStatus, as2: StepStatus, ab64: string | null,
    ps: StepStatus, pnls: Panel[], is2: "pending"|"running"|"done",
    vi: { provider: string; voice: string; presetLabel: string | null }
  ) {
    savePipeline({
      novelName, style, script: s, scriptStatus: ss,
      audioStatus: as2, audioBase64: ab64, audioMime: "audio/mpeg",
      panelStatus: ps, panels: pnls, imageStatus: is2, voiceInfo: vi,
    });
  }

  // ── Resume incomplete pipeline (Panels → Audio → Images) ──
  const resumePipeline = useCallback(async (saved: SavedPipeline) => {
    if (pipelineRunning.current) return;
    const signal = beginRun();
    setMediaLost(0);

    const voice = getAutoVoice();

    try {
      // ── Step 2: Resume panels if needed (hybrid approach) ──
      if (saved.panelStatus !== "done" && saved.panelStatus !== "error") {
        const config = getScriptConfig(selectedTextModel);
        if (config) {
          setPanelStatus("running");
          try {
            const chunks = roughSplitIntoChunks(saved.script, 1000);
            const allPanels: Panel[] = [];
            for (let c = 0; c < chunks.length; c++) {
              try {
                const res = await fetch("/api/novel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "smart-scene-break", config, script: chunks[c], chunkIndex: c+1, totalChunks: chunks.length, language: primaryLanguage }), signal });
                if (res.ok) {
                  const data = await res.json();
                  if (data.scenes) for (const s of data.scenes) { allPanels.push({ panel: allPanels.length+1, narration: s.narration||"", imagePrompt: `Anime art style, 16:9 cinematic widescreen illustration. ${s.imageDescription||""}`, imageStatus: "pending", audioStatus: "pending" }); }
                } else {
                  const fbWPC = primaryLanguage === "hindi" ? 35 : 70;
                  const fb = fallbackSplitIntoScenes(chunks[c], fbWPC);
                  for (const f of fb) allPanels.push({ panel: allPanels.length+1, narration: f.narration, imagePrompt: "Anime art style, 16:9 cinematic widescreen illustration.", imageStatus: "pending", audioStatus: "pending" });
                }
              } catch (err) {
                if (isAbort(err)) throw err;
                const fbWPC = primaryLanguage === "hindi" ? 35 : 70; const fb = fallbackSplitIntoScenes(chunks[c], fbWPC); for (const f of fb) allPanels.push({ panel: allPanels.length+1, narration: f.narration, imagePrompt: "Anime art style, 16:9 cinematic widescreen illustration.", imageStatus: "pending", audioStatus: "pending" });
              }
              setPanels([...allPanels]);
            }
            saved.panels = allPanels; saved.panelStatus = "done"; setPanelStatus("done"); savePipeline(saved);
          } catch (err) { if (isAbort(err)) throw err; setPanelStatus("error"); saved.panelStatus = "error"; savePipeline(saved); }
        }
      }

      // ── Step 3: Resume audio — per-panel, only pending/errored ones, with fallback ──
      {
        const failedAudioPanels = saved.panels.map((p, i) => ({ ...p, idx: i })).filter(p => p.audioStatus !== "done");
        if (failedAudioPanels.length > 0) {
          const audioChain = getAudioFallbackChain(voice.provider as AudioProvider, voice.voice);
          if (audioChain.length > 0) {
            setAudioStatus("running");
            // Ensure blob array matches panel count
            if (audioBlobsRef.current.length !== saved.panels.length) audioBlobsRef.current = new Array(saved.panels.length).fill(null);

            for (const pp of failedAudioPanels) {
              setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "generating" as const } : p));
              let success = false;

              for (let ac = 0; ac < audioChain.length && !success; ac++) {
                const { provider: tryP, voice: tryV, apiKey: tryK } = audioChain[ac];
                try {
                  const res = await fetch("/api/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ script: pp.narration, voice: tryV, provider: tryP, apiKey: tryK }), signal });
                  if (res.ok) {
                    const blob = await res.blob();
                    if (blob.size > 0) {
                      audioBlobsRef.current[pp.idx] = blob; success = true;
                      setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, audioUrl: URL.createObjectURL(blob), audioStatus: "done" as const } : p); saved.panels = u; savePipeline(saved); return u; });
                    }
                  } else {
                    const e = await res.json().catch(() => ({}));
                    if (isAudioRateLimitError(e.error || "") && ac < audioChain.length - 1) continue;
                  }
                } catch (err) {
                  if (isAbort(err)) throw err;
                  const errMsg = err instanceof Error ? err.message : "";
                  if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) continue;
                }
              }

              if (!success) setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "error" as const } : p));
              await new Promise(r => setTimeout(r, 1000));
            }

            // Merge all blobs for full player
            const allBlobs = audioBlobsRef.current.filter((b): b is Blob => b !== null);
            if (allBlobs.length > 0) {
              setAudioUrl(URL.createObjectURL(new Blob(allBlobs, { type: allBlobs[0].type || "audio/mpeg" })));
              setAudioStatus("done"); saved.audioStatus = "done"; savePipeline(saved);
              addTTSUsage(saved.script.length);
            } else { setAudioStatus("error"); saved.audioStatus = "error"; savePipeline(saved); }
          }
        }
      }

      // ── Step 4: Resume images (only pending/errored ones) ──
      const pendingPanels = saved.panels.map((p, i) => ({ ...p, idx: i })).filter(p => p.imageStatus === "pending" || p.imageStatus === "generating" || p.imageStatus === "error");
      if (pendingPanels.length > 0) {
        const imgKey = getImageApiKey(selectedImageModel); const imgProvider = getImageProvider(selectedImageModel);
        if (imgKey) {
          setImageStatus("running");
          for (const pp of pendingPanels) {
            setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "generating" as const } : p));
            try {
              const res = await fetch("/api/novel/image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: pp.imagePrompt, provider: imgProvider, apiKey: imgKey, model: selectedImageModel, geminiKey: getApiKey("gemini") || undefined, openaiKey: getApiKey("openai") || undefined }), signal });
              if (res.ok) { const data = await res.json(); if (data.wasFallback) console.log(`Resume panel image OK (fallback → ${data.usedProvider}/${data.usedModel})`); setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, imageUrl: data.imageUrl, imageStatus: "done" as const, imageError: undefined } : p); saved.panels = u; savePipeline(saved); return u; }); }
              else { const e = await res.json().catch(() => ({})); setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "error" as const, imageError: e.error || "Failed" } : p); saved.panels = u; savePipeline(saved); return u; }); }
            } catch (err: unknown) { if (isAbort(err)) throw err; const msg = err instanceof Error ? err.message : "Failed"; setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "error" as const, imageError: msg } : p); saved.panels = u; savePipeline(saved); return u; }); }
            setImagesGenerated(prev => prev + 1);
          }
          setImageStatus("done"); saved.imageStatus = "done"; savePipeline(saved);
        }
      }

      setPhase("done");
    } catch (err) {
      if (isAbort(err)) {
        // Stopped by user — reset any mid-flight panel to a recoverable state and pause cleanly.
        setPanels(prev => prev.map(p => ({
          ...p,
          audioStatus: p.audioStatus === "generating" ? "pending" : p.audioStatus,
          imageStatus: p.imageStatus === "generating" ? "pending" : p.imageStatus,
        })));
        setPanelStatus(s => s === "running" ? "pending" : s);
        const latest = loadPipeline();
        if (latest) setSavedPipelineData(latest);
        setPhase("paused");
      } else {
        setError(err instanceof Error ? err.message : "Resume failed");
        setPhase("paused");
      }
    } finally {
      endRun();
    }
  }, [primaryLanguage, selectedTextModel, selectedImageModel]);

  // ── Full pipeline ──
  const runPipeline = useCallback(async () => {
    if (pipelineRunning.current) return;
    // ── 1. SCRIPT — Viral YouTube Rewrite ──
    if (!userScript.trim()) {
      setError("Please paste your raw novel chapters.");
      setPhase("input");
      return;
    }
    // Rewrite raw novel chapters into viral YouTube narration
    const textConfig = getScriptConfig(selectedTextModel);
    if (!textConfig) {
      setError("Check your API key in Settings.");
      setPhase("input");
      return;
    }

    const signal = beginRun();
    clearPipeline();
    setPhase("running");
    setError("");
    setScriptStatus("running");
    setAudioStatus("pending");
    setPanelStatus("pending");
    setImageStatus("pending");
    setPanels([]);
    setAudioUrl(null);
    setImagesGenerated(0);
    setScriptDegraded(0);
    setPanelsDegraded(0);
    setMediaLost(0);

    const voice = getAutoVoice();
    setVoiceInfo(voice);
    let finalScript = "";

    try {
      let scriptFallbacks = 0;
      const rawChunks = roughSplitIntoChunks(userScript, 1500);
      const rewrittenParts: string[] = [];
      logInfo("script", `Viral rewrite starting: ${rawChunks.length} chunks from ${userScript.split(/\s+/).length} words`);

      for (let rc = 0; rc < rawChunks.length; rc++) {
        try {
          const rwRes = await fetch("/api/novel", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "viral-rewrite",
              config: textConfig,
              script: rawChunks[rc],
              language: primaryLanguage,
            }),
            signal,
          });
          if (rwRes.ok) {
            const rwData = await rwRes.json();
            rewrittenParts.push(rwData.rewrittenScript || rawChunks[rc]);
            logAI("script", `Chunk ${rc+1}/${rawChunks.length} rewritten to viral format`, textConfig.provider, textConfig.model);
          } else {
            rewrittenParts.push(rawChunks[rc]);
            scriptFallbacks++;
            logError("script", `Chunk ${rc+1} rewrite failed, using original`, "API error");
          }
        } catch (err) {
          if (isAbort(err)) throw err;
          rewrittenParts.push(rawChunks[rc]);
          scriptFallbacks++;
          logError("script", `Chunk ${rc+1} rewrite error, using original`, "Network error");
        }
      }

      finalScript = rewrittenParts.join("\n\n");
      setScript(finalScript);
      setScriptDegraded(scriptFallbacks);
      // Every chunk fell back — the rewrite never actually ran, treat as a recoverable failure.
      if (scriptFallbacks >= rawChunks.length) {
        setScriptStatus("error");
        setError("Script rewrite failed — couldn't reach the AI. Check your API key in Settings, then Retry Script.");
        setPhase("input");
        endRun();
        return;
      }
      setScriptStatus("done");
      addTextUsage(textConfig.model, estimateTokens(userScript), estimateTokens(finalScript));
      logAI("script", `Viral rewrite complete: ${userScript.split(/\s+/).length} → ${finalScript.split(/\s+/).length} words`, textConfig.provider, textConfig.model);
    } catch (err: unknown) {
      if (isAbort(err)) { setScriptStatus("pending"); setPhase("input"); endRun(); return; }
      setError(err instanceof Error ? err.message : "Viral rewrite failed");
      setScriptStatus("error");
      setPhase("input");
      endRun();
      return;
    }

    try {
    // ── STEP 1.5: TRANSLATE SCRIPT if Hindi is selected ──
    if (primaryLanguage === "hindi") {
      const textConfig = getScriptConfig(selectedTextModel);
      if (textConfig) {
        console.log("Translating script to Hindi (chunk by chunk)...");
        const transChunks = roughSplitIntoChunks(finalScript, 1000);
        const translatedParts: string[] = [];
        let transFallbacks = 0;

        for (let tc = 0; tc < transChunks.length; tc++) {
          try {
            const translateRes = await fetch("/api/research", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                messages: [
                  { role: "system", content: "You are a translator. Translate the following text to simple, everyday spoken Hindi (the kind people use in normal conversation). Output ONLY the Hindi translation.\n\nHINDI STYLE RULES:\n- Use SIMPLE conversational Hindi that everyone understands. Like how friends talk to each other.\n- Do NOT use Shudh Hindi, Sanskrit-heavy words, or complex literary Hindi.\n- Use common Hinglish words where natural (e.g., 'power' instead of 'shakti', 'attack' instead of 'aakraman', 'fight' instead of 'yuddh', 'dangerous' instead of 'bhayanak').\n- Keep character names, place names, and technique names in English/original language.\n- Keep the same dramatic tone and emotion.\n- Do NOT add labels, notes, or explanations.\n- Translate EVERY sentence. Do not skip anything.\n- Write Hindi in Devanagari script.\n- Avoid rare/old Hindi words. If a simpler word exists, use it.\n- Do NOT add any ellipsis (...), dashes (—), or [pause] markers. Write clean flowing sentences.\n- Do NOT add dramatic pauses or stage directions in the translation." },
                  { role: "user", content: transChunks[tc] },
                ],
                provider: textConfig.provider, apiKey: textConfig.apiKey, model: textConfig.model,
              }),
              signal,
            });
            if (translateRes.ok) {
              const tData = await translateRes.json();
              translatedParts.push(tData.reply || transChunks[tc]);
              if (!tData.reply) transFallbacks++;
            } else { translatedParts.push(transChunks[tc]); transFallbacks++; }
          } catch (err) { if (isAbort(err)) throw err; translatedParts.push(transChunks[tc]); transFallbacks++; }
        }

        finalScript = translatedParts.join("\n\n");
        setScript(finalScript);
        // Surface translation fallbacks alongside any rewrite fallbacks.
        if (transFallbacks > 0) setScriptDegraded(prev => prev + transFallbacks);
        console.log(`Script translated to Hindi: ${finalScript.split(/\s+/).length} words`);
        logAI("script", `Script translated to Hindi (${finalScript.split(/\s+/).length} words, ${transChunks.length} chunks)`, textConfig.provider, textConfig.model);
      }
    }

    // Save after script
    saveCurrentState(finalScript, "done", "pending", null, "pending", [], "pending", voice);

    // ── STEP 1.6: CHARACTER SHEET — persistent per novel name ──
    // Check localStorage first — if same novel name, reuse the saved character designs
    const charSheetKey = `ss_characters_${novelName.trim().toLowerCase().replace(/\s+/g, "_")}`;
    let characterRef = characterRefStore.current || "";

    // Try loading from localStorage (same novel = same characters across chapters)
    if (!characterRef && novelName.trim()) {
      try {
        const saved = localStorage.getItem(charSheetKey);
        if (saved) {
          characterRef = saved;
          characterRefStore.current = characterRef;
          console.log(`Character sheet loaded from storage for "${novelName}"`);
          logInfo("character", `Loaded saved character designs for "${novelName}"`);
        }
      } catch {}
    }

    // If still no character ref, generate new one
    if (!characterRef) {
      const config = getScriptConfig(selectedTextModel);
      if (config) {
        console.log("Generating new character sheet...");
        try {
          const res = await fetch("/api/novel", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "character-sheet", config, script: finalScript }),
            signal,
          });
          if (res.ok) {
            const data = await res.json();
            if (data.characters && Array.isArray(data.characters)) {
              characterRef = data.characters.map((c: { name: string; prompt: string }) => `${c.name}: ${c.prompt}`).join("\n");
              characterRefStore.current = characterRef;
              // Save to localStorage keyed by novel name — persists across chapters
              try { localStorage.setItem(charSheetKey, characterRef); } catch {}
              console.log(`Character sheet: ${data.characters.length} characters — saved for "${novelName}"`);
              logAI("character", `${data.characters.length} characters designed & saved for "${novelName}"`, config.provider, config.model);
              data.characters.forEach((c: { name: string; prompt: string }) => { console.log(`  - ${c.name}: ${c.prompt.slice(0, 80)}...`); logInfo("character", `${c.name}: ${c.prompt.slice(0, 100)}`); });
            }
          }
        } catch (err) { if (isAbort(err)) throw err; console.log("Character sheet generation failed — continuing without"); logError("character", "Character sheet generation failed — continuing without character consistency"); }
      }
    }

    // ── Audio chunker (splits by sentences for audio only) ──
    const splitForAudio = (text: string, maxWords: number = 2000): string[] => {
      const allWords = text.split(/\s+/);
      if (allWords.length <= maxWords) return [text];
      let parts = text.split(/\n\n/).filter(p => p.trim());
      if (parts.length <= 1) parts = text.split(/\n/).filter(p => p.trim());
      if (parts.length <= 1) parts = text.split(/(?<=[।.!?])\s+/).filter(p => p.trim());
      if (parts.length <= 1) { const c: string[] = []; for (let i = 0; i < allWords.length; i += maxWords) c.push(allWords.slice(i, i + maxWords).join(" ")); return c; }
      const chunks: string[] = []; let cur = "";
      for (const p of parts) { const c = cur ? cur + "\n\n" + p : p; if (c.split(/\s+/).length > maxWords && cur.trim()) { chunks.push(cur.trim()); cur = p; } else { cur = c; } }
      if (cur.trim()) chunks.push(cur.trim());
      return chunks;
    };

    // ══════════════════════════════════════════════════════════════
    //  HYBRID: Client rough-split (FREE) + AI smart scene breaks (CHEAP)
    // ══════════════════════════════════════════════════════════════

    // ── STEP 2: PANELS ──
    let panelResult: Panel[] | null = null as Panel[] | null;
    {
      setPanelStatus("running");
      const config = getScriptConfig(selectedTextModel);

      try {
        const totalWords = finalScript.split(/\s+/).length;
        const allPanels: Panel[] = [];
        let sceneFallbackChunks = 0;

        if (config) {
          // ── HYBRID APPROACH ──
          // Step A: Client-side rough split into ~3000 word chunks (FREE)
          const chunks = roughSplitIntoChunks(finalScript, 1000);
          console.log(`Hybrid split: ${totalWords} words → ${chunks.length} chunks (FREE) → AI scene detection`);

          // Step B: For each chunk, AI finds natural scene breaks (CHEAP — ~3000 words per call)
          for (let c = 0; c < chunks.length; c++) {
            try {
              console.log(`AI scene break: chunk ${c + 1}/${chunks.length} (${chunks[c].split(/\s+/).length} words)`);
              const res = await fetch("/api/novel", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "smart-scene-break", config,
                  script: chunks[c],
                  chunkIndex: c + 1, totalChunks: chunks.length,
                  language: primaryLanguage,
                }),
                signal,
              });

              if (res.ok) {
                const data = await res.json();
                if (data.scenes && Array.isArray(data.scenes)) {
                  for (const scene of data.scenes) {
                    allPanels.push({
                      panel: allPanels.length + 1,
                      narration: scene.narration || "",
                      imagePrompt: `Anime art style, 16:9 cinematic widescreen illustration. ${scene.imageDescription || "Scene from the story."}`,
                      imageStatus: "pending" as const, audioStatus: "pending" as const,
                    });
                  }
                  setPanels([...allPanels]);
                  addTextUsage(config.model, estimateTokens(chunks[c]), estimateTokens(JSON.stringify(data.scenes)));
                }
              } else {
                // If AI fails for this chunk, use client-side fallback for just this chunk
                console.warn(`AI failed for chunk ${c + 1}, using fallback`);
                sceneFallbackChunks++;
                const fallbackWPC = primaryLanguage === "hindi" ? 35 : 70; // Hindi needs tighter panels
                const fallbackScenes = fallbackSplitIntoScenes(chunks[c], fallbackWPC);
                for (const fs of fallbackScenes) {
                  allPanels.push({
                    panel: allPanels.length + 1,
                    narration: fs.narration,
                    imagePrompt: `Anime art style, 16:9 cinematic widescreen illustration. A scene from the story.`,
                    imageStatus: "pending" as const, audioStatus: "pending" as const,
                  });
                }
                setPanels([...allPanels]);
              }
            } catch (err) {
              if (isAbort(err)) throw err;
              // Fallback for this chunk
              sceneFallbackChunks++;
              const fallbackWPC = primaryLanguage === "hindi" ? 35 : 70;
              const fallbackScenes = fallbackSplitIntoScenes(chunks[c], fallbackWPC);
              for (const fs of fallbackScenes) {
                allPanels.push({
                  panel: allPanels.length + 1,
                  narration: fs.narration,
                  imagePrompt: `Anime art style, 16:9 cinematic widescreen illustration. A scene from the story.`,
                  imageStatus: "pending" as const, audioStatus: "pending" as const,
                });
              }
              setPanels([...allPanels]);
            }
          }
          setPanelsDegraded(sceneFallbackChunks);
        } else {
          // No AI key — pure client-side fallback (FREE but dumber scene breaks)
          const fallbackWPC = primaryLanguage === "hindi" ? 35 : 70;
          console.log(`No AI key — pure client-side split (${totalWords} words, ${fallbackWPC} wpc)`);
          const fallbackScenes = fallbackSplitIntoScenes(finalScript, fallbackWPC);
          for (const fs of fallbackScenes) {
            allPanels.push({
              panel: allPanels.length + 1,
              narration: fs.narration,
              imagePrompt: `Anime art style, 16:9 cinematic widescreen illustration. A scene from the story.`,
              imageStatus: "pending" as const, audioStatus: "pending" as const,
            });
          }
          setPanels([...allPanels]);
        }

        if (allPanels.length > 0) {
          setPanelStatus("done");
          panelResult = allPanels;
        } else {
          setError("No scenes could be created.");
          setPanelStatus("error");
        }
      } catch (err: unknown) {
        if (isAbort(err)) throw err;
        setError(`Scene error: ${err instanceof Error ? err.message : "Unknown"}`);
        setPanelStatus("error");
      }
    }

    // Save after panels
    if (panelResult) {
      savePipeline({ novelName, style, script: finalScript, scriptStatus: "done", audioStatus: "pending", audioBase64: null, audioMime: "audio/mpeg", panelStatus: "done", panels: panelResult, imageStatus: "pending", voiceInfo: voice });
    }

    // ═══════════════════════════════════════════════════════
    //  STEP 3+4: PANEL BY PANEL — Audio then Image for each
    // ═══════════════════════════════════════════════════════
    if (panelResult && panelResult.length > 0) {
      const audioKey = getApiKey(selectedAudioProvider);
      const imgKey = getImageApiKey(selectedImageModel);
      const imgProvider = getImageProvider(selectedImageModel);

      logInfo("system", `Pipeline Step 3+4: ${panelResult.length} panels — image:${selectedImageModel}, audio:${selectedAudioProvider}/${selectedAudioVoice}`);
      console.log(`=== PIPELINE STEP 3+4 ===`);
      console.log(`Image model: ${selectedImageModel}, provider: ${imgProvider}`);
      console.log(`Audio: ${selectedAudioProvider}/${selectedAudioVoice}`);
      console.log(`Audio provider: ${voice.provider}`);
      console.log(`Panels: ${panelResult.length}`);
      console.log(`Character ref: ${characterRef ? "YES (" + characterRef.length + " chars)" : "NONE"}`);

      setAudioStatus("running");
      setImageStatus("running");
      setImagesGenerated(0);
      audioBlobsRef.current = new Array(panelResult.length).fill(null);

      console.log(`Panel-by-panel: ${panelResult.length} panels — audio + image for each`);

      for (let i = 0; i < panelResult.length; i++) {
        console.log(`Panel ${i+1}/${panelResult.length}: ${panelResult[i].narration.split(/\s+/).length} words`);

        // ── 3A: Generate AUDIO for this panel (auto-fallback through voice presets) ──
        if (audioKey && panelResult[i].audioStatus !== "done") {
          setPanels(prev => prev.map((p, idx) => idx === i ? { ...p, audioStatus: "generating" as const } : p));

          let audioSuccess = false;
          const audioChain = getAudioFallbackChain(selectedAudioProvider, selectedAudioVoice);

          for (let ac = 0; ac < audioChain.length && !audioSuccess; ac++) {
            const { provider: tryProvider, voice: tryVoice, apiKey: tryKey } = audioChain[ac];
            try {
              if (ac > 0) console.log(`Panel ${i+1} audio FALLBACK → ${tryProvider}/${tryVoice}`);
              else console.log(`Panel ${i+1} audio: ${tryProvider}/${tryVoice}`);

              const res = await fetch("/api/audio", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ script: panelResult[i].narration, voice: tryVoice, provider: tryProvider, apiKey: tryKey }),
                signal,
              });
              if (res.ok) {
                const blob = await res.blob();
                if (blob.size > 0) {
                  audioBlobsRef.current[i] = blob;
                  panelResult[i] = { ...panelResult[i], audioUrl: URL.createObjectURL(blob), audioStatus: "done" };
                  audioSuccess = true;
                  console.log(`Panel ${i+1} audio OK: ${(blob.size/1024).toFixed(0)}KB${ac > 0 ? ` (fallback ${tryProvider}/${tryVoice})` : ""}`);
                  const panelChars = panelResult[i].narration.length;
                  const ttsCost = (panelChars / 1000000) * 15;
                  logAI("audio", `Panel ${i+1} audio${ac > 0 ? ` (fallback → ${tryVoice})` : ""}`, tryProvider, `${tryProvider === "openai" ? "gpt-4o-mini-tts" : "gemini-tts"} / ${tryVoice}`, panelChars, 0, ttsCost);
                }
              } else {
                const e = await res.json().catch(() => ({}));
                const errMsg = e.error || `HTTP ${res.status}`;
                console.error(`Panel ${i+1} audio failed (${tryProvider}/${tryVoice}): ${errMsg}`);
                // If rate limit, try next in chain
                if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) {
                  logError("audio", `Panel ${i+1} audio rate limited on ${tryVoice}, trying fallback...`, errMsg, tryProvider, tryVoice);
                  continue;
                }
                logError("audio", `Panel ${i+1} audio failed`, errMsg, tryProvider, tryVoice);
              }
            } catch (err) {
              if (isAbort(err)) throw err;
              const errMsg = err instanceof Error ? err.message : "Network error";
              console.error(`Panel ${i+1} audio error (${tryProvider}/${tryVoice}):`, errMsg);
              if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) continue;
              logError("audio", `Panel ${i+1} audio error`, errMsg, tryProvider, tryVoice);
            }
          }

          if (!audioSuccess) panelResult[i] = { ...panelResult[i], audioStatus: "error" };

          // Delay between panels
          if (i < panelResult.length - 1) await new Promise(r => setTimeout(r, 1000));
        }

        // ── 3B: Use Claude/AI to enhance image prompt — with character registry ──
        if (imgKey && panelResult[i].imageStatus !== "done") {
          let finalImagePrompt = panelResult[i].imagePrompt;
          const textConfig = getScriptConfig(selectedTextModel);
          if (textConfig) {
            try {
              const enhanceRes = await fetch("/api/novel", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "image-prompt", config: textConfig, narration: panelResult[i].narration.slice(0, 800), sceneNumber: i+1, totalScenes: panelResult.length, characterRef }),
                signal,
              });
              if (enhanceRes.ok) {
                const eData = await enhanceRes.json();
                if (eData.imagePrompt && eData.imagePrompt.length > 50) {
                  finalImagePrompt = eData.imagePrompt;
                  panelResult[i] = { ...panelResult[i], imagePrompt: finalImagePrompt };
                }
                // Save new character descriptions to the registry for future panels
                if (eData.newCharacters && eData.newCharacters.trim()) {
                  const newChars = eData.newCharacters.trim().split("\n").filter((l: string) => l.trim());
                  characterRef = characterRef + "\n" + eData.newCharacters.trim();
                  characterRefStore.current = characterRef;
                  console.log(`Panel ${i+1}: New characters added to registry: ${newChars.length} character(s)`);
                  for (const nc of newChars) { logInfo("character", `Panel ${i+1} — New character saved: ${nc.slice(0, 120)}`); }
                  logInfo("character", `Character registry updated: ${newChars.length} new character(s) added at panel ${i+1}`);
                  // Also save to localStorage so they persist across chapters
                  const charSheetKey = `ss_characters_${novelName.trim().toLowerCase().replace(/\s+/g, "_")}`;
                  try { localStorage.setItem(charSheetKey, characterRef); } catch {}
                }
              }
            } catch (err) { if (isAbort(err)) throw err; }
          }

          setPanels(prev => prev.map((p, idx) => idx === i ? { ...p, ...panelResult![i], imageStatus: "generating" as const } : p));
          try {
            const res = await fetch("/api/novel/image", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                prompt: finalImagePrompt, provider: imgProvider, apiKey: imgKey, model: selectedImageModel,
                geminiKey: getApiKey("gemini") || undefined, openaiKey: getApiKey("openai") || undefined,
              }),
              signal,
            });
            if (res.ok) {
              const data = await res.json();
              const usedModel = data.usedModel || selectedImageModel;
              const usedProvider = data.usedProvider || imgProvider;
              panelResult[i] = { ...panelResult[i], imageUrl: data.imageUrl, imageStatus: "done" };
              if (data.wasFallback) console.log(`Panel ${i+1} image OK (fallback: ${usedProvider}/${usedModel})`);
              else console.log(`Panel ${i+1} image OK`);
              logAI("image", `Panel ${i+1} image generated${data.wasFallback ? ` (fallback → ${usedModel})` : ""}`, usedProvider, usedModel, 0, 0);
            } else {
              const e = await res.json().catch(() => ({}));
              const errMsg = e.error || `HTTP ${res.status}`;
              console.error(`Panel ${i+1} image FAILED: ${errMsg}`);
              logError("image", `Panel ${i+1} image failed`, errMsg, imgProvider, selectedImageModel);
              panelResult[i] = { ...panelResult[i], imageStatus: "error", imageError: errMsg };
            }
          } catch (err: unknown) {
            if (isAbort(err)) throw err;
            const errMsg = err instanceof Error ? err.message : "Network error";
            console.error(`Panel ${i+1} image ERROR: ${errMsg}`);
            logError("image", `Panel ${i+1} image error`, errMsg, imgProvider, selectedImageModel);
            panelResult[i] = { ...panelResult[i], imageStatus: "error", imageError: errMsg };
          }
        }

        // Update UI after each panel
        setPanels(prev => prev.map((p, idx) => idx === i ? panelResult![i] : p));
        setImagesGenerated(i + 1);

        // Merge all audio blobs so far for the full player
        const allBlobs = audioBlobsRef.current.filter((b): b is Blob => b !== null);
        if (allBlobs.length > 0) {
          const merged = new Blob(allBlobs, { type: allBlobs[0].type || "audio/mpeg" });
          setAudioUrl(URL.createObjectURL(merged));
        }

        // Save progress after each panel
        savePipeline({ novelName, style, script: finalScript, scriptStatus: "done", audioStatus: "running", audioBase64: null, audioMime: "audio/mpeg", panelStatus: "done", panels: panelResult, imageStatus: "running", voiceInfo: voice });
      }

      // Final status
      const audiosDone = panelResult.filter(p => p.audioStatus === "done").length;
      const imagesDone = panelResult.filter(p => p.imageStatus === "done").length;

      setAudioStatus(audiosDone > 0 ? "done" : "error");
      setImageStatus(imagesDone > 0 ? "done" : "pending");
      if (audiosDone > 0) addTTSUsage(finalScript.length);

      if (audiosDone < panelResult.length || imagesDone < panelResult.length) {
        setError(`Done: ${audiosDone}/${panelResult.length} audio, ${imagesDone}/${panelResult.length} images. Use Retry for failed ones.`);
      }

      savePipeline({ novelName, style, script: finalScript, scriptStatus: "done", audioStatus: audiosDone > 0 ? "done" : "error", audioBase64: null, audioMime: "audio/mpeg", panelStatus: "done", panels: panelResult, imageStatus: imagesDone > 0 ? "done" : "pending", voiceInfo: voice });
    }

    setPhase("done");
    } catch (err) {
      if (isAbort(err)) {
        // Stopped by user mid-run — reset in-flight panels to recoverable, keep partial progress, pause.
        setPanels(prev => prev.map(p => ({
          ...p,
          audioStatus: p.audioStatus === "generating" ? "pending" : p.audioStatus,
          imageStatus: p.imageStatus === "generating" ? "pending" : p.imageStatus,
        })));
        setAudioStatus(s => s === "running" ? "pending" : s);
        setImageStatus(s => s === "running" ? "pending" : s);
        const latest = loadPipeline();
        if (latest) setSavedPipelineData(latest);
        setPhase(latest ? "paused" : "input");
      } else {
        setError(err instanceof Error ? err.message : "Pipeline failed");
        setPhase("paused");
      }
    } finally {
      endRun();
    }
  }, [userScript, novelName, style, primaryLanguage, selectedTextModel, selectedImageModel, selectedAudioProvider, selectedAudioVoice]);

  // ── Continue from where it stopped ──
  const handleContinue = useCallback(() => {
    if (!savedPipelineData) return;
    setPhase("running");
    resumePipeline(savedPipelineData);
  }, [savedPipelineData, resumePipeline]);

  // ── Stop — abort all in-flight requests. Abort handlers reset state to a recoverable point. ──
  const handleStop = useCallback(() => { abortRef.current?.abort(); }, []);

  // ── Retry Script — re-run the full pipeline from the script step (Start button is also reachable). ──
  const handleRetryScript = useCallback(() => { runPipeline(); }, [runPipeline]);

  // ── Retry ONLY failed/errored audio panels — keep successful ones, with auto-fallback ──
  const retryAudio = useCallback(async () => {
    if (pipelineRunning.current) return;

    // Find panels that need audio
    const failedPanels = panels.map((p, i) => ({ ...p, idx: i })).filter(p => p.audioStatus === "error" || p.audioStatus === "pending");
    if (failedPanels.length === 0) { setAudioStatus("done"); return; }

    // Build fallback chain from selected provider + saved presets
    const audioChain = getAudioFallbackChain(selectedAudioProvider, selectedAudioVoice);
    if (audioChain.length === 0) { setAudioStatus("error"); setError("Check your API key in Settings."); return; }

    const signal = beginRun();
    setAudioStatus("running");
    setError("");

    const alreadyDone = panels.filter(p => p.audioStatus === "done").length;
    console.log(`Retry Audio: ${failedPanels.length} panels to retry (${alreadyDone} already done)`);

    try {

    // Ensure audioBlobsRef is the right size
    if (audioBlobsRef.current.length !== panels.length) {
      const newBlobs = new Array(panels.length).fill(null);
      // Preserve existing blobs
      for (let i = 0; i < Math.min(audioBlobsRef.current.length, panels.length); i++) {
        if (audioBlobsRef.current[i]) newBlobs[i] = audioBlobsRef.current[i];
      }
      audioBlobsRef.current = newBlobs;
    }

    let newSuccess = 0;

    for (const pp of failedPanels) {
      setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "generating" as const } : p));

      let success = false;

      // Try each voice in the fallback chain
      for (let ac = 0; ac < audioChain.length && !success; ac++) {
        const { provider: tryProvider, voice: tryVoice, apiKey: tryKey } = audioChain[ac];

        try {
          if (ac > 0) console.log(`Panel ${pp.idx+1} audio FALLBACK → ${tryProvider}/${tryVoice}`);
          else console.log(`Retrying panel ${pp.idx+1} audio: ${tryProvider}/${tryVoice}`);

          const res = await fetch("/api/audio", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ script: pp.narration, voice: tryVoice, provider: tryProvider, apiKey: tryKey }),
            signal,
          });

          if (res.ok) {
            const blob = await res.blob();
            if (blob.size > 0) {
              audioBlobsRef.current[pp.idx] = blob;
              newSuccess++;
              success = true;
              console.log(`Panel ${pp.idx+1} audio OK: ${(blob.size/1024).toFixed(0)}KB${ac > 0 ? ` (fallback ${tryProvider}/${tryVoice})` : ""}`);
              const panelChars = pp.narration.length;
              const ttsCost = (panelChars / 1000000) * 15;
              logAI("audio", `Retry panel ${pp.idx+1} audio OK${ac > 0 ? ` (fallback → ${tryVoice})` : ""}`, tryProvider, `${tryProvider === "openai" ? "gpt-4o-mini-tts" : "gemini-tts"} / ${tryVoice}`, panelChars, 0, ttsCost);
              setPanels(prev => {
                const u = prev.map((p, i) => i === pp.idx ? { ...p, audioUrl: URL.createObjectURL(blob), audioStatus: "done" as const } : p);
                const saved = loadPipeline(); if (saved) { saved.panels = u; savePipeline(saved); }
                return u;
              });
            }
          } else {
            const e = await res.json().catch(() => ({}));
            const errMsg = e.error || `HTTP ${res.status}`;
            // Rate limit? Try next fallback voice
            if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) {
              logError("audio", `Retry panel ${pp.idx+1} rate limited on ${tryVoice}, trying fallback...`, errMsg, tryProvider, tryVoice);
              continue;
            }
            logError("audio", `Retry panel ${pp.idx+1} audio failed`, errMsg, tryProvider, tryVoice);
          }
        } catch (err) {
          if (isAbort(err)) throw err;
          const errMsg = err instanceof Error ? err.message : "Network error";
          if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) { logError("audio", `Retry panel ${pp.idx+1} rate limited, trying fallback`, errMsg, tryProvider, tryVoice); continue; }
          logError("audio", `Retry panel ${pp.idx+1} audio error`, errMsg, tryProvider, tryVoice);
        }
      }

      if (!success) {
        setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "error" as const } : p));
      }

      // Merge all available blobs and update the full audio player
      const allBlobs = audioBlobsRef.current.filter((b): b is Blob => b !== null);
      if (allBlobs.length > 0) {
        const merged = new Blob(allBlobs, { type: allBlobs[0].type || "audio/mpeg" });
        setAudioUrl(URL.createObjectURL(merged));
      }

      // Delay between retries
      await new Promise(r => setTimeout(r, 1000));
    }

    const totalDone = panels.filter(p => p.audioStatus === "done").length + newSuccess;
    const stillFailed = panels.length - totalDone;

    if (totalDone > 0) {
      setAudioStatus("done");
      if (script) addTTSUsage(script.length);
      const saved = loadPipeline(); if (saved) { saved.audioStatus = "done"; savePipeline(saved); }
      if (stillFailed > 0) setError(`Audio: ${totalDone}/${panels.length} panels OK. ${stillFailed} still failed — retry again.`);
    } else { setAudioStatus("error"); }
    } catch (err) {
      if (isAbort(err)) {
        // Stopped — reset the panel that was mid-flight back to pending so it can be retried.
        setPanels(prev => prev.map(p => p.audioStatus === "generating" ? { ...p, audioStatus: "pending" as const } : p));
        setAudioStatus(panels.some(p => p.audioStatus === "done") ? "done" : "pending");
      } else { setAudioStatus("error"); setError(err instanceof Error ? err.message : "Audio retry failed"); }
    } finally {
      endRun();
    }
  }, [panels, selectedAudioProvider, selectedAudioVoice, script]);

  // ── Retry ONLY failed/errored images ──
  const retryImages = useCallback(async () => {
    if (pipelineRunning.current) return;
    const imgKey = getImageApiKey(selectedImageModel);
    const imgProvider = getImageProvider(selectedImageModel);
    if (!imgKey) { setError("Check your API key in Settings."); return; }

    const erroredPanels = panels.map((p, i) => ({ ...p, idx: i })).filter(p => p.imageStatus === "error" || p.imageStatus === "pending");
    if (erroredPanels.length === 0) return;

    const signal = beginRun();
    setError("");
    setImageStatus("running");
    let charRef = characterRefStore.current;

    try {
    for (const pp of erroredPanels) {
      setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "generating" as const, imageError: undefined } : p));

      // Enhance prompt with character ref — uses growing character registry
      let finalPrompt = pp.imagePrompt;
      const textConfig = getScriptConfig(selectedTextModel);
      if (textConfig && charRef) {
        try {
          const enhanceRes = await fetch("/api/novel", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "image-prompt", config: textConfig, narration: pp.narration.slice(0, 800), sceneNumber: pp.panel, totalScenes: panels.length, characterRef: charRef }),
            signal,
          });
          if (enhanceRes.ok) {
            const eData = await enhanceRes.json();
            if (eData.imagePrompt) finalPrompt = eData.imagePrompt;
            // Accumulate new characters into registry
            if (eData.newCharacters && eData.newCharacters.trim()) {
              const newChars = eData.newCharacters.trim().split("\n").filter((l: string) => l.trim());
              charRef = charRef + "\n" + eData.newCharacters.trim();
              characterRefStore.current = charRef;
              for (const nc of newChars) { logInfo("character", `Retry panel ${pp.panel} — New character saved: ${nc.slice(0, 120)}`); }
              logInfo("character", `Character registry updated: ${newChars.length} new character(s) at retry panel ${pp.panel}`);
              const charSheetKey = `ss_characters_${novelName.trim().toLowerCase().replace(/\s+/g, "_")}`;
              try { localStorage.setItem(charSheetKey, charRef); } catch {}
            }
          }
        } catch (err) { if (isAbort(err)) throw err; }
      }

      try {
        const res = await fetch("/api/novel/image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          prompt: finalPrompt, provider: imgProvider, apiKey: imgKey, model: selectedImageModel,
          geminiKey: getApiKey("gemini") || undefined, openaiKey: getApiKey("openai") || undefined,
        }), signal });
        if (res.ok) {
          const data = await res.json();
          const usedModel = data.usedModel || selectedImageModel;
          const usedProvider = data.usedProvider || imgProvider;
          logAI("image", `Retry panel ${pp.panel} image OK${data.wasFallback ? ` (fallback → ${usedModel})` : ""}`, usedProvider, usedModel, 0, 0);
          setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, imageUrl: data.imageUrl, imageStatus: "done" as const, imageError: undefined } : p); const saved = loadPipeline(); if (saved) { saved.panels = u; savePipeline(saved); } return u; });
        } else {
          const e = await res.json().catch(() => ({}));
          logError("image", `Retry panel ${pp.panel} image failed`, e.error || "Failed", imgProvider, selectedImageModel);
          setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "error" as const, imageError: e.error || "Failed" } : p));
        }
      } catch (err: unknown) {
        if (isAbort(err)) throw err;
        const msg = err instanceof Error ? err.message : "Failed";
        setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "error" as const, imageError: msg } : p));
      }
    }
    setImageStatus("done");
    const saved = loadPipeline();
    if (saved) { saved.imageStatus = "done"; saved.panels = panels; savePipeline(saved); }
    } catch (err) {
      if (isAbort(err)) {
        setPanels(prev => prev.map(p => p.imageStatus === "generating" ? { ...p, imageStatus: "pending" as const, imageError: undefined } : p));
        setImageStatus("pending");
      } else { setImageStatus("done"); setError(err instanceof Error ? err.message : "Image retry failed"); }
    } finally {
      endRun();
    }
  }, [panels, selectedImageModel, selectedTextModel, novelName]);

  // ── Regenerate / retry a SINGLE panel (audio and/or image) — works for failed and succeeded panels ──
  const regeneratePanel = useCallback(async (idx: number, what: "audio" | "image" | "both") => {
    if (pipelineRunning.current) return;
    const panel = panels[idx];
    if (!panel) return;

    const signal = beginRun();
    setBusyPanel(idx);
    setError("");

    try {
      // ── Audio ──
      if (what === "audio" || what === "both") {
        const audioChain = getAudioFallbackChain(selectedAudioProvider, selectedAudioVoice);
        if (audioChain.length === 0) { setError("Check your API key in Settings."); }
        else {
          setPanels(prev => prev.map((p, i) => i === idx ? { ...p, audioStatus: "generating" as const } : p));
          if (audioBlobsRef.current.length !== panels.length) {
            const nb = new Array(panels.length).fill(null);
            for (let i = 0; i < Math.min(audioBlobsRef.current.length, panels.length); i++) nb[i] = audioBlobsRef.current[i];
            audioBlobsRef.current = nb;
          }
          let ok = false;
          for (let ac = 0; ac < audioChain.length && !ok; ac++) {
            const { provider: tryP, voice: tryV, apiKey: tryK } = audioChain[ac];
            try {
              const res = await fetch("/api/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ script: panel.narration, voice: tryV, provider: tryP, apiKey: tryK }), signal });
              if (res.ok) {
                const blob = await res.blob();
                if (blob.size > 0) {
                  audioBlobsRef.current[idx] = blob; ok = true;
                  setPanels(prev => { const u = prev.map((p, i) => i === idx ? { ...p, audioUrl: URL.createObjectURL(blob), audioStatus: "done" as const } : p); const sv = loadPipeline(); if (sv) { sv.panels = u; savePipeline(sv); } return u; });
                }
              } else {
                const e = await res.json().catch(() => ({}));
                if (isAudioRateLimitError(e.error || "") && ac < audioChain.length - 1) continue;
              }
            } catch (err) { if (isAbort(err)) throw err; const m = err instanceof Error ? err.message : ""; if (isAudioRateLimitError(m) && ac < audioChain.length - 1) continue; }
          }
          if (!ok) setPanels(prev => prev.map((p, i) => i === idx ? { ...p, audioStatus: "error" as const } : p));
          // Re-merge the full-narration player from all available blobs.
          const allBlobs = audioBlobsRef.current.filter((b): b is Blob => b !== null);
          if (allBlobs.length > 0) setAudioUrl(URL.createObjectURL(new Blob(allBlobs, { type: allBlobs[0].type || "audio/mpeg" })));
        }
      }

      // ── Image ──
      if (what === "image" || what === "both") {
        const imgKey = getImageApiKey(selectedImageModel);
        const imgProvider = getImageProvider(selectedImageModel);
        if (!imgKey) { setError("Check your API key in Settings."); }
        else {
          setPanels(prev => prev.map((p, i) => i === idx ? { ...p, imageStatus: "generating" as const, imageError: undefined } : p));
          let finalPrompt = panel.imagePrompt;
          const textConfig = getScriptConfig(selectedTextModel);
          const charRef = characterRefStore.current;
          if (textConfig && charRef) {
            try {
              const enhanceRes = await fetch("/api/novel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "image-prompt", config: textConfig, narration: panel.narration.slice(0, 800), sceneNumber: panel.panel, totalScenes: panels.length, characterRef: charRef }), signal });
              if (enhanceRes.ok) { const eData = await enhanceRes.json(); if (eData.imagePrompt) finalPrompt = eData.imagePrompt; }
            } catch (err) { if (isAbort(err)) throw err; }
          }
          try {
            const res = await fetch("/api/novel/image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: finalPrompt, provider: imgProvider, apiKey: imgKey, model: selectedImageModel, geminiKey: getApiKey("gemini") || undefined, openaiKey: getApiKey("openai") || undefined }), signal });
            if (res.ok) {
              const data = await res.json();
              setPanels(prev => { const u = prev.map((p, i) => i === idx ? { ...p, imageUrl: data.imageUrl, imageStatus: "done" as const, imageError: undefined } : p); const sv = loadPipeline(); if (sv) { sv.panels = u; savePipeline(sv); } return u; });
            } else {
              const e = await res.json().catch(() => ({}));
              setPanels(prev => prev.map((p, i) => i === idx ? { ...p, imageStatus: "error" as const, imageError: e.error || "Failed" } : p));
            }
          } catch (err: unknown) { if (isAbort(err)) throw err; const m = err instanceof Error ? err.message : "Failed"; setPanels(prev => prev.map((p, i) => i === idx ? { ...p, imageStatus: "error" as const, imageError: m } : p)); }
        }
      }
    } catch (err) {
      if (isAbort(err)) {
        // Reset just this panel back to a recoverable state.
        setPanels(prev => prev.map((p, i) => i === idx ? {
          ...p,
          audioStatus: p.audioStatus === "generating" ? "pending" : p.audioStatus,
          imageStatus: p.imageStatus === "generating" ? "pending" : p.imageStatus,
        } : p));
      }
    } finally {
      setBusyPanel(null);
      endRun();
    }
  }, [panels, selectedAudioProvider, selectedAudioVoice, selectedImageModel, selectedTextModel]);

  // ── New project ──
  const handleNewProject = () => {
    if (pipelineRunning.current) return; // don't discard a run mid-flight — Stop first
    clearPipeline(); setPhase("input"); setScript(""); setPanels([]); setAudioUrl(null); setScriptStatus("pending"); setAudioStatus("pending"); setPanelStatus("pending"); setImageStatus("pending"); setError(""); setImagesGenerated(0); setScriptDegraded(0); setPanelsDegraded(0); setMediaLost(0); setSecondLangPanels([]); setSecondLangStatus("idle"); setSecondLangProgress(0);
  };

  // ── Generate second language version — translate + generate audio, reuse images ──
  // Auto-detect actual content language from panels (don't trust primaryLanguage — it may be stale)
  function detectPanelLanguage(): "english" | "hindi" {
    if (panels.length === 0) return "english";
    // Check first 5 panels for Devanagari characters
    const sample = panels.slice(0, 5).map(p => p.narration).join(" ");
    const devanagariCount = (sample.match(/[\u0900-\u097F]/g) || []).length;
    // If more than 20% of characters are Devanagari, content is Hindi
    return devanagariCount > sample.length * 0.15 ? "hindi" : "english";
  }

  const actualContentLang = panels.length > 0 ? detectPanelLanguage() : primaryLanguage;
  const secondLanguage = actualContentLang === "english" ? "Hindi" : "English";

  // `retryOnly` = true regenerates only the errored second-language panels, preserving the rest.
  const generateSecondLang = useCallback(async (retryOnly = false) => {
    if (pipelineRunning.current || panels.length === 0) return;

    // Detect actual content language from panels, not from state
    const contentLang = detectPanelLanguage();
    const targetLang = contentLang === "english" ? "Hindi" : "English";
    const isTargetHindi = targetLang === "Hindi";

    const textConfig = getScriptConfig(selectedTextModel);
    const audioChain = getAudioFallbackChain(selectedAudioProvider, selectedAudioVoice);

    if (!textConfig) { setError("Check your API key in Settings."); return; }

    // Seed working set: full run starts fresh; retry keeps existing panels and only redoes errored ones.
    const working: Panel[] = retryOnly && secondLangPanels.length === panels.length
      ? secondLangPanels.map(p => ({ ...p }))
      : panels.map((p, i) => ({ panel: i + 1, narration: "", imagePrompt: p.imagePrompt, imageUrl: p.imageUrl, imageStatus: p.imageStatus, audioUrl: undefined, audioStatus: "pending" as const }));
    const targets = retryOnly
      ? working.map((p, i) => i).filter(i => working[i].audioStatus === "error" || !working[i].narration)
      : working.map((_, i) => i);
    if (targets.length === 0) { setSecondLangStatus("done"); return; }

    const signal = beginRun();
    setSecondLangRunning(true);
    setSecondLangStatus("running");
    setSecondLangProgress(0);
    setSecondLangPanels([...working]);
    setError("");

    logInfo("system", `Second language ${retryOnly ? "retry" : "generation"} started: ${contentLang} → ${targetLang} (${targets.length} panels)`);

    // Translation prompt — use simple Hindi when translating TO Hindi
    const translationSystemPrompt = isTargetHindi
      ? "You are a translator. Translate the following text to simple, everyday spoken Hindi (the kind people use in normal conversation). Output ONLY the Hindi translation.\n\nHINDI STYLE RULES:\n- Use SIMPLE conversational Hindi that everyone understands. Like how friends talk to each other.\n- Do NOT use Shudh Hindi, Sanskrit-heavy words, or complex literary Hindi.\n- Use common Hinglish words where natural (e.g., 'power' instead of 'shakti', 'attack' instead of 'aakraman', 'fight' instead of 'yuddh').\n- Keep character names in English/original language.\n- Keep the same dramatic tone and emotion.\n- Do NOT add labels, notes, or explanations.\n- Translate EVERY sentence. Do not skip anything.\n- Write Hindi in Devanagari script.\n- Do NOT add ellipsis (...), dashes, or [pause] markers."
      : "You are a translator. Translate the following text to English. Output ONLY the English translation, nothing else. No labels, no headers. Keep the same dramatic tone and emotion. Keep character names as-is. Translate EVERY sentence.";

    try {
      let processed = 0;
      for (const i of targets) {
        const panel = panels[i];
        setSecondLangPanels(prev => prev.map((p, j) => j === i ? { ...p, audioStatus: "generating" as const } : p));

        // Translate narration (reuse prior translation on retry if present)
        let translatedNarration = working[i].narration || panel.narration;
        try {
          const translateRes = await fetch("/api/research", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: [
                { role: "system", content: translationSystemPrompt },
                { role: "user", content: panel.narration },
              ],
              provider: textConfig.provider, apiKey: textConfig.apiKey, model: textConfig.model,
            }),
            signal,
          });
          if (translateRes.ok) {
            const tData = await translateRes.json();
            if (tData.reply) { translatedNarration = tData.reply; logAI("script", `Panel ${i+1} translated to ${targetLang}`, textConfig.provider, textConfig.model); }
          } else { logError("script", `Panel ${i+1} translation to ${targetLang} failed`, "API error", textConfig.provider, textConfig.model); }
        } catch (err) { if (isAbort(err)) throw err; logError("script", `Panel ${i+1} translation error`, "Network error"); }

        // Generate audio in target language — with fallback chain
        let translatedAudioUrl: string | undefined;
        let translatedAudioStatus: "pending" | "generating" | "done" | "error" = "error";

        for (let ac = 0; ac < audioChain.length; ac++) {
          const { provider: tryP, voice: tryV, apiKey: tryK } = audioChain[ac];
          try {
            const audioRes = await fetch("/api/audio", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ script: translatedNarration, voice: tryV, provider: tryP, apiKey: tryK }),
              signal,
            });
            if (audioRes.ok) {
              const blob = await audioRes.blob();
              if (blob.size > 0) {
                translatedAudioUrl = URL.createObjectURL(blob);
                translatedAudioStatus = "done";
                const panelChars = translatedNarration.length;
                logAI("audio", `${targetLang} panel ${i+1} audio OK${ac > 0 ? ` (fallback → ${tryV})` : ""}`, tryP, `${tryP === "openai" ? "gpt-4o-mini-tts" : "gemini-tts"} / ${tryV}`, panelChars, 0, (panelChars / 1000000) * 15);
                break; // Success — stop trying
              }
            } else {
              const e = await audioRes.json().catch(() => ({}));
              if (isAudioRateLimitError(e.error || "") && ac < audioChain.length - 1) { logError("audio", `${targetLang} panel ${i+1} rate limited on ${tryV}, fallback...`, e.error || "", tryP, tryV); continue; }
              logError("audio", `${targetLang} panel ${i+1} audio failed`, e.error || "Failed", tryP, tryV);
              translatedAudioStatus = "error";
            }
          } catch (err) {
            if (isAbort(err)) throw err;
            const errMsg = err instanceof Error ? err.message : "";
            if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) { logError("audio", `${targetLang} panel ${i+1} rate limited, fallback...`, errMsg, tryP, tryV); continue; }
            logError("audio", `${targetLang} panel ${i+1} audio error`, errMsg, tryP, tryV);
            translatedAudioStatus = "error";
          }
        }

        working[i] = {
          panel: i + 1,
          narration: translatedNarration,
          imagePrompt: panel.imagePrompt,
          imageUrl: panel.imageUrl,
          imageStatus: panel.imageStatus,
          audioUrl: translatedAudioUrl,
          audioStatus: translatedAudioStatus,
        };
        setSecondLangPanels([...working]);
        processed++;
        setSecondLangProgress(processed);

        // Delay to avoid rate limit
        await new Promise(r => setTimeout(r, 1000));
      }

      const doneAudios = working.filter(r => r.audioStatus === "done").length;
      const failedAudios = working.filter(r => r.audioStatus === "error").length;
      logInfo("system", `Second language (${targetLang}) complete: ${working.length} panels translated, ${doneAudios} audio OK, ${failedAudios} audio failed`);
      setSecondLangStatus("done");
    } catch (err) {
      if (isAbort(err)) {
        // Stopped — reset the in-flight panel to error so it can be retried, keep finished ones.
        setSecondLangPanels(prev => prev.map(p => p.audioStatus === "generating" ? { ...p, audioStatus: "error" as const } : p));
        setSecondLangStatus("done");
      } else { setError(err instanceof Error ? err.message : "Translation failed"); setSecondLangStatus("done"); }
    } finally {
      setSecondLangRunning(false);
      endRun();
    }
  }, [panels, secondLangPanels, selectedTextModel, primaryLanguage, selectedAudioProvider, selectedAudioVoice]);

  const toggleAudio = () => { if (!audioRef.current) return; if (audioPlaying) audioRef.current.pause(); else audioRef.current.play(); setAudioPlaying(!audioPlaying); };
  // Derive a correct extension from the actual blob MIME (Gemini = WAV, OpenAI = MP3), with provider fallback.
  const extFromMime = (mime: string | undefined): string | null => {
    if (!mime) return null;
    if (mime.includes("wav")) return "wav";
    if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
    if (mime.includes("ogg")) return "ogg";
    if (mime.includes("aac")) return "aac";
    return null;
  };
  const panelAudioExt = (idx: number): string => extFromMime(audioBlobsRef.current[idx]?.type) || (voiceInfo.provider === "gemini" ? "wav" : "mp3");
  const downloadAudio = () => { if (!audioUrl) return; const ext = extFromMime(audioBlobsRef.current.find((b): b is Blob => b !== null)?.type) || (voiceInfo.provider === "gemini" ? "wav" : "mp3"); const a = document.createElement("a"); a.href = audioUrl; a.download = `rekvon-novel-${Date.now()}.${ext}`; a.click(); };
  // Copy / download the rewritten script.
  const copyScript = async () => {
    try { await navigator.clipboard.writeText(script); setScriptCopied(true); setTimeout(() => setScriptCopied(false), 1800); } catch { /* clipboard blocked */ }
  };
  const downloadScript = () => {
    const blob = new Blob([script], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(novelName.trim() || "rekvon-script").toLowerCase().replace(/\s+/g, "-")}-script.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const StatusIcon = ({ s }: { s: string }) => {
    if (s === "done") return <Check className="w-4 h-4 text-success" />;
    if (s === "running") return <Loader2 className="w-4 h-4 text-red animate-spin" />;
    if (s === "error") return <AlertCircle className="w-4 h-4 text-danger" />;
    return <div className="w-4 h-4 rounded-sm border border-line-2" />;
  };

  const anyKey = hasKeys.openai || hasKeys.anthropic || hasKeys.gemini;
  const canStart = anyKey && userScript.trim().length > 0 && novelName.trim().length > 0;
  const totalPanels = panels.length;
  const successImages = panels.filter(p => p.imageStatus === "done").length;
  const erroredImages = panels.filter(p => p.imageStatus === "error").length;
  const doneImages = successImages + erroredImages;
  const successAudios = panels.filter(p => p.audioStatus === "done").length;
  const erroredAudios = panels.filter(p => p.audioStatus === "error").length;

  // Progress weights: Script=5%, Panels=15%, Audio=20%, Images=60%
  const overallProgress = (() => {
    let pct = 0;
    if (scriptStatus === "done") pct += 5; else if (scriptStatus === "running") pct += 2;
    if (panelStatus === "done") pct += 15; else if (panelStatus === "running") pct += 5;
    if (audioStatus === "done") pct += 20; else if (audioStatus === "running") pct += 8;
    if (totalPanels > 0) pct += (doneImages / totalPanels) * 60;
    else if (imageStatus === "done") pct += 60;
    return Math.round(Math.min(pct, 100));
  })();

  return (
    <div className="min-h-screen flex flex-col bg-ink">
      <Header />
      {audioUrl && <audio ref={audioRef} src={audioUrl} onEnded={() => setAudioPlaying(false)} onPause={() => setAudioPlaying(false)} onPlay={() => setAudioPlaying(true)} />}

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <BackHome className="mb-8" />

        <div className="flex items-start justify-between gap-4 mb-10">
          <div>
            <p className="kicker kicker-red mb-3">Studio · YouTube</p>
            <h1 className="display text-[clamp(1.9rem,4.5vw,3rem)] text-bone flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-line text-red"><Film className="w-5 h-5" /></span>
              YouTube Creator
            </h1>
            <p className="text-sm text-bone-dim mt-4 max-w-xl leading-relaxed">Paste raw novel chapters. REKVON rewrites them into retention-built YouTube narration, then voices and illustrates every scene.</p>
          </div>
          {phase !== "input" && (
            <div className="flex items-center gap-2 shrink-0">
              {running && (
                <RunStopButton running={true} onRun={() => {}} onStop={handleStop} runningLabel="Stop" className="!px-4 !py-2 text-xs" />
              )}
              <button onClick={handleNewProject} disabled={running} title={running ? "Stop the current run first" : undefined} className="kicker text-bone-dim hover:text-bone hover:border-bone border border-line-2 px-4 py-2 rounded-sm transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-bone-dim disabled:hover:border-line-2">New Project</button>
            </div>
          )}
        </div>

        {/* ═══════ INPUT ═══════ */}
        {phase === "input" && (
          <div className="space-y-4 max-w-2xl mx-auto">
            {/* Model Selection */}
            <div className="rounded-sm panel p-5">
              <div className="flex items-center gap-2.5 mb-4"><span className="flex h-7 w-7 items-center justify-center border border-line text-red"><Cpu className="w-3.5 h-3.5" /></span><h3 className="kicker">AI Models</h3></div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {/* Text AI Model */}
                <div>
                  <label className="kicker block mb-2 !text-[0.625rem]">Script &amp; Panels</label>
                  <select value={selectedTextModel} onChange={e => setSelectedTextModel(e.target.value)}
                    aria-label="Script and panels AI model"
                    className="field !text-xs !py-2">
                    {TEXT_MODELS.filter(m => getApiKey(m.provider as "openai"|"anthropic"|"gemini"|"groq")).map(m => (
                      <option key={m.id} value={m.id}>{m.label} {m.tier === "best" ? "(Best)" : m.tier === "fast" ? "(Fast)" : ""}</option>
                    ))}
                    {TEXT_MODELS.filter(m => getApiKey(m.provider as "openai"|"anthropic"|"gemini"|"groq")).length === 0 && (
                      <option disabled>No API keys — add in Settings</option>
                    )}
                  </select>
                </div>
                {/* Image Model */}
                <div>
                  <label className="kicker block mb-2 !text-[0.625rem]">Image Generation</label>
                  <select value={selectedImageModel} onChange={e => setSelectedImageModel(e.target.value)}
                    aria-label="Image generation model"
                    className="field !text-xs !py-2">
                    {IMAGE_MODELS.filter(m => getApiKey(m.provider as "openai"|"gemini")).map(m => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>
                {/* Audio Provider */}
                <div>
                  <label className="kicker block mb-2 !text-[0.625rem]">Audio</label>
                  <select value={selectedAudioProvider} onChange={e => { setSelectedAudioProvider(e.target.value as "openai" | "gemini"); setSelectedAudioVoice(e.target.value === "openai" ? "cedar" : "Kore"); }}
                    aria-label="Audio provider"
                    className="field !text-xs !py-2 mb-1.5">
                    {getApiKey("openai") && <option value="openai">OpenAI TTS</option>}
                    {getApiKey("gemini") && <option value="gemini">Gemini TTS</option>}
                  </select>
                  <select value={selectedAudioVoice} onChange={e => setSelectedAudioVoice(e.target.value)}
                    aria-label="Audio voice"
                    className="field !text-xs !py-2">
                    {selectedAudioProvider === "openai" && OPENAI_VOICES.map(v => <option key={v.value} value={v.value}>{v.label} ({v.description})</option>)}
                    {selectedAudioProvider === "gemini" && GEMINI_VOICES.map(v => <option key={v.value} value={v.value}>{v.label} ({v.description})</option>)}
                  </select>
                </div>
              </div>
              {!anyKey && <Link href="/settings" className="link-underline flex items-center gap-1.5 mt-4 text-xs text-red font-medium"><KeyRound className="w-3.5 h-3.5" /> Add API keys in Settings</Link>}
            </div>

            <div className="rounded-sm panel p-5 space-y-5">
              <div className="flex items-center gap-2.5 mb-1"><span className="flex h-7 w-7 items-center justify-center border border-line text-red"><Film className="w-3.5 h-3.5" /></span><h3 className="kicker">Novel / Story</h3></div>
              <div><label className="kicker block mb-2 !text-[0.625rem]">Novel / Story Name</label><input type="text" value={novelName} onChange={e => setNovelName(e.target.value)} placeholder="e.g., Solo Leveling, Naruto, Attack on Titan..." aria-label="Novel or story name" className="field" /></div>

              <div>
                <label className="kicker block mb-2 !text-[0.625rem]">Create first in</label>
                <div className="flex gap-2">
                  <button onClick={() => setPrimaryLanguage("english")} className={`flex-1 px-3 py-2 rounded-sm text-sm font-medium border transition-colors ${primaryLanguage === "english" ? "bg-red/10 text-red border-red" : "border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                    English
                  </button>
                  <button onClick={() => setPrimaryLanguage("hindi")} className={`flex-1 px-3 py-2 rounded-sm text-sm font-medium border transition-colors ${primaryLanguage === "hindi" ? "bg-red/10 text-red border-red" : "border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                    Hindi
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="raw-script" className="kicker flex items-center gap-1.5 mb-2 !text-[0.625rem]"><Pencil className="w-3.5 h-3.5 text-red" /> Raw novel chapters <span className="text-red">(required)</span></label>
                <textarea id="raw-script" value={userScript} onChange={e => setUserScript(e.target.value)} placeholder="Paste your raw novel chapters here — REKVON rewrites them into viral narration." rows={10} className="field resize-y leading-relaxed" aria-required="true" />
              </div>
            </div>

            <div className="flex justify-center pt-2"><button onClick={runPipeline} disabled={!canStart} className="btn btn-primary !px-10 !py-4 text-sm font-bold disabled:opacity-30 disabled:cursor-not-allowed"><Sparkles className="w-5 h-5" /> Start Creating Video</button></div>
          </div>
        )}

        {/* ═══════ RUNNING / DONE ═══════ */}
        {(phase === "running" || phase === "paused" || phase === "done") && (
          <div className="space-y-5">
            {/* Overall Progress */}
            <div className="rounded-sm panel p-5">
              <div className="flex items-center justify-between mb-3"><h3 className="kicker">Overall Progress</h3><span className="display text-2xl text-bone tnum">{overallProgress}%</span></div>
              <div className="h-1.5 bg-line rounded-sm overflow-hidden mb-6"><div className="h-full bg-red rounded-sm transition-all duration-700 ease-out" style={{ width: `${overallProgress}%` }} /></div>
              <div className="space-y-3">
                {/* Step 1: Script */}
                <div className="flex items-center gap-3">
                  <StatusIcon s={scriptStatus} />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-bone">Step 1 — Script</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-bone-dim tnum">{scriptStatus === "done" ? `${script.split(/\s+/).filter(w=>w).length} words — 100%` : scriptStatus === "running" ? "Writing..." : scriptStatus === "error" ? "Failed" : "Waiting"}</span>
                        {scriptStatus === "error" && !running && (
                          <button onClick={handleRetryScript} className="inline-flex items-center gap-1 min-h-[24px] text-[11px] px-2.5 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors font-medium"><RotateCcw className="w-3 h-3" /> Retry Script</button>
                        )}
                      </div>
                    </div>
                    <div className="h-px mt-2 bg-line overflow-hidden"><div className="h-full bg-red transition-all duration-500" style={{ width: scriptStatus === "done" ? "100%" : scriptStatus === "running" ? "50%" : "0%" }} /></div>
                    {scriptStatus === "done" && scriptDegraded > 0 && (
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-danger"><AlertCircle className="w-3 h-3 shrink-0" /> {scriptDegraded} chunk{scriptDegraded > 1 ? "s" : ""} couldn&apos;t be rewritten/translated — original text was used.</p>
                    )}
                  </div>
                </div>
                {/* Step 2: Panels */}
                <div className="flex items-center gap-3"><StatusIcon s={panelStatus} /><div className="flex-1"><div className="flex items-center justify-between"><span className="text-sm font-medium text-bone">Step 2 — Panels</span><span className="text-xs text-bone-dim tnum">{panelStatus === "done" ? `${totalPanels} panels — 100%` : panelStatus === "running" ? "Splitting..." : panelStatus === "error" ? "Failed" : "Waiting"}</span></div><div className="h-px mt-2 bg-line overflow-hidden"><div className="h-full bg-red transition-all duration-500" style={{ width: panelStatus === "done" ? "100%" : panelStatus === "running" ? "40%" : "0%" }} /></div>{panelStatus === "done" && panelsDegraded > 0 && (<p className="mt-2 flex items-center gap-1.5 text-[11px] text-danger"><AlertCircle className="w-3 h-3 shrink-0" /> {panelsDegraded} chunk{panelsDegraded > 1 ? "s" : ""} used basic auto-split instead of AI scene breaks.</p>)}</div></div>
                {/* Step 3: Audio */}
                <div className="flex items-center gap-3">
                  <StatusIcon s={audioStatus} />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-bone">Step 3 — Audio</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-bone-dim tnum">
                          {totalPanels > 0 && (audioStatus === "running" || audioStatus === "done")
                            ? `${successAudios}/${totalPanels}${erroredAudios > 0 ? ` (${erroredAudios} failed)` : ""} — ${Math.round((successAudios/totalPanels)*100)}%`
                            : audioStatus === "done" && !audioUrl ? "Generated but lost — regenerate"
                            : audioStatus === "error" ? "Failed"
                            : "Waiting"}
                        </span>
                        {(audioStatus === "error" || (audioStatus === "done" && !audioUrl) || erroredAudios > 0) && !running && (
                          <button onClick={retryAudio} className="inline-flex items-center min-h-[24px] text-[11px] px-2.5 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors font-medium">
                            {erroredAudios > 0 ? `Retry ${erroredAudios} Audio` : audioUrl ? "Retry Audio" : "Generate Audio"}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-px mt-2 bg-line overflow-hidden"><div className="h-full bg-red transition-all duration-500" style={{ width: totalPanels > 0 ? `${(successAudios/totalPanels)*100}%` : audioStatus === "done" ? "100%" : "0%" }} /></div>
                  </div>
                </div>
                {/* Step 4: Images */}
                <div className="flex items-center gap-3">
                  <StatusIcon s={erroredImages > 0 ? "error" : imageStatus === "done" ? "done" : imageStatus === "running" ? "running" : "pending"} />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-bone">Step 4 — Images</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-bone-dim tnum">
                          {totalPanels > 0 ? `${successImages}/${totalPanels}${erroredImages > 0 ? ` (${erroredImages} failed)` : ""} — ${Math.round((successImages/totalPanels)*100)}%` : "Waiting"}
                        </span>
                        {erroredImages > 0 && !running && (
                          <button onClick={retryImages} className="inline-flex items-center min-h-[24px] text-[11px] px-2.5 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors font-medium">Retry {erroredImages} Failed</button>
                        )}
                      </div>
                    </div>
                    <div className="h-px mt-2 bg-line overflow-hidden"><div className="h-full bg-red transition-all duration-500" style={{ width: totalPanels > 0 ? `${(successImages/totalPanels)*100}%` : "0%" }} /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Continue Button — when paused */}
            {phase === "paused" && (
              <div className="rounded-sm border border-red bg-red/5 p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-bone">Pipeline paused</p>
                  <p className="text-xs text-bone-dim mt-1.5 leading-relaxed">
                    You left the page. Your progress is saved — pick up exactly where you left off.
                  </p>
                </div>
                <button
                  onClick={handleContinue}
                  className="btn btn-primary text-sm font-semibold shrink-0"
                >
                  <Play className="w-4 h-4" />
                  Continue
                </button>
              </div>
            )}

            {/* Media-lost-on-reload banner — blob URLs don't survive a refresh */}
            {mediaLost > 0 && phase !== "running" && (
              <div className="rounded-sm border border-danger/30 bg-danger/10 p-4 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                <div className="text-xs text-bone-dim leading-relaxed">
                  <p className="text-sm font-medium text-danger">Audio & images aren&apos;t kept after a reload</p>
                  <p className="mt-1">{mediaLost} panel{mediaLost > 1 ? "s" : ""} need regenerating. {phase === "paused" ? "Click Continue to regenerate the missing media." : "Use the Retry controls above to regenerate them."}</p>
                </div>
              </div>
            )}

            {/* Audio Player */}
            {audioUrl && (
              <div className="rounded-sm panel p-4">
                <div className="flex items-center gap-4"><button onClick={toggleAudio} aria-label={audioPlaying ? "Pause narration" : "Play narration"} className="w-11 h-11 rounded-full bg-red flex items-center justify-center text-white hover:bg-red-bright transition-colors shrink-0">{audioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}</button><div className="flex-1"><p className="text-sm font-medium text-bone">Narration Audio</p><p className="text-xs text-bone-dim">{voiceInfo.presetLabel ? `Preset: ${voiceInfo.presetLabel}` : `${voiceInfo.provider === "openai" ? "OpenAI" : "Gemini"} — ${voiceInfo.voice}`}</p></div><button onClick={downloadAudio} className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors text-xs font-medium"><Download className="w-3.5 h-3.5" /> {(extFromMime(audioBlobsRef.current.find((b): b is Blob => b !== null)?.type) || (voiceInfo.provider === "gemini" ? "wav" : "mp3")).toUpperCase()}</button></div>
                <audio src={audioUrl} controls className="w-full rounded-sm mt-3" style={{ height: "36px" }} />
              </div>
            )}

            {/* Script */}
            {script && (
              <details className="rounded-sm panel overflow-hidden">
                <summary className="flex items-center gap-2 px-5 py-3.5 cursor-pointer hover:bg-bone/[0.03] transition-colors">
                  <FileText className="w-4 h-4 text-success" />
                  <span className="text-sm font-semibold text-bone">Script</span>
                  <span className="text-xs text-bone-dim tnum">{script.split(/\s+/).filter(w=>w).length} words</span>
                  <div className="ml-auto flex items-center gap-2">
                    <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); copyScript(); }} aria-label="Copy script to clipboard" className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors font-medium">{scriptCopied ? <><Check className="w-3 h-3 text-success" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}</button>
                    <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); downloadScript(); }} aria-label="Download script as .txt" className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors font-medium"><Download className="w-3 h-3" /> .txt</button>
                  </div>
                </summary>
                <div className="px-5 pb-4"><div className="max-h-48 overflow-y-auto p-3 rounded-sm bg-ink-2 border border-line text-sm leading-relaxed whitespace-pre-wrap text-bone-dim">{script}</div></div>
              </details>
            )}

            {/* Panels */}
            {panels.length > 0 && (
              <div className="space-y-3">
                {panels.map((panel, idx) => {
                  const isExp = expandedPanel === idx;
                  return (
                    <div key={idx} className={`rounded-sm border bg-ink-2/60 overflow-hidden transition-colors ${panel.imageStatus === "done" && panel.audioStatus === "done" ? "border-success/30" : (panel.imageStatus === "generating" || panel.audioStatus === "generating") ? "border-red processing-glow" : (panel.imageStatus === "error" || panel.audioStatus === "error") ? "border-danger/30" : "border-line"}`}>
                      <button onClick={() => setExpandedPanel(isExp ? null : idx)} className="w-full flex items-center justify-between px-5 py-3 hover:bg-bone/[0.03] transition-colors">
                        <div className="flex items-center gap-3">
                          <span className="index-num text-xs font-bold text-bone-dim border border-line px-2 py-1 rounded-sm">#{panel.panel}</span>
                          {panel.imageStatus === "done" && panel.imageUrl && <img src={panel.imageUrl} alt={`Panel ${panel.panel} thumbnail`} className="w-16 h-9 rounded-sm object-cover border border-line" />}
                          <span className="text-sm text-bone truncate max-w-sm">{panel.narration.slice(0, 60)}...</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {/* Status icons */}
                          {panel.audioStatus === "done" && <Volume2 className="w-3.5 h-3.5 text-bone-dim" />}
                          {panel.audioStatus === "generating" && <Loader2 className="w-3.5 h-3.5 text-red animate-spin" />}
                          {panel.imageStatus === "done" && <Check className="w-4 h-4 text-success" />}
                          {panel.imageStatus === "generating" && <Loader2 className="w-4 h-4 text-red animate-spin" />}
                          {isExp ? <ChevronUp className="w-4 h-4 text-ash" /> : <ChevronDown className="w-4 h-4 text-ash" />}
                        </div>
                      </button>
                      {isExp && (
                        <div className="px-5 pb-5 space-y-4">
                          {/* Image */}
                          {panel.imageUrl && (
                            <div className="relative rounded-sm overflow-hidden border border-line group">
                              <img src={panel.imageUrl} alt={`Panel ${panel.panel} illustration`} className="w-full aspect-video object-cover" />
                              <div className="absolute top-3 right-3 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                {!running && (
                                  <button onClick={() => regeneratePanel(idx, "image")} disabled={busyPanel !== null}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-ink/80 border border-line text-bone text-xs font-medium hover:border-red hover:text-red transition-colors disabled:opacity-40">
                                    {busyPanel === idx ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} Regenerate
                                  </button>
                                )}
                                <button onClick={() => { const a = document.createElement("a"); a.href = panel.imageUrl!; a.download = `panel-${idx+1}.png`; a.click(); }}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-ink/80 border border-line text-bone text-xs font-medium hover:border-red hover:text-red transition-colors">
                                  <Download className="w-3 h-3" /> Image
                                </button>
                              </div>
                            </div>
                          )}
                          {panel.imageStatus === "error" && (
                            <div className="flex items-start justify-between gap-3 p-3 rounded-sm bg-danger/10 border border-danger/20">
                              <div className="flex items-start gap-2 text-sm text-danger min-w-0"><AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /><span className="break-words">{panel.imageError || "Image generation failed."}</span></div>
                              {!running && <button onClick={() => regeneratePanel(idx, "image")} disabled={busyPanel !== null} className="inline-flex items-center gap-1 shrink-0 text-[11px] px-2.5 py-1.5 rounded-sm border border-danger/40 text-danger hover:bg-danger/10 transition-colors font-medium disabled:opacity-40">{busyPanel === idx ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />} Retry</button>}
                            </div>
                          )}

                          {/* Audio for THIS panel */}
                          {panel.audioUrl && (
                            <div className="flex items-center gap-3 p-3 rounded-sm bg-ink-2 border border-line">
                              <Volume2 className="w-4 h-4 text-red shrink-0" />
                              <audio src={panel.audioUrl} controls className="flex-1 h-8" style={{ height: "32px" }} />
                              {!running && (
                                <button onClick={() => regeneratePanel(idx, "audio")} disabled={busyPanel !== null} aria-label="Regenerate panel audio" className="p-1.5 rounded-sm text-ash hover:text-red transition-colors shrink-0 disabled:opacity-40">{busyPanel === idx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}</button>
                              )}
                              <button onClick={() => { const a = document.createElement("a"); a.href = panel.audioUrl!; a.download = `panel-${idx+1}-audio.${panelAudioExt(idx)}`; a.click(); }}
                                aria-label="Download panel audio"
                                className="p-1.5 rounded-sm text-ash hover:text-red transition-colors shrink-0"><Download className="w-3.5 h-3.5" /></button>
                            </div>
                          )}
                          {panel.audioStatus === "error" && (
                            <div className="flex items-center justify-between gap-3 p-2.5 rounded-sm bg-danger/10 border border-danger/20">
                              <span className="flex items-center gap-2 text-xs text-danger"><AlertCircle className="w-3.5 h-3.5 shrink-0" /> Audio failed for this panel</span>
                              {!running && <button onClick={() => regeneratePanel(idx, "audio")} disabled={busyPanel !== null} className="inline-flex items-center gap-1 shrink-0 text-[11px] px-2.5 py-1.5 rounded-sm border border-danger/40 text-danger hover:bg-danger/10 transition-colors font-medium disabled:opacity-40">{busyPanel === idx ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />} Retry</button>}
                            </div>
                          )}

                          {/* Narration */}
                          <div><p className="kicker !text-[0.625rem] mb-1.5">Narration</p><p className="text-sm leading-relaxed text-bone">{panel.narration}</p></div>
                          <details><summary className="text-xs text-bone-dim cursor-pointer hover:text-bone">View image prompt</summary><p className="mt-2 text-xs text-bone-dim leading-relaxed p-3 rounded-sm bg-ink-2 border border-line">{panel.imagePrompt}</p></details>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Download All Section */}
            {(panels.some(p => p.imageStatus === "done") || panels.some(p => p.audioStatus === "done")) && (
              <div className="rounded-sm panel p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center border border-line text-red"><Download className="w-3.5 h-3.5" /></span>
                    <h3 className="kicker">Download All</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Download all audios */}
                    {panels.some(p => p.audioStatus === "done" && p.audioUrl) && (
                      <button onClick={() => {
                        panels.map((p, origIdx) => ({ p, origIdx })).filter(({ p }) => p.audioStatus === "done" && p.audioUrl).forEach(({ p, origIdx }, i) => {
                          setTimeout(() => { const a = document.createElement("a"); a.href = p.audioUrl!; a.download = `panel-${p.panel}-audio.${panelAudioExt(origIdx)}`; a.click(); }, i * 300);
                        });
                      }} className="flex items-center gap-1.5 px-3 py-2 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors text-xs font-medium">
                        <Volume2 className="w-3.5 h-3.5" /> All Audio ({panels.filter(p => p.audioStatus === "done").length})
                      </button>
                    )}
                    {/* Download all images */}
                    {panels.some(p => p.imageStatus === "done" && p.imageUrl) && (
                      <button onClick={() => {
                        panels.filter(p => p.imageStatus === "done" && p.imageUrl).forEach((p, i) => {
                          setTimeout(() => { const a = document.createElement("a"); a.href = p.imageUrl!; a.download = `panel-${p.panel}-image.png`; a.click(); }, i * 300);
                        });
                      }} className="flex items-center gap-1.5 px-3 py-2 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors text-xs font-medium">
                        <ImageIcon className="w-3.5 h-3.5" /> All Images ({panels.filter(p => p.imageStatus === "done").length})
                      </button>
                    )}
                  </div>
                </div>
                {/* Image grid */}
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                  {panels.filter(p => p.imageStatus === "done" && p.imageUrl).map((p, i) => (
                    <button key={i} onClick={() => { const a = document.createElement("a"); a.href = p.imageUrl!; a.download = `panel-${p.panel}-image.png`; a.click(); }}
                      aria-label={`Download panel ${p.panel} image`}
                      className="relative rounded-sm overflow-hidden border border-line hover:border-red transition-colors group aspect-video">
                      <img src={p.imageUrl} alt={`Panel ${p.panel} illustration`} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-ink/0 group-hover:bg-ink/50 transition-colors flex items-center justify-center">
                        <Download className="w-4 h-4 text-bone opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="index-num absolute bottom-0.5 left-1 text-[9px] font-bold text-bone bg-ink/70 px-1 rounded-sm">#{p.panel}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ═══ SECOND LANGUAGE VERSION ═══ */}
            {panels.some(p => p.imageStatus === "done" || p.audioStatus === "done") && (
              <div className="rounded-sm panel p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center border border-line text-red"><Languages className="w-3.5 h-3.5" /></span>
                    <h3 className="kicker">{secondLanguage} Version</h3>
                    {secondLangStatus === "done" && <span className="text-xs text-success tnum">({secondLangPanels.length} panels)</span>}
                  </div>
                  {secondLangStatus === "idle" && (
                    <button onClick={() => generateSecondLang(false)} disabled={running}
                      className="btn btn-primary !px-4 !py-2 text-xs font-semibold disabled:opacity-30">
                      <Volume2 className="w-3.5 h-3.5" /> Generate {secondLanguage} Panels + Audio
                    </button>
                  )}
                  {secondLangStatus === "running" && (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2 text-xs text-red tnum">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Translating... {secondLangProgress}/{panels.length}
                      </div>
                      {secondLangRunning && (
                        <RunStopButton running={true} onRun={() => {}} onStop={handleStop} runningLabel="Stop" className="!px-3 !py-1.5 text-xs" />
                      )}
                    </div>
                  )}
                  {secondLangStatus === "done" && (
                    <div className="flex items-center gap-2">
                      {secondLangPanels.some(p => p.audioStatus === "error") && !running && (
                        <button onClick={() => generateSecondLang(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border border-danger/40 text-danger hover:bg-danger/10 transition-colors text-xs font-medium">
                          <RotateCcw className="w-3.5 h-3.5" /> Retry failed {secondLangPanels.filter(p => p.audioStatus === "error").length}
                        </button>
                      )}
                      <button onClick={() => {
                        const ext = selectedAudioProvider === "gemini" ? "wav" : "mp3";
                        secondLangPanels.filter(p => p.audioUrl).forEach((p, i) => {
                          setTimeout(() => { const a = document.createElement("a"); a.href = p.audioUrl!; a.download = `${secondLanguage.toLowerCase()}-panel-${p.panel}-audio.${ext}`; a.click(); }, i * 300);
                        });
                      }} className="flex items-center gap-1.5 px-3 py-2 rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors text-xs font-medium">
                        <Download className="w-3.5 h-3.5" /> Download All {secondLanguage} Audio
                      </button>
                    </div>
                  )}
                </div>

                {secondLangStatus === "running" && (
                  <div className="h-px bg-line overflow-hidden mb-4">
                    <div className="h-full bg-red transition-all duration-500" style={{ width: `${(secondLangProgress / panels.length) * 100}%` }} />
                  </div>
                )}

                {secondLangPanels.length > 0 && (
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {secondLangPanels.map((sp, idx) => {
                      const isSExp = expandedSecondPanel === idx;
                      return (
                        <div key={idx} className="rounded-sm border border-line bg-ink-2/60 overflow-hidden">
                          <button onClick={() => setExpandedSecondPanel(isSExp ? null : idx)} className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-bone/[0.03] transition-colors">
                            <div className="flex items-center gap-2">
                              <span className="index-num text-[10px] font-bold text-bone-dim border border-line px-1.5 py-0.5 rounded-sm">#{sp.panel}</span>
                              <span className="text-xs text-bone truncate max-w-sm">{sp.narration.slice(0, 60)}...</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {sp.audioStatus === "done" && <Volume2 className="w-3 h-3 text-success" />}
                              {sp.audioStatus === "generating" && <Loader2 className="w-3 h-3 text-red animate-spin" />}
                              {sp.audioStatus === "error" && <AlertCircle className="w-3 h-3 text-danger" />}
                              {sp.imageStatus === "done" && <Check className="w-3 h-3 text-success" />}
                              {isSExp ? <ChevronUp className="w-3.5 h-3.5 text-ash" /> : <ChevronDown className="w-3.5 h-3.5 text-ash" />}
                            </div>
                          </button>
                          {isSExp && (
                            <div className="px-4 pb-4 space-y-3">
                              {sp.imageUrl && <img src={sp.imageUrl} alt={`Panel ${sp.panel} illustration`} className="w-full aspect-video object-cover rounded-sm border border-line" />}
                              {sp.audioUrl && (
                                <div className="flex items-center gap-2 p-2 rounded-sm bg-ink-2 border border-line">
                                  <audio src={sp.audioUrl} controls className="flex-1 h-8" style={{ height: "32px" }} />
                                  <button onClick={() => { const ext = selectedAudioProvider === "gemini" ? "wav" : "mp3"; const a = document.createElement("a"); a.href = sp.audioUrl!; a.download = `${secondLanguage.toLowerCase()}-panel-${idx+1}.${ext}`; a.click(); }}
                                    aria-label="Download translated panel audio"
                                    className="p-1 text-ash hover:text-red transition-colors"><Download className="w-3 h-3" /></button>
                                </div>
                              )}
                              {sp.audioStatus === "error" && (
                                <div className="flex items-center justify-between gap-3 p-2 rounded-sm bg-danger/10 border border-danger/20">
                                  <span className="flex items-center gap-1.5 text-[11px] text-danger"><AlertCircle className="w-3 h-3 shrink-0" /> {secondLanguage} audio failed for this panel</span>
                                  {!running && <button onClick={() => generateSecondLang(true)} className="inline-flex items-center gap-1 shrink-0 text-[11px] px-2 py-1 rounded-sm border border-danger/40 text-danger hover:bg-danger/10 transition-colors font-medium"><RotateCcw className="w-3 h-3" /> Retry failed</button>}
                                </div>
                              )}
                              <p className="text-xs leading-relaxed text-bone-dim">{sp.narration}</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {error && <div className="mt-6 p-4 rounded-sm bg-danger/10 border border-danger/20 flex items-start gap-3"><AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" /><div><p className="text-sm font-medium text-danger">Error</p><p className="text-sm text-danger/80 mt-1">{error}</p></div></div>}
        {phase === "input" && !error && <div className="text-center py-8"><p className="text-xs text-bone-dim max-w-md mx-auto leading-relaxed">Paste your raw novel chapters and hit start — the viral rewrite, narration, and stills all render automatically.</p></div>}
      </main>
      <footer className="hair-top py-6 text-center"><p className="kicker !text-[0.625rem]">REKVON Studio — YouTube Creator</p></footer>
    </div>
  );
}
