"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Header from "@/components/Header";
import BackHome from "@/components/BackHome";
import { STYLE_OPTIONS } from "@/lib/prompts";
import { NOVEL_GENRES, NovelGenre } from "@/lib/novel-genres";
import { addTextUsage, addTTSUsage, addImageUsage, estimateTokens, loadDefaultVoice } from "@/lib/usage";
import { getApiKey } from "@/lib/api-keys";
import { AudioProvider, OPENAI_VOICES, GEMINI_VOICES } from "@/lib/audio-utils";
import { roughSplitIntoChunks, fallbackSplitIntoScenes } from "@/lib/scene-splitter";
import { logAI, logError, logCost, logInfo } from "@/lib/logger";
import { addCooldown } from "@/lib/cooldowns";
import {
  Film, Sparkles, Loader2, AlertCircle, Image as ImageIcon,
  Volume2, FileText, Check, ChevronDown, ChevronUp, Download, Pencil,
  Cpu, KeyRound, Play, Pause, Languages,
  Briefcase, Flame, Gem, Drama, HeartCrack, Swords, RefreshCw,
  Snowflake, Crown, Sword, GraduationCap, Square, Copy, SkipForward, X,
  type LucideIcon,
} from "lucide-react";
import RunStopButton from "@/components/RunStopButton";
import Link from "next/link";

// ── Genre → lucide icon (replaces emoji chips) ──
const GENRE_ICONS: Record<string, LucideIcon> = {
  "ceo-romance": Briefcase,
  "revenge-romance": Flame,
  "contract-marriage": Gem,
  "hidden-identity": Drama,
  "betrayal-drama": HeartCrack,
  "cultivation-romance": Swords,
  "reincarnation": RefreshCw,
  "cold-male-lead": Snowflake,
  "villainess": Crown,
  "action-romance": Sword,
  "school-romance": GraduationCap,
  "custom": Sparkles,
};

// ── Types ──
interface Panel {
  panel: number;
  narration: string;
  imagePrompt: string;
  imageUrl?: string;
  imageStatus: "pending" | "generating" | "done" | "error" | "skipped";
  imageError?: string;
  imageBlocked?: boolean; // content-policy rejection — offer "Edit prompt", not blind retry
  audioUrl?: string;
  audioStatus: "pending" | "generating" | "done" | "error";
}

// ── Friendly error mapping (shared by all failure surfaces) ──
function isApiKeyError(msg: string): boolean {
  const l = msg.toLowerCase();
  return l.includes("401") || l.includes("403") || l.includes("unauthorized") ||
    l.includes("invalid api key") || l.includes("invalid_api_key") || l.includes("api key");
}
function isRateLimitMsg(msg: string): boolean {
  const l = msg.toLowerCase();
  return l.includes("429") || l.includes("quota") || l.includes("rate limit") ||
    l.includes("rate_limit") || l.includes("too many requests") || l.includes("resource_exhausted");
}
/** Map a raw error to a short, human message for the UI. */
function friendlyError(msg: string): string {
  if (isApiKeyError(msg)) return "Check your API key in Settings";
  if (isRateLimitMsg(msg)) return "Rate limited — try again shortly";
  return msg || "Failed";
}

// ── fetch with abort signal + per-call timeout (linked to the run-wide signal) ──
const PANEL_FETCH_TIMEOUT_MS = 90_000;
async function fetchSignal(input: string, init: RequestInit, runSignal: AbortSignal | undefined, timeoutMs = PANEL_FETCH_TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new DOMException("Request timed out", "TimeoutError")), timeoutMs);
  const onAbort = () => ctrl.abort(runSignal?.reason);
  if (runSignal) {
    if (runSignal.aborted) ctrl.abort(runSignal.reason);
    else runSignal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    return await fetch(input, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    runSignal?.removeEventListener("abort", onAbort);
  }
}
function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

interface VoicePreset { label: string; provider: AudioProvider; voice: string; }

type StepStatus = "pending" | "running" | "done" | "error";

