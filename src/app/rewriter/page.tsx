"use client";

import { useState, useCallback, useRef } from "react";
import Header from "@/components/Header";
import BackHome from "@/components/BackHome";
import RunStopButton from "@/components/RunStopButton";
import { getApiKey } from "@/lib/api-keys";
import { AudioProvider, OPENAI_VOICES, GEMINI_VOICES } from "@/lib/audio-utils";
import { getPanelNarrationPrompt } from "@/lib/novel-prompts";
import { addTextUsage, addTTSUsage, estimateTokens } from "@/lib/usage";
import { logAI, logError, logInfo } from "@/lib/logger";
import {
  Wand2,
  Plus,
  Loader2,
  AlertCircle,
  Upload,
  X,
  RefreshCw,
  Download,
  CheckCircle,
  Clock,
  Mic,
  FileText,
  Image as ImageIcon,
  Copy,
  Check,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import Link from "next/link";

// ── Text AI models ──
const TEXT_MODELS = [
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", provider: "anthropic" },
  { id: "claude-opus-4-6", label: "Claude Opus 4.6", provider: "anthropic" },
  { id: "gpt-4o", label: "GPT-4o", provider: "openai" },
  { id: "gpt-4.1", label: "GPT-4.1", provider: "openai" },
  { id: "gpt-4o-mini", label: "GPT-4o Mini", provider: "openai" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", provider: "gemini" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", provider: "gemini" },
  { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B (Free · Groq)", provider: "groq" },
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (Free · Groq)", provider: "groq" },
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B (Free · Groq)", provider: "groq" },
];

// ── Source types ──
const SOURCE_TYPES = [
  "Korean Manhwa",
  "Chinese Manhua",
  "Japanese Manga",
  "Web Novel",
  "Other",
];

// ── Types ──
type PanelStatus = "idle" | "generating-script" | "generating-audio" | "done" | "audio-failed" | "error";

interface PanelSlot {
  id: number;
  file: File | null;
  previewUrl: string | null;
  script: string;
  audioUrl: string | null;
  audioBlob: Blob | null;
  status: PanelStatus;
  error: string | null;
}

const MAX_PANELS = 100;

// Map HTTP status / raw error into a clear, actionable message. Keeps the
// single-accent error tone consistent across every failure surface.
function friendlyError(status: number, raw?: string): string {
  if (status === 401 || status === 403) return "Check your API key in Settings.";
  if (status === 429) return "Rate limited — try again shortly.";
  if (raw && raw.trim()) return raw;
  return `Request failed (${status}).`;
}

function createEmptyPanel(id: number): PanelSlot {
  return {
    id,
    file: null,
    previewUrl: null,
    script: "",
    audioUrl: null,
    audioBlob: null,
    status: "idle",
    error: null,
  };
}

export default function RewriterPage() {
  // ── Input state ──
  const [manhwaName, setManhwaName] = useState("");
  const [sourceType, setSourceType] = useState("Korean Manhwa");
  const [language, setLanguage] = useState<"hindi" | "english">("hindi");
  const [selectedModel, setSelectedModel] = useState("claude-sonnet-4-6");
  const [audioProvider, setAudioProvider] = useState<AudioProvider>("openai");
  const [audioVoice, setAudioVoice] = useState("cedar");

  // ── Character list — saved per manhua name in localStorage ──
  const [characterList, setCharacterList] = useState("");
  const [fetchingChars, setFetchingChars] = useState(false);

  // Save character list to localStorage whenever it changes
  const saveCharacters = useCallback((name: string, chars: string) => {
    if (!name.trim() || !chars.trim()) return;
    const key = `ss_rewriter_chars_${name.trim().toLowerCase().replace(/\s+/g, "_")}`;
    try { localStorage.setItem(key, chars); } catch {}
  }, []);

  // Load character list from localStorage when manhua name changes
  const loadCharacters = useCallback((name: string): string => {
    if (!name.trim()) return "";
    const key = `ss_rewriter_chars_${name.trim().toLowerCase().replace(/\s+/g, "_")}`;
    try { return localStorage.getItem(key) || ""; } catch { return ""; }
  }, []);

  // Auto-load characters when manhua name changes
  const handleManhwaNameChange = useCallback((name: string) => {
    setManhwaName(name);
    const saved = loadCharacters(name);
    if (saved) {
      setCharacterList(saved);
      logInfo("character", `Loaded saved characters for "${name}"`);
    }
  }, [loadCharacters]);

  // ── Panel state ──
  const [panels, setPanels] = useState<PanelSlot[]>([
    createEmptyPanel(1),
    createEmptyPanel(2),
    createEmptyPanel(3),
  ]);

  // ── Processing state ──
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentProcessing, setCurrentProcessing] = useState(0);
  const [totalToProcess, setTotalToProcess] = useState(0);
  const [globalError, setGlobalError] = useState("");
  const [outlineWarning, setOutlineWarning] = useState("");
  const abortRef = useRef(false);
  // AbortController for the active run — lets Stop truly cancel in-flight fetches.
  const runControllerRef = useRef<AbortController | null>(null);
  // Cached story outline from the last batch run, reused by single-panel regenerate.
  const storyOutlineRef = useRef("");

  // ── Copy-to-clipboard transient state (per panel) ──
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // ── File input refs ──
  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  // ── Derived ──
  const modelInfo = TEXT_MODELS.find((m) => m.id === selectedModel);
  const modelProvider = modelInfo?.provider || "anthropic";
  const voiceList = audioProvider === "gemini" ? GEMINI_VOICES : OPENAI_VOICES;
  const panelsWithImages = panels.filter((p) => p.file !== null);
  // A run is "settled" once every imaged panel reached a terminal state (done or
  // audio-failed). audio-failed panels still count as settled but not as success.
  const allDone = panels.every(
    (p) => p.file === null || p.status === "done" || p.status === "audio-failed"
  );
  const doneCount = panels.filter((p) => p.status === "done").length;
  const audioFailedCount = panels.filter((p) => p.status === "audio-failed").length;
  const hasAnyAudio = panels.some((p) => p.audioBlob !== null);
  const hasAnyScript = panels.some((p) => p.script.trim().length > 0);

  // ── Handlers ──

  const handleAddPanel = useCallback(() => {
    setPanels((prev) => {
      if (prev.length >= MAX_PANELS) return prev;
      return [...prev, createEmptyPanel(prev.length + 1)];
    });
  }, []);

  // ── Bulk upload — select multiple images at once, auto-create panels ──
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const handleBulkUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    // Sort files by name to maintain panel order
    const sortedFiles = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    setPanels((prev) => {
      // Find first empty slot
      const firstEmptyIdx = prev.findIndex((p) => p.file === null);
      const newPanels = [...prev];
      let fileIdx = 0;

      // Fill existing empty slots first
      for (let i = 0; i < newPanels.length && fileIdx < sortedFiles.length; i++) {
        if (newPanels[i].file === null) {
          const file = sortedFiles[fileIdx];
          newPanels[i] = { ...newPanels[i], file, previewUrl: URL.createObjectURL(file), script: "", audioUrl: null, audioBlob: null, status: "idle", error: null };
          fileIdx++;
        }
      }

      // Create new panels for remaining files
      while (fileIdx < sortedFiles.length && newPanels.length < MAX_PANELS) {
        const file = sortedFiles[fileIdx];
        const newPanel = createEmptyPanel(newPanels.length + 1);
        newPanel.file = file;
        newPanel.previewUrl = URL.createObjectURL(file);
        newPanels.push(newPanel);
        fileIdx++;
      }

      return newPanels;
    });

    // Reset input so same files can be selected again
    e.target.value = "";
  }, []);

  const handleRemoveImage = useCallback((panelId: number) => {
    setPanels((prev) =>
      prev.map((p) => {
        if (p.id !== panelId) return p;
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.audioUrl) URL.revokeObjectURL(p.audioUrl);
        return { ...p, file: null, previewUrl: null, script: "", audioUrl: null, audioBlob: null, status: "idle", error: null };
      })
    );
  }, []);

  const handleFileSelect = useCallback((panelId: number, file: File) => {
    const previewUrl = URL.createObjectURL(file);
    setPanels((prev) =>
      prev.map((p) => {
        if (p.id !== panelId) return p;
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.audioUrl) URL.revokeObjectURL(p.audioUrl);
        return { ...p, file, previewUrl, script: "", audioUrl: null, audioBlob: null, status: "idle", error: null };
      })
    );
  }, []);

  const handleDrop = useCallback(
    (panelId: number, e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) {
        handleFileSelect(panelId, file);
      }
    },
    [handleFileSelect]
  );

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Remove the data:image/...;base64, prefix
        const base64 = result.split(",")[1];
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  // Audio voice changes when provider changes
  const handleAudioProviderChange = useCallback((provider: AudioProvider) => {
    setAudioProvider(provider);
    setAudioVoice(provider === "gemini" ? "Kore" : "cedar");
  }, []);

  // ── Fetch character names from web search ──
  // Holds the AbortController for the in-flight Auto-detect call so it can be cancelled.
  const charControllerRef = useRef<AbortController | null>(null);

  const cancelFetchCharacters = useCallback(() => {
    charControllerRef.current?.abort();
  }, []);

  const fetchCharacters = useCallback(async () => {
    if (!manhwaName.trim()) return;
    const modelInfo = TEXT_MODELS.find(m => m.id === selectedModel);
    const provider = modelInfo?.provider || "openai";
    const apiKey = getApiKey(provider as "openai" | "anthropic" | "gemini" | "groq");
    if (!apiKey) { setGlobalError("Check your API key in Settings."); return; }

    setGlobalError("");
    setFetchingChars(true);

    // AbortController + timeout so a hung research call can be abandoned.
    const controller = new AbortController();
    charControllerRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: [
            { role: "system", content: "You are a manhwa/manhua/manga expert. The user will give you a title. List ALL characters with their NAME, GENDER, and ROLE in the story. Format each character on one line like: Name (gender) - role. Use the original language names. If you don't know the exact characters, make your best guess based on the title and genre." },
            { role: "user", content: `List all main characters from "${manhwaName}" (${sourceType}). Include: MC, love interests, rivals, villains, side characters. For each: Name (Male/Female) - their role (e.g., MC, ex-girlfriend, rich rival, system voice, best friend).` },
          ],
          provider, apiKey, model: selectedModel,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setGlobalError(friendlyError(res.status, data.error || "Failed to fetch characters."));
        logError("character", "Failed to fetch characters", `HTTP ${res.status}`);
      } else {
        const data = await res.json();
        if (data.reply) {
          setCharacterList(data.reply);
          saveCharacters(manhwaName, data.reply);
          logInfo("character", `Fetched character list for "${manhwaName}"`);
        } else {
          setGlobalError("Auto-detect returned no characters. Enter them manually.");
        }
      }
    } catch (err) {
      // Silent on user-initiated cancel; surface everything else.
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        const message = err instanceof Error ? err.message : "Failed to fetch characters.";
        setGlobalError(message);
        logError("character", "Failed to fetch characters", message);
      }
    } finally {
      clearTimeout(timeoutId);
      charControllerRef.current = null;
      setFetchingChars(false);
    }
  }, [manhwaName, sourceType, selectedModel, saveCharacters]);

  // ── Reset any panel stuck mid-generation back to a recoverable state ──
  // A panel with a script (was generating audio) becomes "audio-failed" so its
  // Retry-audio affordance shows; one with no script becomes "error" + Stopped.
  const resetGeneratingPanels = useCallback(() => {
    setPanels((prev) =>
      prev.map((p) => {
        if (p.status !== "generating-script" && p.status !== "generating-audio") return p;
        if (p.script) {
          return { ...p, status: "audio-failed" as PanelStatus, error: "Stopped — audio not generated." };
        }
        return { ...p, status: "error" as PanelStatus, error: "Stopped." };
      })
    );
  }, []);

  // ── Generate scripts & audio for all panels ──
  const handleGenerateAll = useCallback(async () => {
    if (!manhwaName.trim()) {
      setGlobalError("Please enter the manhwa/manhua name.");
      return;
    }

    const apiKey = getApiKey(modelProvider as "openai" | "anthropic" | "gemini" | "groq");
    if (!apiKey) {
      setGlobalError(`No API key found for ${modelProvider}. Please add it in Settings.`);
      return;
    }

    const audioKey = getApiKey(audioProvider === "gemini" ? "gemini" : "openai");
    if (!audioKey) {
      setGlobalError(`No API key found for ${audioProvider} (audio). Please add it in Settings.`);
      return;
    }

    // Only process panels that have an image AND are not already done
    const toProcess = panels.filter((p) => p.file !== null && p.status !== "done");
    if (toProcess.length === 0) {
      // Check if there are any panels with files at all
      const anyFiles = panels.filter((p) => p.file !== null);
      if (anyFiles.length === 0) {
        setGlobalError("Please upload at least one panel image.");
      } else {
        setGlobalError("All panels are already generated. Add more panels or regenerate individual ones.");
      }
      return;
    }

    setGlobalError("");
    setOutlineWarning("");
    setIsProcessing(true);
    abortRef.current = false;
    setCurrentProcessing(0);
    setTotalToProcess(toProcess.length);

    // One AbortController for the whole run — Stop aborts every in-flight fetch.
    const controller = new AbortController();
    runControllerRef.current = controller;
    const { signal } = controller;

    // ── PASS 1: STORY OUTLINE — scan all panel images first ──
    logInfo("script", `Pass 1: Scanning ${toProcess.length} panels for story outline...`);
    let storyOutline = "";
    let outlineFailures = 0;

    // Build outline from already-done panels
    for (const panel of panels) {
      if (panel.status === "done" && panel.script) {
        storyOutline += `Panel ${panel.id}: ${panel.script.slice(0, 80)}\n`;
      }
    }

    try {
      // Scan NEW panels in batches of 5 for outline
      const BATCH_SIZE = 5;
      for (let batchStart = 0; batchStart < toProcess.length; batchStart += BATCH_SIZE) {
        if (abortRef.current) break;
        const batch = toProcess.slice(batchStart, batchStart + BATCH_SIZE);

        for (const panel of batch) {
          if (abortRef.current) break;
          try {
            const base64Data = await fileToBase64(panel.file!);

            const outlineRes = await fetch("/api/vision", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal,
              body: JSON.stringify({
                provider: modelProvider,
                apiKey,
                model: selectedModel,
                imageBase64: base64Data,
                mimeType: panel.file!.type,
                systemPrompt: `Look at this panel from "${manhwaName}" and write ONE short line (10-15 words max) summarizing what happens. Focus on dialogue, action, reveals. Output ONLY the summary line.`,
              }),
            });

            if (outlineRes.ok) {
              const data = await outlineRes.json();
              storyOutline += `Panel ${panel.id}: ${data.script?.slice(0, 100) || "scene continues"}\n`;
            } else {
              outlineFailures++;
              storyOutline += `Panel ${panel.id}: scene continues\n`;
            }
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") throw err;
            outlineFailures++;
            storyOutline += `Panel ${panel.id}: scene continues\n`;
          }
        }
      }
    } catch (err) {
      // Stop pressed mid-outline → reset silently and bail.
      if (err instanceof DOMException && err.name === "AbortError") {
        resetGeneratingPanels();
        runControllerRef.current = null;
        setIsProcessing(false);
        return;
      }
      throw err;
    }

    // Surface a warning when a meaningful share of the scan failed — otherwise
    // narration is built on "scene continues" placeholders without the user knowing.
    if (outlineFailures > 0 && outlineFailures >= Math.ceil(toProcess.length / 2)) {
      setOutlineWarning(`Story scan failed for ${outlineFailures} of ${toProcess.length} panels — narration quality may suffer. Check your API key/model in Settings.`);
    }

    // Cache for single-panel regenerate so a redo uses the same story context.
    storyOutlineRef.current = storyOutline;
    logInfo("script", `Story outline complete: ${storyOutline.split("\n").filter(l => l.trim()).length} panels scanned`);

    // ── PASS 2: GENERATE SCRIPTS — now AI knows the full story ──
    // Build context from ALREADY DONE panels
    let previousContext = "";
    for (const panel of panels) {
      if (panel.status === "done" && panel.script) {
        previousContext += (previousContext ? "\n" : "") + `[Panel ${panel.id}]: ${panel.script}`;
      }
    }

    // Iterate toProcess directly so progress is the index within the work set —
    // never exceeding totalToProcess, even when "Continue" handles a subset.
    for (let i = 0; i < toProcess.length; i++) {
      if (abortRef.current) break;
      const panel = toProcess[i];
      if (!panel.file) continue;

      const processedCount = i + 1;
      setCurrentProcessing(processedCount);

      // Update status: generating script
      setPanels((prev) =>
        prev.map((p) => (p.id === panel.id ? { ...p, status: "generating-script" as PanelStatus, error: null } : p))
      );

      try {
        // Convert image to base64
        const base64Data = await fileToBase64(panel.file);

        // Call vision API — with full story outline so AI knows what's coming
        const systemPrompt = getPanelNarrationPrompt(
          manhwaName,
          sourceType,
          processedCount,
          toProcess.length,
          language,
          previousContext || undefined,
          storyOutline || undefined,
          characterList || undefined
        );

        const visionRes = await fetch("/api/vision", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({
            provider: modelProvider,
            apiKey,
            model: selectedModel,
            imageBase64: base64Data,
            mimeType: panel.file.type,
            systemPrompt,
          }),
        });

        if (!visionRes.ok) {
          const err = await visionRes.json().catch(() => ({}));
          throw new Error(friendlyError(visionRes.status, err.error || "Vision API failed"));
        }

        const visionData = await visionRes.json();
        let script = visionData.script || "";

        // Try to parse JSON response (new format with newCharacter)
        try {
          const cleaned = script.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
          const parsed = JSON.parse(cleaned);
          if (parsed.script) {
            script = parsed.script;
            // Auto-save new character if detected
            if (parsed.newCharacter && parsed.newCharacter.trim()) {
              setCharacterList((prev) => {
                const updated = prev + (prev.trim() ? "\n" : "") + parsed.newCharacter.trim();
                saveCharacters(manhwaName, updated);
                logInfo("character", `New character auto-detected in panel ${processedCount}: ${parsed.newCharacter.trim()}`);
                return updated;
              });
            }
          }
        } catch {
          // Not JSON — use raw script as-is (fallback)
        }

        // Track usage
        const inputEst = estimateTokens(systemPrompt);
        const outputEst = estimateTokens(script);
        addTextUsage(selectedModel, inputEst, outputEst);
        logAI("script", `Panel ${processedCount} vision script (${outputEst} tokens)`, modelProvider, selectedModel, inputEst, outputEst);

        // Update panel with script
        setPanels((prev) =>
          prev.map((p) => (p.id === panel.id ? { ...p, script, status: "generating-audio" as PanelStatus } : p))
        );

        // Add to context chain for next panel
        previousContext += (previousContext ? "\n\n" : "") + `[Panel ${processedCount}]: ${script}`;

        // Generate audio
        if (abortRef.current) break;

        let audioSuccess = false;
        let audioBlob: Blob | null = null;
        let audioUrl: string | null = null;

        // Try primary provider
        try {
          const audioRes = await fetch("/api/audio", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal,
            body: JSON.stringify({
              script,
              voice: audioVoice,
              provider: audioProvider,
              apiKey: audioKey,
            }),
          });

          if (audioRes.ok) {
            const blob = await audioRes.blob();
            if (blob.size > 0) {
              audioBlob = blob;
              audioUrl = URL.createObjectURL(blob);
              audioSuccess = true;
              addTTSUsage(script.length);
              logAI("audio", `Panel ${processedCount} audio OK (${(blob.size / 1024).toFixed(0)}KB)`, audioProvider, `${audioProvider}-tts`, script.length, 0);
            }
          }
        } catch (audioErr) {
          if (audioErr instanceof DOMException && audioErr.name === "AbortError") throw audioErr;
          logError("audio", `Panel ${processedCount} primary audio failed`, audioErr instanceof Error ? audioErr.message : "Unknown");
        }

        // Fallback: try opposite provider
        if (!audioSuccess && !abortRef.current) {
          const fallbackProvider: AudioProvider = audioProvider === "openai" ? "gemini" : "openai";
          const fallbackVoice = fallbackProvider === "gemini" ? "Kore" : "cedar";
          const fallbackKey = getApiKey(fallbackProvider === "gemini" ? "gemini" : "openai");

          if (fallbackKey) {
            try {
              logInfo("audio", `Panel ${processedCount} falling back to ${fallbackProvider}/${fallbackVoice}`);
              const audioRes = await fetch("/api/audio", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal,
                body: JSON.stringify({
                  script,
                  voice: fallbackVoice,
                  provider: fallbackProvider,
                  apiKey: fallbackKey,
                }),
              });

              if (audioRes.ok) {
                const blob = await audioRes.blob();
                if (blob.size > 0) {
                  audioBlob = blob;
                  audioUrl = URL.createObjectURL(blob);
                  audioSuccess = true;
                  addTTSUsage(script.length);
                  logAI("audio", `Panel ${processedCount} audio OK via fallback (${fallbackProvider})`, fallbackProvider, `${fallbackProvider}-tts`, script.length, 0);
                }
              }
            } catch (fallbackErr) {
              if (fallbackErr instanceof DOMException && fallbackErr.name === "AbortError") throw fallbackErr;
              logError("audio", `Panel ${processedCount} fallback audio also failed`);
            }
          }
        }

        // Script succeeded; audio may not have. Don't mark a no-audio panel "done"
        // with a success icon — use a distinct audio-failed state with a Retry.
        setPanels((prev) =>
          prev.map((p) =>
            p.id === panel.id
              ? {
                  ...p,
                  audioUrl,
                  audioBlob,
                  status: (audioSuccess ? "done" : "audio-failed") as PanelStatus,
                  error: audioSuccess ? null : "Audio generation failed — script saved.",
                }
              : p
          )
        );
      } catch (err) {
        // Stop pressed mid-panel → abort the whole run silently.
        if (err instanceof DOMException && err.name === "AbortError") {
          resetGeneratingPanels();
          runControllerRef.current = null;
          setIsProcessing(false);
          return;
        }
        const message = err instanceof Error ? err.message : "Unknown error";
        logError("script", `Panel ${processedCount} failed: ${message}`, message, modelProvider, selectedModel);
        setPanels((prev) =>
          prev.map((p) =>
            p.id === panel.id ? { ...p, status: "error" as PanelStatus, error: message } : p
          )
        );
        // Still accumulate context from previous panels
      }
    }

    runControllerRef.current = null;
    setIsProcessing(false);
    logInfo("system", `Panel pipeline finished. Processed ${toProcess.length} panels.`);
  }, [manhwaName, sourceType, language, selectedModel, modelProvider, audioProvider, audioVoice, characterList, panels, saveCharacters, resetGeneratingPanels]);

  // ── Regenerate script for a single panel ──
  const handleRegeneratePanel = useCallback(
    async (panelId: number) => {
      const panel = panels.find((p) => p.id === panelId);
      if (!panel?.file) return;

      const apiKey = getApiKey(modelProvider as "openai" | "anthropic" | "gemini" | "groq");
      if (!apiKey) {
        setGlobalError(`No API key found for ${modelProvider}.`);
        return;
      }

      const audioKey = getApiKey(audioProvider === "gemini" ? "gemini" : "openai");

      // Build previous context from preceding panels
      let previousContext = "";
      const panelsWithImages = panels.filter((p) => p.file !== null);
      const panelIndex = panelsWithImages.findIndex((p) => p.id === panelId);

      for (let i = 0; i < panelIndex; i++) {
        const prev = panelsWithImages[i];
        if (prev.script) {
          previousContext += (previousContext ? "\n\n" : "") + `[Panel ${i + 1}]: ${prev.script}`;
        }
      }

      setPanels((prev) =>
        prev.map((p) => (p.id === panelId ? { ...p, status: "generating-script" as PanelStatus, error: null } : p))
      );

      try {
        const base64Data = await fileToBase64(panel.file);
        // Reuse the same characterList + cached story outline as the batch run so a
        // single-panel redo keeps full story context (no degraded re-write).
        const systemPrompt = getPanelNarrationPrompt(
          manhwaName,
          sourceType,
          panelIndex + 1,
          panelsWithImages.length,
          language,
          previousContext || undefined,
          storyOutlineRef.current || undefined,
          characterList || undefined
        );

        const visionRes = await fetch("/api/vision", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: modelProvider,
            apiKey,
            model: selectedModel,
            imageBase64: base64Data,
            mimeType: panel.file.type,
            systemPrompt,
          }),
        });

        if (!visionRes.ok) {
          const err = await visionRes.json().catch(() => ({}));
          throw new Error(friendlyError(visionRes.status, err.error || "Vision API failed"));
        }

        const { script } = await visionRes.json();

        const inputEst = estimateTokens(systemPrompt);
        const outputEst = estimateTokens(script);
        addTextUsage(selectedModel, inputEst, outputEst);
        logAI("script", `Panel ${panelIndex + 1} regenerated (${outputEst} tokens)`, modelProvider, selectedModel, inputEst, outputEst);

        setPanels((prev) =>
          prev.map((p) => (p.id === panelId ? { ...p, script, status: "generating-audio" as PanelStatus } : p))
        );

        // Generate audio
        let audioBlob: Blob | null = null;
        let audioUrl: string | null = null;
        let audioSuccess = false;

        if (audioKey) {
          try {
            const audioRes = await fetch("/api/audio", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ script, voice: audioVoice, provider: audioProvider, apiKey: audioKey }),
            });
            if (audioRes.ok) {
              const blob = await audioRes.blob();
              if (blob.size > 0) {
                audioBlob = blob;
                audioUrl = URL.createObjectURL(blob);
                audioSuccess = true;
                addTTSUsage(script.length);
              }
            }
          } catch {
            // Try fallback
          }

          if (!audioSuccess) {
            const fallbackProvider: AudioProvider = audioProvider === "openai" ? "gemini" : "openai";
            const fallbackVoice = fallbackProvider === "gemini" ? "Kore" : "cedar";
            const fallbackKey = getApiKey(fallbackProvider === "gemini" ? "gemini" : "openai");
            if (fallbackKey) {
              try {
                const audioRes = await fetch("/api/audio", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ script, voice: fallbackVoice, provider: fallbackProvider, apiKey: fallbackKey }),
                });
                if (audioRes.ok) {
                  const blob = await audioRes.blob();
                  if (blob.size > 0) {
                    audioBlob = blob;
                    audioUrl = URL.createObjectURL(blob);
                    audioSuccess = true;
                    addTTSUsage(script.length);
                  }
                }
              } catch {
                // Both failed
              }
            }
          }
        }

        // Revoke old audio URL
        const oldPanel = panels.find((p) => p.id === panelId);
        if (oldPanel?.audioUrl) URL.revokeObjectURL(oldPanel.audioUrl);

        setPanels((prev) =>
          prev.map((p) =>
            p.id === panelId
              ? {
                  ...p,
                  audioUrl,
                  audioBlob,
                  status: (audioSuccess ? "done" : "audio-failed") as PanelStatus,
                  error: audioSuccess ? null : "Audio generation failed — script saved.",
                }
              : p
          )
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        setPanels((prev) =>
          prev.map((p) => (p.id === panelId ? { ...p, status: "error" as PanelStatus, error: message } : p))
        );
      }
    },
    [panels, manhwaName, sourceType, language, selectedModel, modelProvider, audioProvider, audioVoice, characterList]
  );

  // ── Update script text ──
  const handleScriptChange = useCallback((panelId: number, newScript: string) => {
    setPanels((prev) =>
      prev.map((p) => (p.id === panelId ? { ...p, script: newScript } : p))
    );
  }, []);

  // ── Download single audio ──
  const handleDownloadAudio = useCallback((panel: PanelSlot) => {
    if (!panel.audioBlob) return;
    const ext = audioProvider === "gemini" ? "wav" : "mp3";
    const url = URL.createObjectURL(panel.audioBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `panel-${panel.id}-audio.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [audioProvider]);

  // ── Download all audio — one by one like novel page ──
  const handleDownloadAllAudio = useCallback(() => {
    const audioPanels = panels.filter((p) => p.audioBlob !== null);
    if (audioPanels.length === 0) return;
    const ext = audioProvider === "gemini" ? "wav" : "mp3";

    audioPanels.forEach((panel, i) => {
      setTimeout(() => {
        const url = URL.createObjectURL(panel.audioBlob as Blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${manhwaName || "panel"}-${panel.id}-audio.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
      }, i * 300);
    });
  }, [panels, audioProvider, manhwaName]);

  // ── Retry only the audio for a panel whose script already exists ──
  const handleRetryAudio = useCallback(
    async (panelId: number) => {
      const panel = panels.find((p) => p.id === panelId);
      if (!panel?.script) return;

      const audioKey = getApiKey(audioProvider === "gemini" ? "gemini" : "openai");
      if (!audioKey) {
        setGlobalError("Check your API key in Settings.");
        return;
      }

      setPanels((prev) =>
        prev.map((p) => (p.id === panelId ? { ...p, status: "generating-audio" as PanelStatus, error: null } : p))
      );

      const script = panel.script;
      let audioBlob: Blob | null = null;
      let audioUrl: string | null = null;
      let audioSuccess = false;

      try {
        const audioRes = await fetch("/api/audio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ script, voice: audioVoice, provider: audioProvider, apiKey: audioKey }),
        });
        if (audioRes.ok) {
          const blob = await audioRes.blob();
          if (blob.size > 0) {
            audioBlob = blob;
            audioUrl = URL.createObjectURL(blob);
            audioSuccess = true;
            addTTSUsage(script.length);
          }
        }
      } catch {
        // fall through to mark as failed
      }

      // Revoke any stale URL before replacing.
      if (panel.audioUrl) URL.revokeObjectURL(panel.audioUrl);

      setPanels((prev) =>
        prev.map((p) =>
          p.id === panelId
            ? {
                ...p,
                audioUrl: audioSuccess ? audioUrl : null,
                audioBlob: audioSuccess ? audioBlob : null,
                status: (audioSuccess ? "done" : "audio-failed") as PanelStatus,
                error: audioSuccess ? null : "Audio generation failed — script saved.",
              }
            : p
        )
      );
    },
    [panels, audioProvider, audioVoice]
  );

  // ── Copy a panel's script to the clipboard with a transient confirmation ──
  const handleCopyScript = useCallback(async (panel: PanelSlot) => {
    if (!panel.script) return;
    try {
      await navigator.clipboard.writeText(panel.script);
      setCopiedId(panel.id);
      setTimeout(() => setCopiedId((id) => (id === panel.id ? null : id)), 1500);
    } catch {
      setGlobalError("Couldn't copy to clipboard.");
    }
  }, []);

  // ── Export all panel scripts as a single numbered .txt file ──
  const handleExportScripts = useCallback(() => {
    const withScripts = panels.filter((p) => p.script.trim());
    if (withScripts.length === 0) return;
    const body = withScripts
      .map((p) => `Panel ${String(p.id).padStart(2, "0")}\n${p.script.trim()}`)
      .join("\n\n");
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${manhwaName || "panels"}-scripts.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }, [panels, manhwaName]);

  // ── Reorder panels — re-key ids so narration sequence matches visual order ──
  const handleMovePanel = useCallback((panelId: number, direction: -1 | 1) => {
    setPanels((prev) => {
      const idx = prev.findIndex((p) => p.id === panelId);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      // Re-key ids to the new visual order so panel numbers stay sequential.
      return next.map((p, i) => ({ ...p, id: i + 1 }));
    });
  }, []);

  // ── Insert a fresh empty panel directly after the given panel ──
  const handleInsertPanel = useCallback((panelId: number) => {
    setPanels((prev) => {
      if (prev.length >= MAX_PANELS) return prev;
      const idx = prev.findIndex((p) => p.id === panelId);
      if (idx < 0) return prev;
      const next = [...prev];
      next.splice(idx + 1, 0, createEmptyPanel(0));
      return next.map((p, i) => ({ ...p, id: i + 1 }));
    });
  }, []);

  // ── Stop processing — truly abort in-flight fetches and recover panels ──
  const handleStop = useCallback(() => {
    abortRef.current = true;
    // Abort the active run's fetches (vision/audio/outline).
    runControllerRef.current?.abort();
    runControllerRef.current = null;
    // Reset any panel left mid-generation so no spinner is stranded.
    resetGeneratingPanels();
    setIsProcessing(false);
  }, [resetGeneratingPanels]);

  // ── Status icon ── (single-accent: success in bone, failures in the red accent)
  const getStatusIcon = (status: PanelStatus) => {
    switch (status) {
      case "idle":
        return <Clock className="w-4 h-4 text-ash" />;
      case "generating-script":
        return <Loader2 className="w-4 h-4 text-red animate-spin" />;
      case "generating-audio":
        return <Loader2 className="w-4 h-4 text-red animate-spin" />;
      case "done":
        return <CheckCircle className="w-4 h-4 text-bone" />;
      case "audio-failed":
        return <AlertCircle className="w-4 h-4 text-danger" />;
      case "error":
        return <AlertCircle className="w-4 h-4 text-danger" />;
    }
  };

  const getStatusLabel = (status: PanelStatus) => {
    switch (status) {
      case "idle":
        return "Pending";
      case "generating-script":
        return "Generating script...";
      case "generating-audio":
        return "Generating audio...";
      case "done":
        return "Done";
      case "audio-failed":
        return "Audio failed";
      case "error":
        return "Error";
    }
  };

  // ── Check if can generate ──
  const canGenerate =
    manhwaName.trim().length > 0 &&
    panelsWithImages.length > 0 &&
    !isProcessing;

  return (
    <div className="min-h-screen flex flex-col bg-ink text-bone">
      <Header />

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-[1400px] w-full mx-auto px-5 sm:px-8 py-12">
        <BackHome className="mb-10" />

        {/* Title */}
        <div className="mb-12 hair-bottom pb-10">
          <div className="flex items-center gap-4 mb-5">
            <span className="kicker kicker-red">Image → Script → Audio</span>
            <span className="h-px w-12 bg-line-2" />
            <span className="kicker">Studio Tool 01</span>
          </div>
          <div className="flex items-end gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-line text-red">
              <Wand2 className="w-5 h-5" />
            </span>
            <h1 className="display text-[clamp(2.25rem,6vw,4rem)] text-bone">
              Panel Script <span className="em-serif text-red">Writer</span>
            </h1>
          </div>
          <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-bone-dim">
            Drop in your manhwa panels and the studio reads each frame, writes cinematic narration,
            and voices it — panel by panel, so the story flows as one continuous cut.
          </p>
        </div>

        {/* ═══════════════════════════════════════ */}
        {/*  TOP SECTION: INPUTS                    */}
        {/* ═══════════════════════════════════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
          {/* Left column: Name, Source, Language */}
          <div className="panel rounded-sm p-6 space-y-5">
            <h2 className="kicker flex items-center gap-2.5 text-bone">
              <FileText className="w-4 h-4 text-red" />
              Story Details
            </h2>

            {/* Manhwa Name */}
            <div>
              <label className="block text-xs text-bone-dim mb-1.5">
                Manhwa / Manhua Name <span className="text-red">*</span>
              </label>
              <input
                type="text"
                value={manhwaName}
                onChange={(e) => handleManhwaNameChange(e.target.value)}
                placeholder="e.g. Solo Leveling, Tomb Raider King..."
                disabled={isProcessing}
                aria-label="Manhwa name"
                className="field"
              />
            </div>

            {/* Source Type */}
            <div>
              <label className="block text-xs text-bone-dim mb-1.5">
                Source Type
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                disabled={isProcessing}
                aria-label="Source type"
                className="field"
              >
                {SOURCE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* Character List */}
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs text-bone-dim">
                  Characters (names & roles)
                </label>
                {fetchingChars ? (
                  <button
                    onClick={cancelFetchCharacters}
                    className="text-[10px] tracking-[0.12em] uppercase px-2.5 py-1 min-h-[24px] rounded-sm border border-red text-red hover:bg-red/10 transition-colors flex items-center gap-1.5"
                  >
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Cancel
                  </button>
                ) : (
                  <button
                    onClick={fetchCharacters}
                    disabled={!manhwaName.trim() || isProcessing}
                    className="text-[10px] tracking-[0.12em] uppercase px-2.5 py-1 min-h-[24px] rounded-sm border border-line-2 text-bone-dim hover:text-red hover:border-red transition-colors disabled:opacity-30 flex items-center gap-1.5"
                  >
                    <Wand2 className="w-3 h-3" />
                    Auto-detect
                  </button>
                )}
              </div>
              <textarea
                value={characterList}
                onChange={(e) => { setCharacterList(e.target.value); saveCharacters(manhwaName, e.target.value); }}
                placeholder={"Enter character names or click 'Auto-detect':\nLin Xin (Male) - MC, poor guy who gets the system\nLiu Cheng (Female) - ex-girlfriend who dumped MC\nRich Guy (Male) - rival who stole the girlfriend"}
                disabled={isProcessing}
                rows={4}
                aria-label="Character list"
                className="field text-xs leading-relaxed resize-y"
              />
              <p className="text-[10px] text-ash mt-1.5">AI will use these names in every panel script. Edit freely.</p>
            </div>

            {/* Language */}
            <div>
              <label className="block text-xs text-bone-dim mb-1.5">
                Narration Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as "hindi" | "english")}
                disabled={isProcessing}
                className="field"
              >
                <option value="hindi">Hindi</option>
                <option value="english">English</option>
              </select>
            </div>
          </div>

          {/* Right column: Model, Audio provider, Voice */}
          <div className="panel rounded-sm p-6 space-y-5">
            <h2 className="kicker flex items-center gap-2.5 text-bone">
              <Mic className="w-4 h-4 text-red" />
              AI & Audio Settings
            </h2>

            {/* AI Model */}
            <div>
              <label className="block text-xs text-bone-dim mb-1.5">
                AI Model (for vision/script)
              </label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                disabled={isProcessing}
                className="field"
              >
                {TEXT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Audio Provider */}
            <div>
              <label className="block text-xs text-bone-dim mb-1.5">
                Audio Provider
              </label>
              <select
                value={audioProvider}
                onChange={(e) => handleAudioProviderChange(e.target.value as AudioProvider)}
                disabled={isProcessing}
                className="field"
              >
                <option value="openai">OpenAI</option>
                <option value="gemini">Gemini</option>
              </select>
            </div>

            {/* Audio Voice */}
            <div>
              <label className="block text-xs text-bone-dim mb-1.5">
                Audio Voice
              </label>
              <select
                value={audioVoice}
                onChange={(e) => setAudioVoice(e.target.value)}
                disabled={isProcessing}
                className="field"
              >
                {voiceList.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label} — {v.description}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════ */}
        {/*  GLOBAL ERROR                           */}
        {/* ═══════════════════════════════════════ */}
        {globalError && (
          <div className="mb-6 p-4 rounded-sm border border-red/40 bg-red/5 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="kicker text-danger">Error</p>
              <p className="text-sm text-bone-dim mt-1.5">
                {globalError}
                {/* Deep-link to Settings when the failure is auth-related. */}
                {globalError.toLowerCase().includes("api key") && (
                  <>
                    {" "}
                    <Link href="/settings" className="link-underline text-red">Open Settings</Link>
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════ */}
        {/*  OUTLINE-SCAN WARNING (non-fatal)       */}
        {/* ═══════════════════════════════════════ */}
        {outlineWarning && (
          <div className="mb-6 p-4 rounded-sm border border-red/40 bg-red/5 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="kicker text-danger">Story scan warning</p>
              <p className="text-sm text-bone-dim mt-1.5">{outlineWarning}</p>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════ */}
        {/*  PROGRESS BAR                           */}
        {/* ═══════════════════════════════════════ */}
        {isProcessing && (
          <div className="mb-6 panel rounded-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-bone flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-red" />
                Processing panel {Math.min(currentProcessing, totalToProcess)}/{totalToProcess}...
              </p>
            </div>
            <div className="w-full bg-surface-2 rounded-sm h-1.5 overflow-hidden">
              <div
                className="h-full bg-red transition-all duration-500"
                style={{ width: `${totalToProcess > 0 ? Math.min(100, (currentProcessing / totalToProcess) * 100) : 0}%` }}
              />
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════ */}
        {/*  ACTION BUTTONS                         */}
        {/* ═══════════════════════════════════════ */}
        <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
          <RunStopButton
            running={isProcessing}
            onRun={handleGenerateAll}
            onStop={handleStop}
            disabled={!canGenerate}
            runningLabel={`Stop (${Math.min(currentProcessing, totalToProcess)}/${totalToProcess})`}
            idleIcon={<Wand2 className="w-5 h-5" />}
            idleLabel={
              panels.some((p) => p.status === "done") && panels.some((p) => p.file && p.status !== "done")
                ? `Continue (${panels.filter((p) => p.file && p.status !== "done").length} remaining)`
                : "Generate Scripts & Audio"
            }
          />

          {hasAnyScript && (
            <button
              onClick={handleExportScripts}
              disabled={isProcessing}
              className="btn btn-ghost disabled:opacity-30"
            >
              <FileText className="w-4 h-4" />
              Export Scripts
            </button>
          )}

          {hasAnyAudio && (
            <button
              onClick={handleDownloadAllAudio}
              disabled={isProcessing}
              className="btn btn-ghost disabled:opacity-30"
            >
              <Download className="w-4 h-4" />
              Download All Audio
            </button>
          )}
        </div>

        {/* ═══════════════════════════════════════ */}
        {/*  PANEL GRID                             */}
        {/* ═══════════════════════════════════════ */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mb-8">
          {panels.map((panel) => (
            <div
              key={panel.id}
              className="panel panel-hover rounded-sm overflow-hidden flex flex-col"
            >
              {/* Panel Header */}
              <div className="flex items-center justify-between px-4 py-3 hair-bottom">
                <div className="flex items-center gap-2.5">
                  <span className="index-num text-xs font-bold text-red">
                    {String(panel.id).padStart(2, "0")}
                  </span>
                  <span className="kicker !text-[0.625rem] text-ash">
                    {getStatusLabel(panel.status)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {getStatusIcon(panel.status)}
                  {!isProcessing && (
                    <>
                      {/* Reorder — re-keys ids so narration sequence matches order */}
                      <button
                        onClick={() => handleMovePanel(panel.id, -1)}
                        disabled={panel.id === 1}
                        className="p-1 rounded-sm text-ash hover:text-red transition-colors disabled:opacity-25 disabled:hover:text-ash"
                        title="Move panel up"
                        aria-label={`Move panel ${panel.id} up`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleMovePanel(panel.id, 1)}
                        disabled={panel.id === panels.length}
                        className="p-1 rounded-sm text-ash hover:text-red transition-colors disabled:opacity-25 disabled:hover:text-ash"
                        title="Move panel down"
                        aria-label={`Move panel ${panel.id} down`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {/* Insert a fresh panel right after this one */}
                      {panels.length < MAX_PANELS && (
                        <button
                          onClick={() => handleInsertPanel(panel.id)}
                          className="p-1 rounded-sm text-ash hover:text-red transition-colors"
                          title="Insert panel after"
                          aria-label={`Insert panel after panel ${panel.id}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {panel.file && (
                        <button
                          onClick={() => handleRemoveImage(panel.id)}
                          className="p-1 rounded-sm text-ash hover:text-red transition-colors"
                          title="Remove image"
                          aria-label={`Remove panel ${panel.id} image`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Upload Area / Image Preview */}
              <div className="p-4 flex-1 flex flex-col">
                {!panel.file ? (
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`Upload image for panel ${panel.id}`}
                    onClick={() => fileInputRefs.current[panel.id]?.click()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        fileInputRefs.current[panel.id]?.click();
                      }
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDrop(panel.id, e)}
                    className="group flex-1 min-h-[160px] border border-dashed border-line-2 rounded-sm flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-red transition-colors"
                  >
                    <Upload className="w-7 h-7 text-ash transition-colors group-hover:text-red" />
                    <div className="text-center">
                      <p className="text-sm text-bone-dim">
                        Click to upload or drag & drop
                      </p>
                      <p className="kicker !text-[0.5625rem] mt-1.5 text-ash">
                        PNG · JPG · WebP
                      </p>
                    </div>
                    <input
                      ref={(el) => { fileInputRefs.current[panel.id] = el; }}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileSelect(panel.id, file);
                        e.target.value = "";
                      }}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Image Preview */}
                    <div className="relative rounded-sm overflow-hidden border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={panel.previewUrl || ""}
                        alt={`Panel ${panel.id}`}
                        className="w-full h-auto max-h-[250px] object-contain bg-ink-2"
                      />
                    </div>

                    {/* Script */}
                    {panel.script && (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="kicker !text-[0.625rem] kicker-red flex items-center gap-1.5">
                            <FileText className="w-3 h-3" />
                            Script
                          </label>
                          <div className="flex items-center gap-1">
                            {/* Copy script to clipboard with transient confirmation */}
                            <button
                              onClick={() => handleCopyScript(panel)}
                              className="text-xs text-bone-dim hover:text-red flex items-center gap-1.5 px-1.5 py-1 min-h-[24px] rounded-sm transition-colors"
                              title="Copy script"
                              aria-label={`Copy panel ${panel.id} script`}
                            >
                              {copiedId === panel.id ? <Check className="w-3 h-3 text-bone" /> : <Copy className="w-3 h-3" />}
                              {copiedId === panel.id ? "Copied" : "Copy"}
                            </button>
                            {/* Full redo available once a panel reaches a terminal state */}
                            {(panel.status === "done" || panel.status === "audio-failed" || panel.status === "error") && !isProcessing && (
                              <button
                                onClick={() => handleRegeneratePanel(panel.id)}
                                className="text-xs text-bone-dim hover:text-red flex items-center gap-1.5 px-1.5 py-1 min-h-[24px] -mr-1.5 rounded-sm transition-colors"
                                title="Regenerate script & audio"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Redo
                              </button>
                            )}
                          </div>
                        </div>
                        <textarea
                          value={panel.script}
                          onChange={(e) => handleScriptChange(panel.id, e.target.value)}
                          rows={4}
                          className="field text-xs leading-relaxed resize-y"
                        />
                      </div>
                    )}

                    {/* Audio */}
                    {panel.audioUrl && (
                      <div>
                        <label className="kicker !text-[0.625rem] flex items-center gap-1.5 mb-1.5 text-bone-dim">
                          <Mic className="w-3 h-3 text-red" />
                          Audio
                        </label>
                        <div className="flex items-center gap-2">
                          <audio
                            src={panel.audioUrl}
                            controls
                            className="flex-1 h-8"
                            style={{ minWidth: 0, accentColor: "var(--red)" }}
                          />
                          <button
                            onClick={() => handleDownloadAudio(panel)}
                            className="p-2 rounded-sm border border-line text-bone-dim hover:text-red hover:border-red transition-colors shrink-0"
                            title="Download audio"
                            aria-label={`Download panel ${panel.id} audio`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Error / partial-failure — never a green success, always a clear retry */}
                    {panel.error && (
                      <div className="space-y-2">
                        <p className="text-xs text-danger flex items-start gap-1.5">
                          <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                          <span>
                            {panel.error}
                            {panel.error.toLowerCase().includes("api key") && (
                              <>
                                {" "}
                                <Link href="/settings" className="link-underline text-red">Open Settings</Link>
                              </>
                            )}
                          </span>
                        </p>
                        {!isProcessing && (
                          <div className="flex items-center gap-2">
                            {/* Audio-only retry (lighter) when the script is intact */}
                            {panel.status === "audio-failed" && panel.script && (
                              <button
                                onClick={() => handleRetryAudio(panel.id)}
                                className="text-xs text-bone-dim hover:text-red flex items-center gap-1.5 px-2 py-1 min-h-[28px] rounded-sm border border-line-2 hover:border-red transition-colors"
                                title="Retry audio only"
                              >
                                <Mic className="w-3 h-3" />
                                Retry audio
                              </button>
                            )}
                            {/* Full retry — regenerate script (+ audio) from scratch */}
                            {panel.file && (
                              <button
                                onClick={() => handleRegeneratePanel(panel.id)}
                                className="text-xs text-bone-dim hover:text-red flex items-center gap-1.5 px-2 py-1 min-h-[28px] rounded-sm border border-line-2 hover:border-red transition-colors"
                                title="Retry from scratch"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Retry
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Add Panel / Bulk Upload Buttons */}
          {panels.length < MAX_PANELS && !isProcessing && (
            <div className="rounded-sm border border-dashed border-line-2 min-h-[200px] flex flex-col items-center justify-center gap-4 transition-colors hover:border-red">
              {/* Bulk Upload — select all images at once */}
              <input
                ref={bulkInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleBulkUpload}
                className="hidden"
              />
              <button
                onClick={() => bulkInputRef.current?.click()}
                className="flex flex-col items-center gap-2 cursor-pointer group px-6 py-4 rounded-sm border border-line hover:border-red transition-colors"
              >
                <Upload className="w-5 h-5 text-bone-dim transition-colors group-hover:text-red" />
                <span className="kicker !text-[0.625rem] text-bone transition-colors group-hover:text-red">
                  Upload All Panels At Once
                </span>
                <span className="text-[10px] text-ash">Select multiple images — auto-fills panels</span>
              </button>

              {/* Single Panel Add */}
              <button
                onClick={handleAddPanel}
                className="flex items-center gap-2 cursor-pointer group px-4 py-2 rounded-sm transition-colors"
              >
                <Plus className="w-4 h-4 text-ash group-hover:text-red transition-colors" />
                <span className="text-xs text-bone-dim group-hover:text-red transition-colors">
                  Add Single Panel ({panels.length}/{MAX_PANELS})
                </span>
              </button>
            </div>
          )}
        </div>

        {/* ═══════════════════════════════════════ */}
        {/*  EMPTY STATE                            */}
        {/* ═══════════════════════════════════════ */}
        {panelsWithImages.length === 0 && !isProcessing && panels.every((p) => p.status === "idle") && (
          <div className="text-center py-16 hair-top">
            <div className="w-14 h-14 rounded-sm border border-line flex items-center justify-center mx-auto mb-5 text-red">
              <ImageIcon className="w-6 h-6" />
            </div>
            <h3 className="font-display text-xl font-bold text-bone mb-2">
              Upload your manhwa panels
            </h3>
            <p className="text-sm leading-relaxed text-bone-dim max-w-lg mx-auto">
              Drop panel images into the slots above. The studio reads each panel,
              writes a narration script, and generates audio — all in sequence so the story flows naturally.
            </p>
          </div>
        )}

        {/* ═══════════════════════════════════════ */}
        {/*  COMPLETION SUMMARY                     */}
        {/* ═══════════════════════════════════════ */}
        {!isProcessing && allDone && panelsWithImages.length > 0 && (
          <div className="panel rounded-sm p-6 text-center mb-8">
            {audioFailedCount > 0 ? (
              <AlertCircle className="w-7 h-7 text-danger mx-auto mb-3" />
            ) : (
              <CheckCircle className="w-7 h-7 text-bone mx-auto mb-3" />
            )}
            <h3 className="font-display text-lg font-bold text-bone mb-1.5">
              {audioFailedCount > 0 ? "Panels processed — some audio failed" : "All panels processed"}
            </h3>
            <p className="text-sm text-bone-dim">
              {audioFailedCount > 0 ? (
                <>
                  {doneCount} of {panelsWithImages.length} panel{panelsWithImages.length !== 1 ? "s" : ""} have audio.
                  Use &ldquo;Retry audio&rdquo; on the {audioFailedCount} that failed, then download all audio.
                </>
              ) : (
                <>
                  {panelsWithImages.length} panel{panelsWithImages.length !== 1 ? "s" : ""} complete.
                  Edit scripts, regenerate individual panels, or download all audio.
                </>
              )}
            </p>
          </div>
        )}
      </main>

      <footer className="hair-top py-8 text-center">
        <p className="kicker !text-[0.625rem] text-ash">
          REKVON Studio — Panel Script Writer
        </p>
      </footer>
    </div>
  );
}