// ── Pipeline state saved to localStorage ──
const PIPELINE_KEY = "ss_novel_pipeline";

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
  const qk = getApiKey("groq");
  if (qk) return { provider: "groq", model: "llama-3.3-70b-versatile", apiKey: qk };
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
export default function NovelPage() {
  const [novelName, setNovelName] = useState("");
  const [userScript, setUserScript] = useState("");
  const [hasScript, setHasScript] = useState(false);
  const [style, setStyle] = useState("engaging-and-dramatic");
  const [selectedGenre, setSelectedGenre] = useState<NovelGenre>(NOVEL_GENRES[0]);
  const [customGenreText, setCustomGenreText] = useState("");
  const [selectedTextModel, setSelectedTextModel] = useState("claude-sonnet-4-6");
  const [selectedImageModel, setSelectedImageModel] = useState("gpt-image-1.5");
  const [selectedAudioProvider, setSelectedAudioProvider] = useState<"openai" | "gemini">("openai");
  const [selectedAudioVoice, setSelectedAudioVoice] = useState("cedar");
  const [primaryLanguage, setPrimaryLanguage] = useState<"english" | "hindi">("english");

  // Second language version (Hindi if primary is English, English if primary is Hindi)
  const [secondLangPanels, setSecondLangPanels] = useState<Panel[]>([]);
  const [secondLangStatus, setSecondLangStatus] = useState<"idle" | "running" | "done">("idle");
  const [secondLangProgress, setSecondLangProgress] = useState(0);
  const [secondLangNotice, setSecondLangNotice] = useState(""); // surfaces failed-audio count
  const [expandedSecondPanel, setExpandedSecondPanel] = useState<number | null>(null);

  const [phase, setPhase] = useState<"input" | "running" | "paused" | "done">("input");
  const [savedPipelineData, setSavedPipelineData] = useState<SavedPipeline | null>(null);
  const [error, setError] = useState("");
  // Neutral/amber notice for partial completion (NOT a hard error — output is usable).
  const [notice, setNotice] = useState("");

  // Deep link from the "Image Generator" nav entry (/novel?images): land the
  // visitor on the image-model configuration instead of the generic page top.
  // window.location (not useSearchParams) keeps this page statically built.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("images")) {
      document.getElementById("image-models")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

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
  // Drives every Stop/Cancel control. A fresh controller is created per run/retry;
  // .abort() unwinds all in-flight fetches and the cancelled-guard breaks the loop.
  const cancelRef = useRef<AbortController | null>(null);
  // Lets retryScript re-invoke the full pipeline without a forward-reference cycle.
  const runPipelineRef = useRef<(() => void) | null>(null);
  const [running, setRunning] = useState(false); // mirrors pipelineRunning for UI (refs don't re-render)
  // Track every object URL we mint so we can revoke them on New Project / unmount.
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const prevAudioUrlRef = useRef<string | null>(null);
  const trackUrl = useCallback((url: string) => { objectUrlsRef.current.add(url); return url; }, []);
  // Replace the merged narration URL, revoking the previous one to stop leaks.
  const setMergedAudioUrl = useCallback((url: string | null) => {
    if (prevAudioUrlRef.current && prevAudioUrlRef.current !== url) {
      try { URL.revokeObjectURL(prevAudioUrlRef.current); } catch {}
      objectUrlsRef.current.delete(prevAudioUrlRef.current);
    }
    prevAudioUrlRef.current = url;
    if (url) objectUrlsRef.current.add(url);
    setAudioUrl(url);
  }, []);
  const revokeAllUrls = useCallback(() => {
    for (const u of objectUrlsRef.current) { try { URL.revokeObjectURL(u); } catch {} }
    objectUrlsRef.current.clear();
    prevAudioUrlRef.current = null;
  }, []);
  // Helper: begin a cancellable run. Returns the run's signal.
  const beginRun = useCallback(() => {
    cancelRef.current = new AbortController();
    pipelineRunning.current = true;
    setRunning(true);
    return cancelRef.current.signal;
  }, []);
  const endRun = useCallback(() => {
    pipelineRunning.current = false;
    setRunning(false);
    cancelRef.current = null;
  }, []);

  // Revoke any outstanding object URLs when the page unmounts.
  useEffect(() => () => { revokeAllUrls(); }, [revokeAllUrls]);

  useEffect(() => {
    setHasKeys({ openai: !!getApiKey("openai"), anthropic: !!getApiKey("anthropic"), gemini: !!getApiKey("gemini"), groq: !!getApiKey("groq") });
    setVoiceInfo(getAutoVoice());

    // Restore saved pipeline if exists
    const saved = loadPipeline();
    if (saved && (saved.scriptStatus === "done" || saved.panelStatus === "done")) {
      setNovelName(saved.novelName);
      setStyle(saved.style);
      setScript(saved.script);
      setScriptStatus(saved.scriptStatus);
      setAudioStatus(saved.audioStatus);
      setPanelStatus(saved.panelStatus);
      // Restore panels — mark "done" ones without data as "pending" so they get regenerated
      const restoredPanels = saved.panels.map(p => ({
        ...p,
        // If audio was "done" but URL is lost (page reload), mark as pending for regeneration
        audioStatus: (p.audioStatus === "done" && !p.audioUrl) ? "pending" as const : p.audioStatus,
        // If image was "done" but URL is lost (page reload), mark as pending for regeneration
        imageStatus: (p.imageStatus === "done" && !p.imageUrl) ? "pending" as const : p.imageStatus,
        audioUrl: undefined, // Blob URLs don't survive page reload
        imageUrl: undefined, // Blob URLs don't survive page reload
      }));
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
    setNotice("");

    const voice = getAutoVoice();

    // ── Step 2: Resume panels if needed (hybrid approach) ──
    if (saved.panelStatus !== "done" && saved.panelStatus !== "error") {
      const config = getScriptConfig(selectedTextModel);
      if (config) {
        setPanelStatus("running");
        try {
          const chunks = roughSplitIntoChunks(saved.script, 1000);
          const allPanels: Panel[] = [];
          for (let c = 0; c < chunks.length; c++) {
            if (signal.aborted) break;
            try {
              const res = await fetchSignal("/api/novel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "smart-scene-break", config, script: chunks[c], chunkIndex: c+1, totalChunks: chunks.length, language: primaryLanguage }) }, signal);
              if (res.ok) {
                const data = await res.json();
                if (data.scenes) for (const s of data.scenes) { allPanels.push({ panel: allPanels.length+1, narration: s.narration||"", imagePrompt: `Anime art style, 16:9 cinematic widescreen illustration. ${s.imageDescription||""}`, imageStatus: "pending", audioStatus: "pending" }); }
              } else {
                const fbWPC = primaryLanguage === "hindi" ? 35 : 70;
                const fb = fallbackSplitIntoScenes(chunks[c], fbWPC);
                for (const f of fb) allPanels.push({ panel: allPanels.length+1, narration: f.narration, imagePrompt: "Anime art style, 16:9 cinematic widescreen illustration.", imageStatus: "pending", audioStatus: "pending" });
              }
            } catch (err) { if (isAbort(err)) break; const fbWPC = primaryLanguage === "hindi" ? 35 : 70; const fb = fallbackSplitIntoScenes(chunks[c], fbWPC); for (const f of fb) allPanels.push({ panel: allPanels.length+1, narration: f.narration, imagePrompt: "Anime art style, 16:9 cinematic widescreen illustration.", imageStatus: "pending", audioStatus: "pending" }); }
            setPanels([...allPanels]);
          }
          saved.panels = allPanels; saved.panelStatus = "done"; setPanelStatus("done"); savePipeline(saved);
        } catch (err) { if (isAbort(err)) { setNotice("Stopped — progress saved."); setPhase("paused"); endRun(); return; } setPanelStatus("error"); saved.panelStatus = "error"; savePipeline(saved); }
      }
    }
    if (signal.aborted) { setNotice("Stopped — progress saved."); setPhase("paused"); endRun(); return; }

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
            if (signal.aborted) break;
            setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "generating" as const } : p));
            let success = false;

            for (let ac = 0; ac < audioChain.length && !success; ac++) {
              const { provider: tryP, voice: tryV, apiKey: tryK } = audioChain[ac];
              try {
                const res = await fetchSignal("/api/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ script: pp.narration, voice: tryV, provider: tryP, apiKey: tryK }) }, signal);
                if (res.ok) {
                  const blob = await res.blob();
                  if (blob.size > 0) {
                    audioBlobsRef.current[pp.idx] = blob; success = true;
                    setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, audioUrl: trackUrl(URL.createObjectURL(blob)), audioStatus: "done" as const } : p); saved.panels = u; savePipeline(saved); return u; });
                  }
                } else {
                  const e = await res.json().catch(() => ({}));
                  if (isAudioRateLimitError(e.error || "") && ac < audioChain.length - 1) continue;
                }
              } catch (err) {
                if (isAbort(err)) break;
                const errMsg = err instanceof Error ? err.message : "";
                if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) continue;
              }
            }

            if (!success && !signal.aborted) setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "error" as const } : p));
            else if (!success) setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "pending" as const } : p));
            if (!signal.aborted) await new Promise(r => setTimeout(r, 1000));
          }

          // Merge all blobs for full player
          const allBlobs = audioBlobsRef.current.filter((b): b is Blob => b !== null);
          if (allBlobs.length > 0) {
            setMergedAudioUrl(trackUrl(URL.createObjectURL(new Blob(allBlobs, { type: allBlobs[0].type || "audio/mpeg" }))));
            setAudioStatus("done"); saved.audioStatus = "done"; savePipeline(saved);
            addTTSUsage(saved.script.length);
          } else { setAudioStatus("error"); saved.audioStatus = "error"; savePipeline(saved); }
        }
      }
    }
    if (signal.aborted) { setNotice("Stopped — progress saved."); setPhase("paused"); endRun(); return; }

    // ── Step 4: Resume images (only pending/errored ones — skipped panels are excluded) ──
    const pendingPanels = saved.panels.map((p, i) => ({ ...p, idx: i })).filter(p => p.imageStatus === "pending" || p.imageStatus === "generating" || p.imageStatus === "error");
    if (pendingPanels.length > 0) {
      const imgKey = getImageApiKey(selectedImageModel); const imgProvider = getImageProvider(selectedImageModel);
      if (imgKey) {
        setImageStatus("running");
        for (const pp of pendingPanels) {
          if (signal.aborted) break;
          setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "generating" as const } : p));
          try {
            const res = await fetchSignal("/api/novel/image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: pp.imagePrompt, provider: imgProvider, apiKey: imgKey, model: selectedImageModel, geminiKey: getApiKey("gemini") || undefined, openaiKey: getApiKey("openai") || undefined }) }, signal);
            if (res.ok) { const data = await res.json(); if (data.wasFallback) console.log(`Resume panel image OK (fallback → ${data.usedProvider}/${data.usedModel})`); setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, imageUrl: data.imageUrl, imageStatus: "done" as const, imageError: undefined, imageBlocked: false } : p); saved.panels = u; savePipeline(saved); return u; }); }
            else { const e = await res.json().catch(() => ({})); const blocked = e.code === "blocked"; setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "error" as const, imageError: blocked ? "Prompt blocked by content filter — edit the prompt and retry" : friendlyError(e.error || "Failed"), imageBlocked: blocked } : p); saved.panels = u; savePipeline(saved); return u; }); }
          } catch (err: unknown) { if (isAbort(err)) { setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "pending" as const } : p)); break; } const msg = err instanceof Error ? err.message : "Failed"; setPanels(prev => { const u = prev.map((p, i) => i === pp.idx ? { ...p, imageStatus: "error" as const, imageError: friendlyError(msg) } : p); saved.panels = u; savePipeline(saved); return u; }); }
          setImagesGenerated(prev => prev + 1);
        }
        setImageStatus("done"); saved.imageStatus = "done"; savePipeline(saved);
      }
    }

    if (signal.aborted) { setNotice("Stopped — progress saved."); setPhase("paused"); endRun(); return; }
    setPhase("done");
    endRun();
  }, [primaryLanguage, selectedTextModel, selectedImageModel, selectedAudioProvider, selectedAudioVoice, beginRun, endRun, setMergedAudioUrl, trackUrl]);

  // ── Full pipeline ──
  const runPipeline = useCallback(async () => {
    if (pipelineRunning.current) return;
    const signal = beginRun();
    clearPipeline();
    revokeAllUrls();
    setPhase("running");
    setError("");
    setNotice("");
    setScriptStatus("running");
    setAudioStatus("pending");
    setPanelStatus("pending");
    setImageStatus("pending");
    setPanels([]);
    setAudioUrl(null);
    setImagesGenerated(0);

    const voice = getAutoVoice();
    setVoiceInfo(voice);
    let finalScript = "";

    // ── 1. SCRIPT ──
    if (hasScript && userScript.trim()) {
      finalScript = userScript;
      setScript(finalScript);
      setScriptStatus("done");
    } else {
      const config = getScriptConfig(selectedTextModel);
      if (!config) { setError("No API key. Add in Settings."); setScriptStatus("error"); setPhase("paused"); endRun(); return; }
      try {
        const res = await fetchSignal("/api/novel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "generate-script", config, novelName, style, genreHint: selectedGenre.id === "custom" ? customGenreText : selectedGenre.promptHint }) }, signal);
        if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || `Script failed (HTTP ${res.status})`); }
        const data = await res.json();
        finalScript = data.script;
        setScript(finalScript);
        setScriptStatus("done");
        addTextUsage(config.model, estimateTokens(novelName + style), estimateTokens(finalScript));
      } catch (err: unknown) {
        if (isAbort(err) || signal.aborted) { setScriptStatus("pending"); setPhase("input"); endRun(); return; }
        // Script failure must leave a recoverable Retry, not a dead running screen.
        setError(friendlyError(err instanceof Error ? err.message : "Script failed"));
        setScriptStatus("error"); setPhase("paused"); endRun(); return;
      }
    }

    // ── STEP 1.5: TRANSLATE SCRIPT if Hindi is selected ──
    if (primaryLanguage === "hindi") {
      const textConfig = getScriptConfig(selectedTextModel);
      if (textConfig) {
        console.log("Translating script to Hindi (chunk by chunk)...");
        const transChunks = roughSplitIntoChunks(finalScript, 1000);
        const translatedParts: string[] = [];

        for (let tc = 0; tc < transChunks.length; tc++) {
          if (signal.aborted) break;
          try {
            const translateRes = await fetchSignal("/api/research", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                messages: [
                  { role: "system", content: "You are a translator. Translate the following text to simple, everyday spoken Hindi (the kind people use in normal conversation). Output ONLY the Hindi translation.\n\nHINDI STYLE RULES:\n- Use SIMPLE conversational Hindi that everyone understands. Like how friends talk to each other.\n- Do NOT use Shudh Hindi, Sanskrit-heavy words, or complex literary Hindi.\n- Use common Hinglish words where natural (e.g., 'power' instead of 'shakti', 'attack' instead of 'aakraman', 'fight' instead of 'yuddh', 'dangerous' instead of 'bhayanak').\n- Keep character names, place names, and technique names in English/original language.\n- Keep the same dramatic tone and emotion.\n- Do NOT add labels, notes, or explanations.\n- Translate EVERY sentence. Do not skip anything.\n- Write Hindi in Devanagari script.\n- Avoid rare/old Hindi words. If a simpler word exists, use it.\n- Do NOT add any ellipsis (...), dashes (—), or [pause] markers. Write clean flowing sentences.\n- Do NOT add dramatic pauses or stage directions in the translation." },
                  { role: "user", content: transChunks[tc] },
                ],
                provider: textConfig.provider, apiKey: textConfig.apiKey, model: textConfig.model,
              }),
            }, signal);
            if (translateRes.ok) {
              const tData = await translateRes.json();
              translatedParts.push(tData.reply || transChunks[tc]);
            } else { translatedParts.push(transChunks[tc]); }
          } catch (err) { if (isAbort(err)) break; translatedParts.push(transChunks[tc]); }
        }

        finalScript = translatedParts.join("\n\n");
        setScript(finalScript);
        console.log(`Script translated to Hindi: ${finalScript.split(/\s+/).length} words`);
        logAI("script", `Script translated to Hindi (${finalScript.split(/\s+/).length} words, ${transChunks.length} chunks)`, textConfig.provider, textConfig.model);
      }
    }

    // Stop requested during script/translate — bail before doing more work.
    if (signal.aborted) { setPhase("paused"); endRun(); return; }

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
          const res = await fetchSignal("/api/novel", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "character-sheet", config, script: finalScript }),
          }, signal);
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
        } catch { console.log("Character sheet generation failed — continuing without"); logError("character", "Character sheet generation failed — continuing without character consistency"); }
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

        if (config) {
          // ── HYBRID APPROACH ──
          // Step A: Client-side rough split into ~3000 word chunks (FREE)
          const chunks = roughSplitIntoChunks(finalScript, 1000);
          console.log(`Hybrid split: ${totalWords} words → ${chunks.length} chunks (FREE) → AI scene detection`);

          // Step B: For each chunk, AI finds natural scene breaks (CHEAP — ~3000 words per call)
          for (let c = 0; c < chunks.length; c++) {
            if (signal.aborted) break;
            try {
              console.log(`AI scene break: chunk ${c + 1}/${chunks.length} (${chunks[c].split(/\s+/).length} words)`);
              const res = await fetchSignal("/api/novel", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "smart-scene-break", config,
                  script: chunks[c],
                  chunkIndex: c + 1, totalChunks: chunks.length,
                  language: primaryLanguage,
                }),
              }, signal);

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
              if (isAbort(err)) break;
              // Fallback for this chunk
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
        if (isAbort(err) || signal.aborted) { setPanelStatus("pending"); setPhase("paused"); endRun(); return; }
        setError(friendlyError(err instanceof Error ? err.message : "Unknown"));
        setPanelStatus("error");
      }
    }

    // Stop requested during panel splitting.
    if (signal.aborted) { setPhase("paused"); endRun(); return; }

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
        // Stop pressed: break cleanly. Any panel left "generating" is reset below.
        if (signal.aborted) break;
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

              const res = await fetchSignal("/api/audio", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ script: panelResult[i].narration, voice: tryVoice, provider: tryProvider, apiKey: tryKey }),
              }, signal);
              if (res.ok) {
                const blob = await res.blob();
                if (blob.size > 0) {
                  audioBlobsRef.current[i] = blob;
                  panelResult[i] = { ...panelResult[i], audioUrl: trackUrl(URL.createObjectURL(blob)), audioStatus: "done" };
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
                  addCooldown(tryProvider === "openai" ? "gpt-4o-mini-tts" : "gemini-2.5-flash-preview-tts", tryProvider, "audio", errMsg);
                  logError("audio", `Panel ${i+1} audio rate limited on ${tryVoice}, trying fallback...`, errMsg, tryProvider, tryVoice);
                  continue;
                }
                logError("audio", `Panel ${i+1} audio failed`, errMsg, tryProvider, tryVoice);
              }
            } catch (err) {
              if (isAbort(err)) break;
              const errMsg = err instanceof Error ? err.message : "Network error";
              console.error(`Panel ${i+1} audio error (${tryProvider}/${tryVoice}):`, errMsg);
              if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) { addCooldown(tryProvider === "openai" ? "gpt-4o-mini-tts" : "gemini-2.5-flash-preview-tts", tryProvider, "audio", errMsg); continue; }
              logError("audio", `Panel ${i+1} audio error`, errMsg, tryProvider, tryVoice);
            }
          }

          // Don't stamp a panel "error" just because the user pressed Stop.
          if (!audioSuccess && !signal.aborted) panelResult[i] = { ...panelResult[i], audioStatus: "error" };

          // Delay between panels
          if (i < panelResult.length - 1 && !signal.aborted) await new Promise(r => setTimeout(r, 1000));
        }
        if (signal.aborted) break;

        // ── 3B: Use Claude/AI to enhance image prompt — with character registry ──
        if (imgKey && panelResult[i].imageStatus !== "done" && panelResult[i].imageStatus !== "skipped") {
          let finalImagePrompt = panelResult[i].imagePrompt;
          const textConfig = getScriptConfig(selectedTextModel);
          if (textConfig) {
            try {
              const enhanceRes = await fetchSignal("/api/novel", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "image-prompt", config: textConfig, narration: panelResult[i].narration.slice(0, 800), sceneNumber: i+1, totalScenes: panelResult.length, characterRef }),
              }, signal);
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
            } catch (err) { if (isAbort(err)) break; }
          }
          if (signal.aborted) break;

          setPanels(prev => prev.map((p, idx) => idx === i ? { ...p, ...panelResult![i], imageStatus: "generating" as const } : p));
          try {
            const res = await fetchSignal("/api/novel/image", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                prompt: finalImagePrompt, provider: imgProvider, apiKey: imgKey, model: selectedImageModel,
                geminiKey: getApiKey("gemini") || undefined, openaiKey: getApiKey("openai") || undefined,
              }),
            }, signal);
            if (res.ok) {
              const data = await res.json();
              const usedModel = data.usedModel || selectedImageModel;
              const usedProvider = data.usedProvider || imgProvider;
              panelResult[i] = { ...panelResult[i], imageUrl: data.imageUrl, imageStatus: "done", imageError: undefined, imageBlocked: false };
              if (data.wasFallback) console.log(`Panel ${i+1} image OK (fallback: ${usedProvider}/${usedModel})`);
              else console.log(`Panel ${i+1} image OK`);
              addImageUsage(usedModel);
              logAI("image", `Panel ${i+1} image generated${data.wasFallback ? ` (fallback → ${usedModel})` : ""}`, usedProvider, usedModel, 0, 0, undefined);
            } else {
              const e = await res.json().catch(() => ({}));
              const errMsg = e.error || `HTTP ${res.status}`;
              const blocked = e.code === "blocked";
              console.error(`Panel ${i+1} image FAILED: ${errMsg}`);
              if (isAudioRateLimitError(errMsg)) addCooldown(selectedImageModel, imgProvider, "image", errMsg);
              logError("image", `Panel ${i+1} image failed`, errMsg, imgProvider, selectedImageModel);
              panelResult[i] = { ...panelResult[i], imageStatus: "error", imageError: blocked ? "Prompt blocked by content filter — edit the prompt and retry" : friendlyError(errMsg), imageBlocked: blocked };
            }
          } catch (err: unknown) {
            if (isAbort(err)) break;
            const errMsg = err instanceof Error ? err.message : "Network error";
            console.error(`Panel ${i+1} image ERROR: ${errMsg}`);
            if (isAudioRateLimitError(errMsg)) addCooldown(selectedImageModel, imgProvider, "image", errMsg);
            logError("image", `Panel ${i+1} image error`, errMsg, imgProvider, selectedImageModel);
            panelResult[i] = { ...panelResult[i], imageStatus: "error", imageError: friendlyError(errMsg) };
          }
        }

        // Update UI after each panel
        setPanels(prev => prev.map((p, idx) => idx === i ? panelResult![i] : p));
        setImagesGenerated(i + 1);

        // Merge all audio blobs so far for the full player
        const allBlobs = audioBlobsRef.current.filter((b): b is Blob => b !== null);
        if (allBlobs.length > 0) {
          const merged = new Blob(allBlobs, { type: allBlobs[0].type || "audio/mpeg" });
          setMergedAudioUrl(trackUrl(URL.createObjectURL(merged)));
        }

        // Save progress after each panel
        savePipeline({ novelName, style, script: finalScript, scriptStatus: "done", audioStatus: "running", audioBase64: null, audioMime: "audio/mpeg", panelStatus: "done", panels: panelResult, imageStatus: "running", voiceInfo: voice });
      }

      // Stop pressed mid-run: reset any panel stuck "generating" to a recoverable
      // state, persist progress, and pause (no red error — this is a user action).
      if (signal.aborted) {
        const recovered = panelResult.map(p => ({
          ...p,
          imageStatus: p.imageStatus === "generating" ? ("pending" as const) : p.imageStatus,
          audioStatus: p.audioStatus === "generating" ? ("pending" as const) : p.audioStatus,
        }));
        setPanels(recovered);
        setAudioStatus(recovered.some(p => p.audioStatus === "done") ? "done" : "pending");
        setImageStatus("pending");
        savePipeline({ novelName, style, script: finalScript, scriptStatus: "done", audioStatus: "running", audioBase64: null, audioMime: "audio/mpeg", panelStatus: "done", panels: recovered, imageStatus: "pending", voiceInfo: voice });
        setNotice("Stopped. Progress is saved — press Continue to resume the remaining panels.");
        setPhase("paused");
        endRun();
        return;
      }

      // Final status
      const audiosDone = panelResult.filter(p => p.audioStatus === "done").length;
      const imagesDone = panelResult.filter(p => p.imageStatus === "done").length;
      const skipped = panelResult.filter(p => p.imageStatus === "skipped").length;
      const imageDenom = panelResult.length - skipped; // skipped panels excluded from denominator

      setAudioStatus(audiosDone > 0 ? "done" : "error");
      setImageStatus(imagesDone > 0 ? "done" : "pending");
      if (audiosDone > 0) addTTSUsage(finalScript.length);

      // Partial completion is a neutral notice, not a hard error.
      if (audiosDone < panelResult.length || imagesDone < imageDenom) {
        setNotice(`Done: ${audiosDone}/${panelResult.length} audio, ${imagesDone}/${imageDenom} images${skipped > 0 ? ` (${skipped} skipped)` : ""}. Retry or skip any that failed.`);
      }

      savePipeline({ novelName, style, script: finalScript, scriptStatus: "done", audioStatus: audiosDone > 0 ? "done" : "error", audioBase64: null, audioMime: "audio/mpeg", panelStatus: "done", panels: panelResult, imageStatus: imagesDone > 0 ? "done" : "pending", voiceInfo: voice });
    }

    setPhase("done");
    endRun();
  }, [hasScript, userScript, novelName, style, primaryLanguage, selectedTextModel, selectedImageModel, selectedAudioProvider, selectedAudioVoice, beginRun, endRun, setMergedAudioUrl, trackUrl]);

  // Keep the ref pointed at the latest runPipeline so retryScript can call it.
  useEffect(() => { runPipelineRef.current = runPipeline; }, [runPipeline]);

  // ── Continue from where it stopped ──
  // Prefer the freshly-persisted snapshot (after a Stop) over the mount-time copy.
  const handleContinue = useCallback(() => {
    const fresh = loadPipeline() || savedPipelineData;
    if (!fresh) return;
    setNotice("");
    setPhase("running");
    resumePipeline(fresh);
  }, [savedPipelineData, resumePipeline]);

  // ── Stop the whole run — abort in-flight fetches; the loop guard pauses cleanly ──
  const handleStop = useCallback(() => {
    cancelRef.current?.abort(new DOMException("Stopped by user", "AbortError"));
  }, []);

  // ── Retry ONLY failed/errored audio panels — keep successful ones, with auto-fallback ──
  const retryAudio = useCallback(async () => {
    if (pipelineRunning.current) return;
    const signal = beginRun();
    setAudioStatus("running");
    setError("");
    setNotice("");

    // Find panels that need audio
    const failedPanels = panels.map((p, i) => ({ ...p, idx: i })).filter(p => p.audioStatus === "error" || p.audioStatus === "pending");
    if (failedPanels.length === 0) { endRun(); setAudioStatus("done"); return; }

    const alreadyDone = panels.filter(p => p.audioStatus === "done").length;
    console.log(`Retry Audio: ${failedPanels.length} panels to retry (${alreadyDone} already done)`);

    // Build fallback chain from selected provider + saved presets
    const audioChain = getAudioFallbackChain(selectedAudioProvider, selectedAudioVoice);
    if (audioChain.length === 0) { setAudioStatus("error"); setError("No audio API key. Add in Settings."); endRun(); return; }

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
      if (signal.aborted) break;
      setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "generating" as const } : p));

      let success = false;

      // Try each voice in the fallback chain
      for (let ac = 0; ac < audioChain.length && !success; ac++) {
        const { provider: tryProvider, voice: tryVoice, apiKey: tryKey } = audioChain[ac];

        try {
          if (ac > 0) console.log(`Panel ${pp.idx+1} audio FALLBACK → ${tryProvider}/${tryVoice}`);
          else console.log(`Retrying panel ${pp.idx+1} audio: ${tryProvider}/${tryVoice}`);

          const res = await fetchSignal("/api/audio", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ script: pp.narration, voice: tryVoice, provider: tryProvider, apiKey: tryKey }),
          }, signal);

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
                const u = prev.map((p, i) => i === pp.idx ? { ...p, audioUrl: trackUrl(URL.createObjectURL(blob)), audioStatus: "done" as const } : p);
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
          if (isAbort(err)) break;
          const errMsg = err instanceof Error ? err.message : "Network error";
          if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) { logError("audio", `Retry panel ${pp.idx+1} rate limited, trying fallback`, errMsg, tryProvider, tryVoice); continue; }
          logError("audio", `Retry panel ${pp.idx+1} audio error`, errMsg, tryProvider, tryVoice);
        }
      }

      if (!success && !signal.aborted) {
        setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "error" as const } : p));
      } else if (!success) {
        setPanels(prev => prev.map((p, i) => i === pp.idx ? { ...p, audioStatus: "pending" as const } : p));
      }

      // Merge all available blobs and update the full audio player
      const allBlobs = audioBlobsRef.current.filter((b): b is Blob => b !== null);
      if (allBlobs.length > 0) {
        const merged = new Blob(allBlobs, { type: allBlobs[0].type || "audio/mpeg" });
        setMergedAudioUrl(trackUrl(URL.createObjectURL(merged)));
      }

      // Delay between retries
      if (!signal.aborted) await new Promise(r => setTimeout(r, 1000));
    }

    const totalDone = panels.filter(p => p.audioStatus === "done").length + newSuccess;
    const stillFailed = panels.length - totalDone;

    if (signal.aborted) { setNotice("Stopped — progress saved."); endRun(); return; }

    if (totalDone > 0) {
      setAudioStatus("done");
      if (script) addTTSUsage(script.length);
      const saved = loadPipeline(); if (saved) { saved.audioStatus = "done"; savePipeline(saved); }
      if (stillFailed > 0) setNotice(`Audio: ${totalDone}/${panels.length} panels OK. ${stillFailed} still failed — retry again.`);
    } else { setAudioStatus("error"); }

    endRun();
  }, [panels, selectedAudioProvider, selectedAudioVoice, script, beginRun, endRun, setMergedAudioUrl, trackUrl]);

  // ── Retry ONLY failed/errored images ──
  // ── Core: (re)generate the image for ONE panel. Shared by bulk + per-panel retry. ──
  // `promptOverride` lets the "Edit prompt" affordance hand-fix a blocked prompt.
  const generateOneImage = useCallback(async (idx: number, signal: AbortSignal, promptOverride?: string) => {
    const imgKey = getImageApiKey(selectedImageModel);
    const imgProvider = getImageProvider(selectedImageModel);
    if (!imgKey) { setError("No image API key — add one in Settings."); return; }

    const target = panels[idx];
    if (!target) return;
    setPanels(prev => prev.map((p, i) => i === idx ? { ...p, imageStatus: "generating" as const, imageError: undefined } : p));

    let finalPrompt = promptOverride ?? target.imagePrompt;
    const charRef = characterRefStore.current;
    // Skip AI prompt-enhance when the user hand-edited the prompt (respect their text).
    const textConfig = getScriptConfig(selectedTextModel);
    if (!promptOverride && textConfig && charRef) {
      try {
        const enhanceRes = await fetchSignal("/api/novel", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "image-prompt", config: textConfig, narration: target.narration.slice(0, 800), sceneNumber: target.panel, totalScenes: panels.length, characterRef: charRef }),
        }, signal);
        if (enhanceRes.ok) {
          const eData = await enhanceRes.json();
          if (eData.imagePrompt) finalPrompt = eData.imagePrompt;
          if (eData.newCharacters && eData.newCharacters.trim()) {
            const merged = charRef + "\n" + eData.newCharacters.trim();
            characterRefStore.current = merged;
            const charSheetKey = `ss_characters_${novelName.trim().toLowerCase().replace(/\s+/g, "_")}`;
            try { localStorage.setItem(charSheetKey, merged); } catch {}
          }
        }
      } catch (err) { if (isAbort(err)) return; }
    }

    try {
      const res = await fetchSignal("/api/novel/image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        prompt: finalPrompt, provider: imgProvider, apiKey: imgKey, model: selectedImageModel,
        geminiKey: getApiKey("gemini") || undefined, openaiKey: getApiKey("openai") || undefined,
      }) }, signal);
      if (res.ok) {
        const data = await res.json();
        const usedModel = data.usedModel || selectedImageModel;
        const usedProvider = data.usedProvider || imgProvider;
        addImageUsage(usedModel);
        logAI("image", `Retry panel ${target.panel} image OK${data.wasFallback ? ` (fallback → ${usedModel})` : ""}`, usedProvider, usedModel, 0, 0);
        setPanels(prev => { const u = prev.map((p, i) => i === idx ? { ...p, imagePrompt: finalPrompt, imageUrl: data.imageUrl, imageStatus: "done" as const, imageError: undefined, imageBlocked: false } : p); const saved = loadPipeline(); if (saved) { saved.panels = u; savePipeline(saved); } return u; });
      } else {
        const e = await res.json().catch(() => ({}));
        const blocked = e.code === "blocked";
        logError("image", `Retry panel ${target.panel} image failed`, e.error || "Failed", imgProvider, selectedImageModel);
        setPanels(prev => prev.map((p, i) => i === idx ? { ...p, imagePrompt: finalPrompt, imageStatus: "error" as const, imageError: blocked ? "Prompt blocked by content filter — edit the prompt and retry" : friendlyError(e.error || "Failed"), imageBlocked: blocked } : p));
      }
    } catch (err: unknown) {
      if (isAbort(err)) { setPanels(prev => prev.map((p, i) => i === idx ? { ...p, imageStatus: "pending" as const } : p)); return; }
      const msg = err instanceof Error ? err.message : "Failed";
      setPanels(prev => prev.map((p, i) => i === idx ? { ...p, imageStatus: "error" as const, imageError: friendlyError(msg) } : p));
    }
  }, [panels, selectedImageModel, selectedTextModel, novelName]);

  const retryImages = useCallback(async () => {
    if (pipelineRunning.current) return;
    const signal = beginRun();
    setError("");
    setNotice("");
    const imgKey = getImageApiKey(selectedImageModel);
    if (!imgKey) { setError("No image API key — add one in Settings."); endRun(); return; }

    // Skipped panels are intentionally excluded from retry.
    const erroredPanels = panels.map((p, i) => ({ ...p, idx: i })).filter(p => p.imageStatus === "error" || p.imageStatus === "pending");
    if (erroredPanels.length === 0) { endRun(); return; }

    setImageStatus("running");

    for (const pp of erroredPanels) {
      if (signal.aborted) break;
      await generateOneImage(pp.idx, signal);
    }
    if (signal.aborted) { setNotice("Stopped — progress saved."); endRun(); return; }
    setImageStatus("done");
    setPanels(prev => {
      const saved = loadPipeline();
      if (saved) { saved.imageStatus = "done"; saved.panels = prev; savePipeline(saved); }
      return prev;
    });
    endRun();
  }, [panels, selectedImageModel, beginRun, endRun, generateOneImage]);

  // ── Per-panel retry (image) — regenerate a single panel's image ──
  const retrySingleImage = useCallback(async (idx: number, promptOverride?: string) => {
    if (pipelineRunning.current) return;
    const signal = beginRun();
    setError(""); setNotice("");
    setImageStatus("running");
    await generateOneImage(idx, signal, promptOverride);
    setImageStatus("done");
    if (signal.aborted) setNotice("Stopped — progress saved.");
    endRun();
  }, [beginRun, endRun, generateOneImage]);

  // ── Per-panel retry (audio) — regenerate a single panel's audio with fallback ──
  const retrySingleAudio = useCallback(async (idx: number) => {
    if (pipelineRunning.current) return;
    const signal = beginRun();
    setError(""); setNotice("");
    const target = panels[idx];
    if (!target) { endRun(); return; }
    const audioChain = getAudioFallbackChain(selectedAudioProvider, selectedAudioVoice);
    if (audioChain.length === 0) { setError("No audio API key — add one in Settings."); endRun(); return; }
    if (audioBlobsRef.current.length !== panels.length) {
      const nb = new Array(panels.length).fill(null);
      for (let i = 0; i < Math.min(audioBlobsRef.current.length, panels.length); i++) nb[i] = audioBlobsRef.current[i];
      audioBlobsRef.current = nb;
    }
    setAudioStatus("running");
    setPanels(prev => prev.map((p, i) => i === idx ? { ...p, audioStatus: "generating" as const } : p));
    let success = false;
    for (let ac = 0; ac < audioChain.length && !success; ac++) {
      const { provider: tryP, voice: tryV, apiKey: tryK } = audioChain[ac];
      try {
        const res = await fetchSignal("/api/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ script: target.narration, voice: tryV, provider: tryP, apiKey: tryK }) }, signal);
        if (res.ok) {
          const blob = await res.blob();
          if (blob.size > 0) {
            audioBlobsRef.current[idx] = blob; success = true;
            setPanels(prev => { const u = prev.map((p, i) => i === idx ? { ...p, audioUrl: trackUrl(URL.createObjectURL(blob)), audioStatus: "done" as const } : p); const saved = loadPipeline(); if (saved) { saved.panels = u; savePipeline(saved); } return u; });
          }
        } else {
          const e = await res.json().catch(() => ({}));
          if (isAudioRateLimitError(e.error || "") && ac < audioChain.length - 1) continue;
        }
      } catch (err) { if (isAbort(err)) break; const m = err instanceof Error ? err.message : ""; if (isAudioRateLimitError(m) && ac < audioChain.length - 1) continue; }
    }
    if (!success && !signal.aborted) setPanels(prev => prev.map((p, i) => i === idx ? { ...p, audioStatus: "error" as const } : p));
    else if (!success) setPanels(prev => prev.map((p, i) => i === idx ? { ...p, audioStatus: "pending" as const } : p));
    const allBlobs = audioBlobsRef.current.filter((b): b is Blob => b !== null);
    if (allBlobs.length > 0) setMergedAudioUrl(trackUrl(URL.createObjectURL(new Blob(allBlobs, { type: allBlobs[0].type || "audio/mpeg" }))));
    // Overall audio step is "done" if any panel now has audio, else "error".
    const anyAudio = success || panels.some((p, i) => i !== idx && p.audioStatus === "done");
    setAudioStatus(anyAudio ? "done" : "error");
    endRun();
  }, [panels, selectedAudioProvider, selectedAudioVoice, beginRun, endRun, setMergedAudioUrl, trackUrl]);

  // ── Skip a permanently-failing image: excluded from progress + Download All ──
  const skipPanelImage = useCallback((idx: number) => {
    setPanels(prev => {
      const u = prev.map((p, i) => i === idx ? { ...p, imageStatus: "skipped" as const, imageError: undefined, imageBlocked: false } : p);
      const saved = loadPipeline(); if (saved) { saved.panels = u; savePipeline(saved); }
      return u;
    });
  }, []);
  const unskipPanelImage = useCallback((idx: number) => {
    setPanels(prev => {
      const u = prev.map((p, i) => i === idx ? { ...p, imageStatus: "pending" as const } : p);
      const saved = loadPipeline(); if (saved) { saved.panels = u; savePipeline(saved); }
      return u;
    });
  }, []);

  // ── Retry the script step alone (recover from a script-gen failure) ──
  const retryScript = useCallback(() => {
    setError(""); setNotice("");
    runPipelineRef.current?.();
  }, []);

  // ── New project — abort any in-flight run first, then reset cleanly ──
  const handleNewProject = useCallback(() => {
    // If a run is active, confirm so the user doesn't lose an in-progress render.
    if (pipelineRunning.current && !window.confirm("A render is in progress. Start a new project and discard it?")) return;
    // 1) Abort in-flight fetches and flip the running flag BEFORE resetting state,
    //    so the running loop's cancelled-guard exits instead of writing into the
    //    fresh project.
    cancelRef.current?.abort(new DOMException("New project", "AbortError"));
    endRun();
    // 2) Free all object URLs to stop leaks across projects.
    revokeAllUrls();
    audioBlobsRef.current = [];
    characterRefStore.current = "";
    clearPipeline();
    setSavedPipelineData(null);
    setPhase("input"); setScript(""); setPanels([]); setAudioUrl(null); setScriptStatus("pending"); setAudioStatus("pending"); setPanelStatus("pending"); setImageStatus("pending"); setError(""); setNotice(""); setImagesGenerated(0); setSecondLangPanels([]); setSecondLangStatus("idle"); setSecondLangProgress(0); setNovelName(""); setUserScript(""); setHasScript(false); setCustomGenreText(""); setSelectedGenre(NOVEL_GENRES[0]); setExpandedPanel(null); setExpandedSecondPanel(null);
  }, [endRun, revokeAllUrls]);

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

  const generateSecondLang = useCallback(async () => {
    if (pipelineRunning.current || panels.length === 0) return;
    const signal = beginRun();
    setSecondLangStatus("running");
    setSecondLangProgress(0);
    setSecondLangNotice("");

    // Detect actual content language from panels, not from state
    const contentLang = detectPanelLanguage();
    const targetLang = contentLang === "english" ? "Hindi" : "English";
    const isTargetHindi = targetLang === "Hindi";

    const textConfig = getScriptConfig(selectedTextModel);
    const audioChain = getAudioFallbackChain(selectedAudioProvider, selectedAudioVoice);

    if (!textConfig) { setError("No AI key for translation — add one in Settings."); endRun(); setSecondLangStatus("idle"); return; }

    logInfo("system", `Second language generation started: ${contentLang} → ${targetLang} (${panels.length} panels)`);

    // Translation prompt — use simple Hindi when translating TO Hindi
    const translationSystemPrompt = isTargetHindi
      ? "You are a translator. Translate the following text to simple, everyday spoken Hindi (the kind people use in normal conversation). Output ONLY the Hindi translation.\n\nHINDI STYLE RULES:\n- Use SIMPLE conversational Hindi that everyone understands. Like how friends talk to each other.\n- Do NOT use Shudh Hindi, Sanskrit-heavy words, or complex literary Hindi.\n- Use common Hinglish words where natural (e.g., 'power' instead of 'shakti', 'attack' instead of 'aakraman', 'fight' instead of 'yuddh').\n- Keep character names in English/original language.\n- Keep the same dramatic tone and emotion.\n- Do NOT add labels, notes, or explanations.\n- Translate EVERY sentence. Do not skip anything.\n- Write Hindi in Devanagari script.\n- Do NOT add ellipsis (...), dashes, or [pause] markers."
      : "You are a translator. Translate the following text to English. Output ONLY the English translation, nothing else. No labels, no headers. Keep the same dramatic tone and emotion. Keep character names as-is. Translate EVERY sentence.";

    const results: Panel[] = [];

    for (let i = 0; i < panels.length; i++) {
      if (signal.aborted) break;
      const panel = panels[i];

      // Translate narration
      let translatedNarration = panel.narration;
      try {
        const translateRes = await fetchSignal("/api/research", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [
              { role: "system", content: translationSystemPrompt },
              { role: "user", content: panel.narration },
            ],
            provider: textConfig.provider, apiKey: textConfig.apiKey, model: textConfig.model,
          }),
        }, signal);
        if (translateRes.ok) {
          const tData = await translateRes.json();
          if (tData.reply) { translatedNarration = tData.reply; logAI("script", `Panel ${i+1} translated to ${targetLang}`, textConfig.provider, textConfig.model); }
        } else { logError("script", `Panel ${i+1} translation to ${targetLang} failed`, "API error", textConfig.provider, textConfig.model); }
      } catch (err) { if (isAbort(err)) break; logError("script", `Panel ${i+1} translation error`, "Network error"); }

      if (signal.aborted) break;

      // Generate audio in target language — with fallback chain
      let translatedAudioUrl: string | undefined;
      let translatedAudioStatus: "pending" | "generating" | "done" | "error" = "pending";

      for (let ac = 0; ac < audioChain.length; ac++) {
        const { provider: tryP, voice: tryV, apiKey: tryK } = audioChain[ac];
        try {
          const audioRes = await fetchSignal("/api/audio", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ script: translatedNarration, voice: tryV, provider: tryP, apiKey: tryK }),
          }, signal);
          if (audioRes.ok) {
            const blob = await audioRes.blob();
            if (blob.size > 0) {
              translatedAudioUrl = trackUrl(URL.createObjectURL(blob));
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
          if (isAbort(err)) break;
          const errMsg = err instanceof Error ? err.message : "";
          if (isAudioRateLimitError(errMsg) && ac < audioChain.length - 1) { logError("audio", `${targetLang} panel ${i+1} rate limited, fallback...`, errMsg, tryP, tryV); continue; }
          logError("audio", `${targetLang} panel ${i+1} audio error`, errMsg, tryP, tryV);
          translatedAudioStatus = "error";
        }
      }

      results.push({
        panel: i + 1,
        narration: translatedNarration,
        imagePrompt: panel.imagePrompt,
        imageUrl: panel.imageUrl,
        imageStatus: panel.imageStatus,
        audioUrl: translatedAudioUrl,
        audioStatus: translatedAudioStatus,
      });

      setSecondLangPanels([...results]);
      setSecondLangProgress(i + 1);

      // Delay to avoid rate limit
      if (i < panels.length - 1 && !signal.aborted) await new Promise(r => setTimeout(r, 1000));
    }

    const doneAudios = results.filter(r => r.audioStatus === "done").length;
    const failedAudios = results.filter(r => r.audioStatus === "error").length;
    logInfo("system", `Second language (${targetLang}) complete: ${results.length} panels translated, ${doneAudios} audio OK, ${failedAudios} audio failed`);
    if (signal.aborted) {
      setSecondLangNotice(`Stopped — ${results.length}/${panels.length} ${targetLang} panels done.`);
      setSecondLangStatus(results.length > 0 ? "done" : "idle");
    } else {
      if (failedAudios > 0) setSecondLangNotice(`${targetLang}: ${doneAudios}/${results.length} audio OK, ${failedAudios} failed — retry the failed panels.`);
      setSecondLangStatus("done");
    }
    endRun();
  }, [panels, selectedTextModel, primaryLanguage, selectedAudioProvider, selectedAudioVoice, beginRun, endRun, trackUrl]);

  // ── Retry audio for a single second-language panel ──
  const retrySecondLangAudio = useCallback(async (idx: number) => {
    if (pipelineRunning.current) return;
    const target = secondLangPanels[idx];
    if (!target) return;
    const signal = beginRun();
    setSecondLangNotice("");
    const audioChain = getAudioFallbackChain(selectedAudioProvider, selectedAudioVoice);
    if (audioChain.length === 0) { setError("No audio API key — add one in Settings."); endRun(); return; }
    setSecondLangPanels(prev => prev.map((p, i) => i === idx ? { ...p, audioStatus: "generating" as const } : p));
    let url: string | undefined;
    for (let ac = 0; ac < audioChain.length; ac++) {
      const { provider: tryP, voice: tryV, apiKey: tryK } = audioChain[ac];
      try {
        const res = await fetchSignal("/api/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ script: target.narration, voice: tryV, provider: tryP, apiKey: tryK }) }, signal);
        if (res.ok) { const blob = await res.blob(); if (blob.size > 0) { url = trackUrl(URL.createObjectURL(blob)); break; } }
        else { const e = await res.json().catch(() => ({})); if (isAudioRateLimitError(e.error || "") && ac < audioChain.length - 1) continue; }
      } catch (err) { if (isAbort(err)) break; const m = err instanceof Error ? err.message : ""; if (isAudioRateLimitError(m) && ac < audioChain.length - 1) continue; }
    }
    setSecondLangPanels(prev => prev.map((p, i) => i === idx ? { ...p, audioUrl: url ?? p.audioUrl, audioStatus: url ? ("done" as const) : signal.aborted ? ("pending" as const) : ("error" as const) } : p));
    endRun();
  }, [secondLangPanels, selectedAudioProvider, selectedAudioVoice, beginRun, endRun, trackUrl]);

  const toggleAudio = () => { if (!audioRef.current) return; if (audioPlaying) audioRef.current.pause(); else audioRef.current.play(); setAudioPlaying(!audioPlaying); };
  // Derive extension from the provider that produced the audio (Gemini → wav, OpenAI → mp3).
  const audioExt = voiceInfo.provider === "gemini" ? "wav" : "mp3";
  const downloadUrl = (url: string, filename: string) => { const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); };
  const downloadAudio = () => { if (!audioUrl) return; downloadUrl(audioUrl, `rekvon-novel-${Date.now()}.${audioExt}`); };

  // ── Copy / download the generated script ──
  const [scriptCopied, setScriptCopied] = useState(false);
  const copyScript = useCallback(async () => {
    if (!script) return;
    try { await navigator.clipboard.writeText(script); setScriptCopied(true); setTimeout(() => setScriptCopied(false), 1800); } catch {}
  }, [script]);
  const downloadScript = useCallback(() => {
    if (!script) return;
    const blob = new Blob([script], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    downloadUrl(url, `${(novelName || "rekvon-script").trim().replace(/\s+/g, "-").toLowerCase()}.txt`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [script, novelName]);

  // ── Edit-prompt affordance (for content-filter-blocked images) ──
  const [editingPromptIdx, setEditingPromptIdx] = useState<number | null>(null);
  const [editPromptText, setEditPromptText] = useState("");
  const openEditPrompt = (idx: number) => { setEditPromptText(panels[idx]?.imagePrompt ?? ""); setEditingPromptIdx(idx); };
  const submitEditPrompt = () => { const idx = editingPromptIdx; if (idx === null) return; setEditingPromptIdx(null); retrySingleImage(idx, editPromptText.trim() || undefined); };

  const StatusIcon = ({ s }: { s: string }) => {
    if (s === "done") return <Check className="w-4 h-4 text-success" />;
    if (s === "running") return <Loader2 className="w-4 h-4 text-red animate-spin" />;
    if (s === "error") return <AlertCircle className="w-4 h-4 text-danger" />;
    return <div className="w-4 h-4 rounded-sm border border-line-2" />;
  };

  const anyKey = hasKeys.openai || hasKeys.anthropic || hasKeys.gemini;
  const canStart = anyKey && ((hasScript && userScript.trim().length > 0) || (!hasScript && novelName.trim().length > 0));
  const totalPanels = panels.length;
  const skippedImages = panels.filter(p => p.imageStatus === "skipped").length;
  // Skipped images are excluded from the image denominator everywhere.
  const imageDenom = Math.max(totalPanels - skippedImages, 0);
  const successImages = panels.filter(p => p.imageStatus === "done").length;
  const erroredImages = panels.filter(p => p.imageStatus === "error").length;
  const doneImages = successImages + erroredImages;
  const successAudios = panels.filter(p => p.audioStatus === "done").length;
  const erroredAudios = panels.filter(p => p.audioStatus === "error").length;
  const imagePct = imageDenom > 0 ? Math.round((successImages / imageDenom) * 100) : (imageStatus === "done" ? 100 : 0);

  // Progress weights: Script=5%, Panels=15%, Audio=20%, Images=60%
  const overallProgress = (() => {
    let pct = 0;
    if (scriptStatus === "done") pct += 5; else if (scriptStatus === "running") pct += 2;
    if (panelStatus === "done") pct += 15; else if (panelStatus === "running") pct += 5;
    if (audioStatus === "done") pct += 20; else if (audioStatus === "running") pct += 8;
    if (imageDenom > 0) pct += (doneImages / imageDenom) * 60;
    else if (imageStatus === "done") pct += 60;
    return Math.round(Math.min(pct, 100));
  })();

  return (
    <div className="min-h-screen flex flex-col bg-ink text-bone">
      <Header />
      {audioUrl && <audio ref={audioRef} src={audioUrl} onEnded={() => setAudioPlaying(false)} onPause={() => setAudioPlaying(false)} onPlay={() => setAudioPlaying(true)} />}

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <BackHome className="mb-8" />

        <div className="flex items-start justify-between gap-4 mb-10">
          <div>
            <p className="kicker kicker-red mb-3">Full Pipeline</p>
            <h1 className="display text-[clamp(2rem,5vw,3.25rem)] flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm border border-line text-red"><Film className="w-5 h-5" /></span>
              Video Creator
            </h1>
            <p className="text-sm text-bone-dim mt-4 max-w-md leading-relaxed">Name a novel and press start. Script, panels, voiceover, and stills render in one pass — leave and come back, it resumes.</p>
          </div>
          {phase !== "input" && (
            <button onClick={handleNewProject} className="btn btn-ghost !px-3.5 !py-2 !text-xs shrink-0">New Project</button>
          )}
        </div>

        {/* ═══════ INPUT ═══════ */}
        {phase === "input" && (
          <div className="space-y-4 max-w-2xl mx-auto">
            {/* Model Selection */}
            <div id="image-models" className="panel scroll-mt-24 rounded-sm p-5">
              <div className="flex items-center gap-2.5 mb-4"><span className="flex h-8 w-8 items-center justify-center rounded-sm border border-line text-red"><Cpu className="w-4 h-4" /></span><h3 className="kicker">AI Models</h3></div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {/* Text AI Model */}
                <div>
                  <label className="block text-bone-dim mb-1.5">Script & Panels</label>
                  <select value={selectedTextModel} onChange={e => setSelectedTextModel(e.target.value)}
                    aria-label="Script and panels AI model"
                    className="field !text-xs !py-2 !px-2.5">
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
                  <label className="block text-bone-dim mb-1.5">Image Generation</label>
                  <select value={selectedImageModel} onChange={e => setSelectedImageModel(e.target.value)}
                    aria-label="Image generation model"
                    className="field !text-xs !py-2 !px-2.5">
                    {IMAGE_MODELS.filter(m => getApiKey(m.provider as "openai"|"gemini")).map(m => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>
                {/* Audio Provider */}
                <div>
                  <label className="block text-bone-dim mb-1.5">Audio</label>
                  <select value={selectedAudioProvider} onChange={e => { setSelectedAudioProvider(e.target.value as "openai" | "gemini"); setSelectedAudioVoice(e.target.value === "openai" ? "cedar" : "Charon"); }}
                    aria-label="Audio provider"
                    className="field !text-xs !py-2 !px-2.5 mb-1.5">
                    {getApiKey("openai") && <option value="openai">OpenAI TTS</option>}
                    {getApiKey("gemini") && <option value="gemini">Gemini TTS</option>}
                  </select>
                  <select value={selectedAudioVoice} onChange={e => setSelectedAudioVoice(e.target.value)}
                    aria-label="Audio voice"
                    className="field !text-xs !py-2 !px-2.5">
                    {selectedAudioProvider === "openai" && OPENAI_VOICES.map(v => <option key={v.value} value={v.value}>{v.label} ({v.description})</option>)}
                    {selectedAudioProvider === "gemini" && GEMINI_VOICES.map(v => <option key={v.value} value={v.value}>{v.label} ({v.description})</option>)}
                  </select>
                </div>
              </div>
              {!anyKey && <Link href="/settings" className="link-underline flex w-fit items-center gap-1.5 mt-4 text-xs text-red font-medium"><KeyRound className="w-3.5 h-3.5" /> Add API keys in Settings</Link>}
            </div>

            <div className="panel rounded-sm p-5 space-y-4">
              <div className="flex items-center gap-2.5 mb-1"><span className="flex h-8 w-8 items-center justify-center rounded-sm border border-line text-red"><Film className="w-4 h-4" /></span><h3 className="kicker">Novel / Story</h3></div>
              <div><label className="block text-xs text-bone-dim mb-1.5">Novel / Story Name</label><input type="text" value={novelName} onChange={e => setNovelName(e.target.value)} placeholder="e.g., Solo Leveling, Naruto, Attack on Titan..." aria-label="Novel or story name" className="field" /></div>
              {/* Genre Selection */}
              <div>
                <label className="block text-xs text-bone-dim mb-2">Genre / Type</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {NOVEL_GENRES.map(genre => {
                    const GenreIcon = GENRE_ICONS[genre.id] ?? Sparkles;
                    const active = selectedGenre.id === genre.id;
                    return (
                      <button key={genre.id} type="button" onClick={() => setSelectedGenre(genre)}
                        className={`group flex items-center gap-2 text-left px-3 py-2 rounded-sm border text-xs transition-colors ${active ? "border-red bg-red/10 text-bone" : "border-line text-bone-dim hover:border-line-2 hover:text-bone"}`}>
                        <GenreIcon className={`w-3.5 h-3.5 shrink-0 transition-colors ${active ? "text-red" : "text-ash group-hover:text-red"}`} />
                        <span className="font-medium">{genre.label}</span>
                      </button>
                    );
                  })}
                </div>
                {selectedGenre.id !== "custom" && (
                  <p className="text-[11px] text-ash mt-2 px-1">{selectedGenre.description}</p>
                )}
                {selectedGenre.id === "custom" && (
                  <input type="text" value={customGenreText} onChange={e => setCustomGenreText(e.target.value)}
                    placeholder="Describe your genre style..." aria-label="Custom genre description" className="field mt-2" />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs text-bone-dim mb-1.5">Narration Style</label><select value={style} onChange={e => setStyle(e.target.value)} aria-label="Narration style" className="field">{STYLE_OPTIONS.map(opt => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}</select></div>
                <div><label className="block text-xs text-bone-dim mb-1.5">Create first in</label>
                  <div className="flex gap-2">
                    <button onClick={() => setPrimaryLanguage("english")} className={`flex-1 px-3 py-2 rounded-sm text-sm font-medium border transition-colors ${primaryLanguage === "english" ? "border-red bg-red/10 text-bone" : "border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                      English
                    </button>
                    <button onClick={() => setPrimaryLanguage("hindi")} className={`flex-1 px-3 py-2 rounded-sm text-sm font-medium border transition-colors ${primaryLanguage === "hindi" ? "border-red bg-red/10 text-bone" : "border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                      Hindi
                    </button>
                  </div>
                </div>
              </div>
              <button onClick={() => setHasScript(!hasScript)} className={`w-full flex items-center justify-between px-4 py-3 rounded-sm border transition-colors text-sm font-medium ${hasScript ? "border-red bg-red/5 text-bone" : "border-dashed border-line-2 text-bone-dim hover:text-bone hover:border-bone-dim"}`}><div className="flex items-center gap-2"><Pencil className="w-4 h-4" /><span>{hasScript ? "Using your own script" : "I already have a script (optional)"}</span></div>{hasScript ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</button>
              {hasScript && <textarea value={userScript} onChange={e => setUserScript(e.target.value)} placeholder="Paste your novel script here..." aria-label="Novel script" rows={10} className="field resize-y leading-relaxed" />}
            </div>

            <div className="flex justify-center"><RunStopButton running={running} onRun={runPipeline} onStop={handleStop} disabled={!canStart} idleLabel="Start the Pipeline" runningLabel="Stop" idleIcon={<Sparkles className="w-5 h-5" />} className="!px-10 !py-4 !text-sm disabled:opacity-30 disabled:cursor-not-allowed" /></div>
          </div>
        )}

        {/* ═══════ RUNNING / DONE ═══════ */}
        {(phase === "running" || phase === "paused" || phase === "done") && (
          <div className="space-y-5">
            {/* Overall Progress */}
            <div className="panel rounded-sm p-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="kicker">Overall Progress</h3>
                <div className="flex items-center gap-3">
                  {/* Stop the whole run — visible whenever anything is in flight */}
                  {running && (
                    <RunStopButton running onRun={() => {}} onStop={handleStop} runningLabel="Stop" className="!px-3.5 !py-2 !text-xs" />
                  )}
                  <span className="display text-2xl text-bone tnum">{overallProgress}%</span>
                </div>
              </div>
              <div className="h-2 bg-line rounded-sm overflow-hidden mb-6"><div className="h-full bg-red transition-all duration-700 ease-out" style={{ width: `${overallProgress}%` }} /></div>
              <div className="space-y-3">
                {/* Step 1: Script */}
                <div className="flex items-center gap-3"><StatusIcon s={scriptStatus} /><div className="flex-1"><div className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-bone">Step 1 — Script</span><div className="flex items-center gap-2"><span className="text-xs text-bone-dim tnum">{scriptStatus === "done" ? `${script.split(/\s+/).filter(w=>w).length} words — 100%` : scriptStatus === "running" ? "Writing..." : scriptStatus === "error" ? "Failed" : "Waiting"}</span>{scriptStatus === "error" && !running && (<button onClick={retryScript} className="inline-flex items-center gap-1 min-h-[24px] text-[10px] px-2 py-1 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium"><RefreshCw className="w-3 h-3" /> Retry Script</button>)}</div></div><div className="h-1 mt-1.5 bg-line rounded-sm overflow-hidden"><div className="h-full bg-red rounded-sm transition-all duration-500" style={{ width: scriptStatus === "done" ? "100%" : scriptStatus === "running" ? "50%" : "0%" }} /></div></div></div>
                {/* Step 2: Panels */}
                <div className="flex items-center gap-3"><StatusIcon s={panelStatus} /><div className="flex-1"><div className="flex items-center justify-between"><span className="text-sm font-medium text-bone">Step 2 — Panels</span><span className="text-xs text-bone-dim tnum">{panelStatus === "done" ? `${totalPanels} panels — 100%` : panelStatus === "running" ? "Splitting..." : "Waiting"}</span></div><div className="h-1 mt-1.5 bg-line rounded-sm overflow-hidden"><div className="h-full bg-red rounded-sm transition-all duration-500" style={{ width: panelStatus === "done" ? "100%" : panelStatus === "running" ? "40%" : "0%" }} /></div></div></div>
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
                          <button onClick={retryAudio} className="inline-flex items-center min-h-[24px] text-[10px] px-2 py-1 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium">
                            {erroredAudios > 0 ? `Retry ${erroredAudios} Audio` : audioUrl ? "Retry Audio" : "Generate Audio"}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-1 mt-1.5 bg-line rounded-sm overflow-hidden"><div className="h-full bg-red rounded-sm transition-all duration-500" style={{ width: totalPanels > 0 ? `${Math.round((successAudios/totalPanels)*100)}%` : audioStatus === "done" ? "100%" : "0%" }} /></div>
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
                          {imageDenom > 0 ? `${successImages}/${imageDenom}${erroredImages > 0 ? ` (${erroredImages} failed)` : ""}${skippedImages > 0 ? ` · ${skippedImages} skipped` : ""} — ${imagePct}%` : "Waiting"}
                        </span>
                        {erroredImages > 0 && !running && (
                          <button onClick={retryImages} className="inline-flex items-center min-h-[24px] text-[10px] px-2 py-1 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium">Retry {erroredImages} Failed</button>
                        )}
                      </div>
                    </div>
                    <div className="h-1.5 mt-1.5 bg-line rounded-sm overflow-hidden"><div className="h-full bg-red rounded-sm transition-all duration-500" style={{ width: `${imagePct}%` }} /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Continue Button — when paused */}
            {phase === "paused" && (
              <div className="panel rounded-sm border-red/40 bg-red/5 p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-bone">Pipeline paused</p>
                  <p className="text-xs text-bone-dim mt-1">
                    You left mid-render. Everything so far is saved — pick up exactly where you stopped.
                  </p>
                </div>
                <button
                  onClick={handleContinue}
                  className="btn btn-primary !px-6 !py-3 shrink-0"
                >
                  <Play className="w-4 h-4" />
                  Continue
                </button>
              </div>
            )}

            {/* Audio Player */}
            {audioUrl && (
              <div className="panel rounded-sm p-4">
                <div className="flex items-center gap-4"><button onClick={toggleAudio} aria-label={audioPlaying ? "Pause narration" : "Play narration"} className="w-11 h-11 rounded-sm border border-line bg-red flex items-center justify-center text-white hover:bg-red-bright transition-colors shrink-0">{audioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}</button><div className="flex-1"><p className="text-sm font-medium text-bone">Narration Audio (stitched preview)</p><p className="text-xs text-bone-dim">{voiceInfo.presetLabel ? `Preset: ${voiceInfo.presetLabel}` : `${voiceInfo.provider === "openai" ? "OpenAI" : "Gemini"} — ${voiceInfo.voice}`} · download per-panel clips below for clean files</p></div><button onClick={downloadAudio} className="btn btn-ghost !px-3 !py-1.5 !text-xs"><Download className="w-3.5 h-3.5" /> {audioExt.toUpperCase()}</button></div>
                <audio src={audioUrl} controls className="w-full rounded-sm mt-3" style={{ height: "36px" }} />
              </div>
            )}

            {/* Script */}
            {script && (
              <details className="panel rounded-sm overflow-hidden">
                <summary className="flex items-center gap-2 px-5 py-3 cursor-pointer hover:bg-surface-1 transition-colors">
                  <FileText className="w-4 h-4 text-bone-dim" />
                  <span className="text-sm font-semibold text-bone">Script</span>
                  <span className="text-xs text-bone-dim ml-auto tnum">{script.split(/\s+/).filter(w=>w).length} words</span>
                  <span className="flex items-center gap-1.5 ml-2" onClick={e => e.preventDefault()}>
                    <button onClick={copyScript} aria-label="Copy script" className="inline-flex items-center gap-1 min-h-[24px] text-[10px] px-2 py-1 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium">
                      {scriptCopied ? <><Check className="w-3 h-3 text-success" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
                    </button>
                    <button onClick={downloadScript} aria-label="Download script as text file" className="inline-flex items-center gap-1 min-h-[24px] text-[10px] px-2 py-1 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium">
                      <Download className="w-3 h-3" /> .txt
                    </button>
                  </span>
                </summary>
                <div className="px-5 pb-4"><div className="max-h-48 overflow-y-auto p-3 rounded-sm bg-ink border border-line text-sm leading-relaxed whitespace-pre-wrap text-bone-dim">{script}</div></div>
              </details>
            )}

            {/* Panels */}
            {panels.length > 0 && (
              <div className="space-y-3">
                {panels.map((panel, idx) => {
                  const isExp = expandedPanel === idx;
                  return (
                    <div key={idx} className={`panel rounded-sm overflow-hidden transition-colors ${(panel.imageStatus === "error" || panel.audioStatus === "error") ? "border-danger/50" : (panel.imageStatus === "generating" || panel.audioStatus === "generating") ? "border-red/60 processing-glow" : (panel.imageStatus === "done" && panel.audioStatus === "done") ? "border-success/40" : ""}`}>
                      <button onClick={() => setExpandedPanel(isExp ? null : idx)} className="w-full flex items-center justify-between px-5 py-3 hover:bg-surface-1 transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="index-num text-xs font-bold text-bone-dim border border-line px-2 py-1 rounded-sm">#{panel.panel}</span>
                          {panel.imageStatus === "done" && panel.imageUrl && <img src={panel.imageUrl} alt={`Panel ${panel.panel}: ${panel.narration.slice(0, 60)}`} className="w-16 h-9 rounded-sm object-cover border border-line" />}
                          <span className="text-sm text-bone truncate">{panel.narration.slice(0, 60)}...</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {/* Status icons — failures must be visible even when collapsed */}
                          {(panel.imageStatus === "error" || panel.audioStatus === "error") && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-danger"><AlertCircle className="w-3.5 h-3.5" />{panel.imageStatus === "error" && panel.audioStatus === "error" ? "Image + audio failed" : panel.imageStatus === "error" ? "Image failed" : "Audio failed"}</span>
                          )}
                          {panel.imageStatus === "skipped" && <span className="inline-flex items-center gap-1 text-[10px] font-medium text-ash"><SkipForward className="w-3.5 h-3.5" />Skipped</span>}
                          {panel.audioStatus === "done" && <Volume2 className="w-3.5 h-3.5 text-bone-dim" />}
                          {panel.audioStatus === "generating" && <Loader2 className="w-3.5 h-3.5 text-red animate-spin" />}
                          {panel.imageStatus === "done" && <Check className="w-4 h-4 text-success" />}
                          {panel.imageStatus === "generating" && <Loader2 className="w-4 h-4 text-red animate-spin" />}
                          {isExp ? <ChevronUp className="w-4 h-4 text-bone-dim" /> : <ChevronDown className="w-4 h-4 text-bone-dim" />}
                        </div>
                      </button>
                      {isExp && (
                        <div className="px-5 pb-5 space-y-4 hair-top pt-4">
                          {/* Image */}
                          {panel.imageUrl && (
                            <div className="relative rounded-sm overflow-hidden border border-line group">
                              <img src={panel.imageUrl} alt={`Panel ${panel.panel}: ${panel.narration.slice(0, 100)}`} className="w-full aspect-video object-cover" />
                              <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                {/* Regenerate a successful image */}
                                {panel.imageStatus === "done" && !running && (
                                  <button onClick={() => retrySingleImage(idx)} aria-label={`Regenerate panel ${panel.panel} image`}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-ink/80 border border-line text-bone text-xs font-medium hover:border-red hover:text-red">
                                    <RefreshCw className="w-3 h-3" /> Regenerate
                                  </button>
                                )}
                                <button onClick={() => downloadUrl(panel.imageUrl!, `panel-${panel.panel}.png`)}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-ink/80 border border-line text-bone text-xs font-medium hover:border-red hover:text-red">
                                  <Download className="w-3 h-3" /> Image
                                </button>
                              </div>
                            </div>
                          )}
                          {/* Image error — visible action: Retry, Edit prompt (if blocked), Skip */}
                          {panel.imageStatus === "error" && (
                            <div className="p-3 rounded-sm bg-danger/10 border border-danger/20 space-y-2.5">
                              <div className="flex items-start gap-2 text-sm text-danger"><AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /><span>{panel.imageError || "Image failed"}</span></div>
                              {(isApiKeyError(panel.imageError || "")) && <Link href="/settings" className="link-underline inline-flex items-center gap-1 text-xs text-red font-medium"><KeyRound className="w-3 h-3" /> Open Settings</Link>}
                              {editingPromptIdx === idx ? (
                                <div className="space-y-2">
                                  <textarea value={editPromptText} onChange={e => setEditPromptText(e.target.value)} rows={4} className="field resize-y !text-xs leading-relaxed" placeholder="Edit the image prompt to get past the content filter..." />
                                  <div className="flex items-center gap-2">
                                    <button onClick={submitEditPrompt} disabled={running} className="btn btn-primary !px-3 !py-1.5 !text-xs disabled:opacity-40"><RefreshCw className="w-3 h-3" /> Retry with edited prompt</button>
                                    <button onClick={() => setEditingPromptIdx(null)} className="btn btn-ghost !px-3 !py-1.5 !text-xs"><X className="w-3 h-3" /> Cancel</button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button onClick={() => retrySingleImage(idx)} disabled={running} className="inline-flex items-center gap-1 min-h-[28px] text-xs px-2.5 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium disabled:opacity-40"><RefreshCw className="w-3 h-3" /> Retry image</button>
                                  <button onClick={() => openEditPrompt(idx)} disabled={running} className="inline-flex items-center gap-1 min-h-[28px] text-xs px-2.5 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium disabled:opacity-40"><Pencil className="w-3 h-3" /> Edit prompt</button>
                                  <button onClick={() => skipPanelImage(idx)} disabled={running} className="inline-flex items-center gap-1 min-h-[28px] text-xs px-2.5 py-1.5 rounded-sm border border-line-2 text-ash hover:border-bone-dim hover:text-bone transition-colors font-medium disabled:opacity-40"><SkipForward className="w-3 h-3" /> Skip this image</button>
                                </div>
                              )}
                            </div>
                          )}
                          {/* Skipped image — neutral, with undo */}
                          {panel.imageStatus === "skipped" && (
                            <div className="flex items-center justify-between gap-2 p-2.5 rounded-sm bg-surface-1 border border-line text-xs text-ash">
                              <span className="inline-flex items-center gap-1.5"><SkipForward className="w-3.5 h-3.5" /> Image skipped — excluded from Download All and totals.</span>
                              <button onClick={() => unskipPanelImage(idx)} disabled={running} className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium disabled:opacity-40">Unskip</button>
                            </div>
                          )}

                          {/* Audio for THIS panel */}
                          {panel.audioUrl && (
                            <div className="flex items-center gap-3 p-3 rounded-sm bg-surface-1 border border-line">
                              <Volume2 className="w-4 h-4 text-bone-dim shrink-0" />
                              <audio src={panel.audioUrl} controls className="flex-1 h-8" style={{ height: "32px" }} />
                              <button onClick={() => downloadUrl(panel.audioUrl!, `panel-${panel.panel}-audio.${audioExt}`)} aria-label={`Download panel ${panel.panel} audio`}
                                className="inline-flex items-center justify-center min-h-[24px] min-w-[24px] p-1.5 rounded-sm text-ash hover:text-red transition-colors shrink-0"><Download className="w-3.5 h-3.5" /></button>
                            </div>
                          )}
                          {panel.audioStatus === "error" && (
                            <div className="flex items-center justify-between gap-2 p-2.5 rounded-sm bg-danger/10 border border-danger/20 text-xs">
                              <span className="inline-flex items-center gap-1.5 text-danger"><AlertCircle className="w-3.5 h-3.5" /> Audio failed for this panel</span>
                              <button onClick={() => retrySingleAudio(idx)} disabled={running} className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium disabled:opacity-40"><RefreshCw className="w-3 h-3" /> Retry audio</button>
                            </div>
                          )}

                          {/* Narration */}
                          <div><p className="kicker mb-1.5">Narration</p><p className="text-sm leading-relaxed text-bone">{panel.narration}</p></div>
                          <details><summary className="text-xs text-bone-dim cursor-pointer hover:text-bone transition-colors">View image prompt</summary><p className="mt-2 text-xs text-bone-dim leading-relaxed p-3 rounded-sm bg-ink border border-line">{panel.imagePrompt}</p></details>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Download All Section */}
            {(panels.some(p => p.imageStatus === "done") || panels.some(p => p.audioStatus === "done")) && (
              <div className="panel rounded-sm p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-sm border border-line text-red"><Download className="w-4 h-4" /></span>
                    <h3 className="kicker">Download All</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Download all audios */}
                    {panels.some(p => p.audioStatus === "done" && p.audioUrl) && (
                      <button onClick={() => {
                        panels.filter(p => p.audioStatus === "done" && p.audioUrl).forEach((p, i) => {
                          setTimeout(() => downloadUrl(p.audioUrl!, `panel-${p.panel}-audio.${audioExt}`), i * 300);
                        });
                      }} className="btn btn-ghost !px-3 !py-2 !text-xs">
                        <Volume2 className="w-3.5 h-3.5" /> All Audio ({panels.filter(p => p.audioStatus === "done").length})
                      </button>
                    )}
                    {/* Download all images — skipped/errored panels are excluded */}
                    {panels.some(p => p.imageStatus === "done" && p.imageUrl) && (
                      <button onClick={() => {
                        panels.filter(p => p.imageStatus === "done" && p.imageUrl).forEach((p, i) => {
                          setTimeout(() => downloadUrl(p.imageUrl!, `panel-${p.panel}-image.png`), i * 300);
                        });
                      }} className="btn btn-ghost !px-3 !py-2 !text-xs">
                        <ImageIcon className="w-3.5 h-3.5" /> All Images ({panels.filter(p => p.imageStatus === "done").length})
                      </button>
                    )}
                  </div>
                </div>
                {/* Image grid */}
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {panels.filter(p => p.imageStatus === "done" && p.imageUrl).map((p, i) => (
                    <button key={i} onClick={() => downloadUrl(p.imageUrl!, `panel-${p.panel}-image.png`)} aria-label={`Download panel ${p.panel} image`}
                      className="relative rounded-sm overflow-hidden border border-line hover:border-red transition-colors group aspect-video">
                      <img src={p.imageUrl} alt={`Panel ${p.panel}`} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-ink/0 group-hover:bg-ink/50 transition-colors flex items-center justify-center">
                        <Download className="w-4 h-4 text-bone opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="index-num absolute bottom-0.5 left-1 text-[10px] font-bold text-bone bg-ink/60 px-1 rounded-sm">#{p.panel}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ═══ SECOND LANGUAGE VERSION ═══ */}
            {panels.some(p => p.imageStatus === "done" || p.audioStatus === "done") && (
              <div className="panel rounded-sm p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-sm border border-line text-red"><Languages className="w-4 h-4" /></span>
                    <h3 className="text-sm font-semibold text-bone">{secondLanguage} Version</h3>
                    {secondLangStatus === "done" && <span className="text-xs text-success tnum">({secondLangPanels.length} panels)</span>}
                  </div>
                  {secondLangStatus === "idle" && (
                    <button onClick={generateSecondLang} disabled={running}
                      className="btn btn-primary !px-4 !py-2 !text-xs disabled:opacity-30">
                      <Volume2 className="w-3.5 h-3.5" /> Generate {secondLanguage} Panels + Audio
                    </button>
                  )}
                  {secondLangStatus === "running" && (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2 text-xs text-red">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Translating... {secondLangProgress}/{panels.length}
                      </div>
                      <button onClick={handleStop} className="btn btn-ghost !px-3 !py-1.5 !text-xs hover:!border-red hover:!text-red"><Square className="w-3.5 h-3.5" /> Stop</button>
                    </div>
                  )}
                  {secondLangStatus === "done" && (
                    <div className="flex items-center gap-2">
                      {!running && <button onClick={generateSecondLang} className="inline-flex items-center gap-1 min-h-[28px] text-xs px-2.5 py-1.5 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium"><RefreshCw className="w-3 h-3" /> Regenerate</button>}
                      <button onClick={() => {
                        secondLangPanels.filter(p => p.audioUrl).forEach((p, i) => {
                          setTimeout(() => downloadUrl(p.audioUrl!, `${secondLanguage.toLowerCase()}-panel-${p.panel}-audio.${audioExt}`), i * 300);
                        });
                      }} className="btn btn-ghost !px-3 !py-2 !text-xs">
                        <Download className="w-3.5 h-3.5" /> Download All {secondLanguage} Audio
                      </button>
                    </div>
                  )}
                </div>

                {secondLangStatus === "running" && (
                  <div className="h-2 bg-line rounded-sm overflow-hidden mb-4">
                    <div className="h-full bg-red rounded-sm transition-all duration-500" style={{ width: `${(secondLangProgress / panels.length) * 100}%` }} />
                  </div>
                )}

                {/* Error/partial-completion summary — neutral warning notice */}
                {secondLangNotice && (
                  <div className="mb-4 p-3 rounded-sm bg-warning/10 border border-warning/30 flex items-start gap-2 text-xs text-warning"><AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span>{secondLangNotice}</span></div>
                )}

                {secondLangPanels.length > 0 && (
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {secondLangPanels.map((sp, idx) => {
                      const isSExp = expandedSecondPanel === idx;
                      return (
                        <div key={idx} className="rounded-sm border border-line bg-surface-1 overflow-hidden">
                          <button onClick={() => setExpandedSecondPanel(isSExp ? null : idx)} className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-surface-2 transition-colors">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="index-num text-[10px] font-bold text-bone-dim border border-line px-1.5 py-0.5 rounded-sm">#{sp.panel}</span>
                              <span className="text-xs text-bone truncate">{sp.narration.slice(0, 60)}...</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {sp.audioStatus === "error" && <span className="inline-flex items-center gap-1 text-[10px] font-medium text-danger"><AlertCircle className="w-3 h-3" />Audio failed</span>}
                              {sp.audioStatus === "generating" && <Loader2 className="w-3 h-3 text-red animate-spin" />}
                              {sp.audioStatus === "done" && <Volume2 className="w-3 h-3 text-success" />}
                              {sp.imageStatus === "done" && <Check className="w-3 h-3 text-success" />}
                              {isSExp ? <ChevronUp className="w-3.5 h-3.5 text-bone-dim" /> : <ChevronDown className="w-3.5 h-3.5 text-bone-dim" />}
                            </div>
                          </button>
                          {isSExp && (
                            <div className="px-4 pb-4 space-y-3">
                              {sp.imageUrl && <img src={sp.imageUrl} alt={`${secondLanguage} panel ${sp.panel}`} className="w-full aspect-video object-cover rounded-sm border border-line" />}
                              {sp.audioUrl && (
                                <div className="flex items-center gap-2 p-2 rounded-sm bg-ink border border-line">
                                  <audio src={sp.audioUrl} controls className="flex-1 h-8" style={{ height: "32px" }} />
                                  <button onClick={() => downloadUrl(sp.audioUrl!, `${secondLanguage.toLowerCase()}-panel-${sp.panel}.${audioExt}`)} aria-label={`Download ${secondLanguage} panel ${sp.panel} audio`}
                                    className="inline-flex items-center justify-center min-h-[24px] min-w-[24px] p-1 rounded-sm text-ash hover:text-red transition-colors"><Download className="w-3 h-3" /></button>
                                </div>
                              )}
                              {sp.audioStatus === "error" && (
                                <div className="flex items-center justify-between gap-2 p-2 rounded-sm bg-danger/10 border border-danger/20 text-xs">
                                  <span className="inline-flex items-center gap-1.5 text-danger"><AlertCircle className="w-3 h-3" /> Audio failed</span>
                                  <button onClick={() => retrySecondLangAudio(idx)} disabled={running} className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-line-2 text-bone-dim hover:border-red hover:text-red transition-colors font-medium disabled:opacity-40"><RefreshCw className="w-3 h-3" /> Retry audio</button>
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

        {/* Partial-completion / stopped — neutral warning notice, NOT a hard error */}
        {notice && <div className="mt-6 p-4 rounded-sm bg-warning/10 border border-warning/30 flex items-start gap-3"><AlertCircle className="w-5 h-5 text-warning shrink-0 mt-0.5" /><div className="flex-1"><p className="text-sm font-medium text-warning">Partial result</p><p className="text-sm text-warning/80 mt-1">{notice}</p></div><button onClick={() => setNotice("")} aria-label="Dismiss notice" className="text-warning/70 hover:text-warning transition-colors"><X className="w-4 h-4" /></button></div>}
        {error && <div className="mt-6 p-4 rounded-sm bg-danger/10 border border-danger/20 flex items-start gap-3"><AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" /><div className="flex-1"><p className="text-sm font-medium text-danger">Error</p><p className="text-sm text-danger/80 mt-1">{error}</p>{isApiKeyError(error) && <Link href="/settings" className="link-underline inline-flex items-center gap-1 mt-2 text-xs text-red font-medium"><KeyRound className="w-3 h-3" /> Open Settings</Link>}</div></div>}
        {phase === "input" && !error && !notice && <div className="text-center py-8"><p className="text-xs text-ash max-w-md mx-auto leading-relaxed">One pass renders the whole episode. Step away and return — the studio resumes exactly where it stopped.</p></div>}
      </main>
      <footer className="hair-top py-6 text-center"><p className="kicker">REKVON Studio — Video Creator</p></footer>
    </div>
  );
}
