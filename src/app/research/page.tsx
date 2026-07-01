"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Header from "@/components/Header";
import BackHome from "@/components/BackHome";
import { getApiKey } from "@/lib/api-keys";
import { addTextUsage, addTTSUsage, estimateTokens } from "@/lib/usage";
import { logAI, logError } from "@/lib/logger";
import {
  Send, Loader2, Tv, Globe, Trash2, BookOpen, User, Bot,
  Zap, Gauge, Crown, ChevronUp, Cpu, Plus, Check,
  Hammer, Settings, Paperclip, X, FileText,
  Image as ImageIcon, Video, FolderOpen, Lightbulb,
  Volume2, Play, Pause, Download, MessageSquare,
  PenLine, Trash, PlusCircle, Menu, Link2,
  Square, AlertCircle, RefreshCw, Copy,
  PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import Link from "next/link";

// ── Types ──
const CHANNEL_HANDLE = "@Shadow_Senpai_0p";
const CHANNEL_ID = "UCOwyaHluHP746feAYi0qhDA";

type MediaStatus = "pending" | "ready" | "error";
interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  action?: "audio";
  actionData?: string;
  audioUrl?: string;
  audioStatus?: MediaStatus;
  audioError?: string;
  // [GENERATE_IMAGE: …] capability
  imagePrompt?: string;
  imageUrl?: string;
  imageStatus?: MediaStatus;
  imageError?: string;
  // Failed turn — rendered as an error card with Retry instead of a normal bubble.
  error?: string;
  errorDetail?: string;
  retryInput?: string;
}
type AIChoice = "claude" | "openai" | "gemini" | "groq";
type QualityLevel = "high" | "medium" | "low";

interface UploadedFile {
  id: string;
  name: string;
  type: string;          // "image" | "video" | "file" (for the icon)
  size: string;
  kind: "image" | "text" | "unsupported";
  // image → raw base64 (no data: prefix) + mime; text → decoded contents
  base64?: string;
  mimeType?: string;
  text?: string;
}

// Stable id for each message so async results (audio/image) attach to the right
// one regardless of intervening state changes. crypto.randomUUID where available.
function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Friendly mapping for provider failures. Keeps raw text for a "details" toggle.
function friendlyError(raw: string): { msg: string; needsKey?: boolean } {
  const l = (raw || "").toLowerCase();
  if (l.includes("401") || l.includes("403") || l.includes("invalid") && l.includes("key") || l.includes("unauthorized") || l.includes("authentication") || l.includes("api key"))
    return { msg: "Check your API key in Settings", needsKey: true };
  if (l.includes("429") || l.includes("rate limit") || l.includes("rate_limit") || l.includes("quota") || l.includes("exceeded") || l.includes("too many requests") || l.includes("resource_exhausted"))
    return { msg: "Rate limited — try again shortly" };
  return { msg: raw || "Something went wrong" };
}

interface ChatSession { id: string; title: string; messages: ChatMessage[]; createdAt: number; }

// ── History localStorage ──
const HISTORY_KEY = "ss_research_history";
function loadHistory(): ChatSession[] {
  try {
    const parsed: ChatSession[] = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    // Backfill ids for messages persisted before stable ids existed, and drop any
    // stale blob/data URLs that don't survive a reload.
    return parsed.map(s => ({
      ...s,
      messages: (s.messages || []).map(m => ({
        ...m,
        id: m.id || newId(),
        audioUrl: undefined,
        audioStatus: m.audioStatus === "ready" ? undefined : m.audioStatus,
        imageUrl: undefined,
        imageStatus: m.imageStatus === "ready" ? "pending" : m.imageStatus,
      })),
    }));
  } catch { return []; }
}
function saveHistory(h: ChatSession[]) { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); } catch {} }

// ── Constants ──
const AI_OPTIONS: { id: AIChoice; label: string; icon: string; provider: string; models: Record<QualityLevel, string> }[] = [
  { id: "claude", label: "Claude", icon: "C", provider: "anthropic", models: { high: "claude-opus-4-6", medium: "claude-sonnet-4-6", low: "claude-haiku-4-5" } },
  { id: "openai", label: "OpenAI", icon: "O", provider: "openai", models: { high: "gpt-5.4", medium: "gpt-4.1", low: "gpt-4o-mini" } },
  { id: "gemini", label: "Gemini", icon: "G", provider: "gemini", models: { high: "gemini-2.5-pro", medium: "gemini-2.5-flash", low: "gemini-2.5-flash-lite" } },
  { id: "groq", label: "Groq · Free", icon: "Q", provider: "groq", models: { high: "openai/gpt-oss-120b", medium: "llama-3.3-70b-versatile", low: "llama-3.1-8b-instant" } },
];
const QUALITY_OPTIONS: { id: QualityLevel; label: string; icon: React.ReactNode; desc: string }[] = [
  { id: "high", label: "High Quality", icon: <Crown className="w-3.5 h-3.5" />, desc: "Best output, slower" },
  { id: "medium", label: "Balanced", icon: <Gauge className="w-3.5 h-3.5" />, desc: "Good quality, normal" },
  { id: "low", label: "Fast", icon: <Zap className="w-3.5 h-3.5" />, desc: "Quick, cheaper" },
];
const FEATURES = [
  { id: "youtube", label: "YouTube Channel", icon: <Tv className="w-3.5 h-3.5" />, desc: "Analyze your channel" },
  { id: "web", label: "Web Research", icon: <Globe className="w-3.5 h-3.5" />, desc: "Trends & latest" },
  { id: "novels", label: "Manhwa Database", icon: <BookOpen className="w-3.5 h-3.5" />, desc: "Novel recommendations" },
  { id: "lightnovels", label: "Light Novels", icon: <FileText className="w-3.5 h-3.5" />, desc: "Underrated & hidden gems" },
];
const BUILD_OPTIONS = [
  { id: "full", label: "Full Studio", desc: "Script + Audio + Images", href: "/novel", icon: <Hammer className="w-3.5 h-3.5" /> },
  { id: "script", label: "Script Rewriter", desc: "Rewrite or generate", href: "/rewriter", icon: <FileText className="w-3.5 h-3.5" /> },
  { id: "top10", label: "Top 10 List", desc: "Anime list scripts", href: "/top10", icon: <FileText className="w-3.5 h-3.5" /> },
  { id: "audio", label: "Audio Generator", desc: "AI voiceover", href: "/audio", icon: <Volume2 className="w-3.5 h-3.5" /> },
  { id: "settings", label: "Settings", desc: "Keys, currency", href: "/settings", icon: <Settings className="w-3.5 h-3.5" /> },
];
const SUGGESTIONS = ["Recommend 10 CEO romance manhwa for YouTube","Top trending revenge romance manhwa 2026","Analyze my YouTube channel","Best manhwa with hidden identity reveal","Make me a script for Solo Leveling","Generate audio for my latest script","What topics get most views in anime niche?","Compare Chinese vs Korean romance manhwa"];

// ── System prompt (same as before, abbreviated reference) ──
const SYSTEM_PROMPT = `You are REKVON Studio AI — an elite assistant for an anime/manhwa YouTube creator.

CAPABILITIES: Script writing (pure voiceover, no formatting, any language, ~150 words/min), Script rewriting (never copy, faithful), Top 10 lists (countdown #10→#1), Audio generation (add [GENERATE_AUDIO] tag), Image generation (add [GENERATE_IMAGE: description]), Novel video creation, Research & recommendations (10+ per request), YouTube channel analysis.

CHANNEL: REKVON (${CHANNEL_HANDLE}, ${CHANNEL_ID}). Videos: Top 10 Anime Movies, Top 10 Overpowered MC 2026, Top 10 Romance Anime 2026, Silent Girl Loves Him Secretly, MERCENARY COMBAT TACTICS, Top 10 Best Anime 2026, Top 10 Winter 2025 Romance, Underrated Fantasy, Romance Childhood Friend Falls, Most Underrated, Anticipated 2026, Psychological Dark Anime.

GENRES: CEO romance, revenge drama, contract marriage, hidden identity, betrayal, cultivation, reincarnation, villainess rebirth, cold male lead, school romance, action romance.

RULES: Always ask permission before creating. Scripts must be production-ready. Match user's language. Never generic — be specific to REKVON's niche. For audio add [GENERATE_AUDIO]. For images add [GENERATE_IMAGE: description].

OUTPUT FORMAT RULES (CRITICAL):
- Keep responses CLEAN and CONCISE. No walls of text.
- For recommendations, use this SHORT format only:
  1. **Title** — Genre tags — 1 sentence plot — 1 sentence why good for YouTube
  2. **Title** — Genre tags — 1 sentence plot — 1 sentence why good for YouTube
- Do NOT use emoji ratings like 🔥🔥🔥. Just say "High potential" or "Proven performer".
- Do NOT write multi-paragraph explanations for each recommendation. Keep each to 2-3 lines MAX.
- Do NOT repeat the genre/format in different ways. Say it once.
- Use bullet points and short lines. Readers scan, they don't read essays.
- For analysis/advice: short paragraphs (2-3 sentences each), use bold for key points.
- For scripts: write the full script (this is the only time you can be long).
- Total response should fit on one screen when possible. If giving 10 recommendations, the whole list should be readable in under 30 seconds.`;

// ── Lightweight markdown for assistant replies ──────────────────────────────
// The model is prompted to use **bold**, numbered/bulleted lists and the
// occasional separator. Rendering that raw (whitespace-pre-wrap) leaked literal
// "**", stray "═══" rules and run-together lists into the chat. This parses the
// common subset into clean nodes — no dependency, single-accent styling.
function renderInline(text: string, keyBase: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*|`([^`]+)`)/g;
  let last = 0;
  let i = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const key = `${keyBase}-${i++}`;
    if (m[2] !== undefined) nodes.push(<strong key={key} className="font-semibold text-bone">{m[2]}</strong>);
    else if (m[3] !== undefined) nodes.push(<strong key={key} className="font-semibold text-bone">{m[3]}</strong>);
    else if (m[4] !== undefined) nodes.push(<em key={key} className="italic text-bone">{m[4]}</em>);
    else if (m[5] !== undefined) nodes.push(<code key={key} className="rounded bg-bone/[0.07] px-1 py-0.5 font-mono text-[0.85em] text-bone">{m[5]}</code>);
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function MessageContent({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let list: { type: "ul" | "ol"; items: { num?: string; text: string }[] } | null = null;

  const flush = () => {
    if (!list) return;
    const cur = list;
    const k = `b-${blocks.length}`;
    if (cur.type === "ol") {
      blocks.push(
        <ol key={k} className="my-2 space-y-1.5">
          {cur.items.map((it, j) => (
            <li key={j} className="flex gap-2.5">
              <span className="tnum shrink-0 font-semibold text-red">{it.num}.</span>
              <span className="flex-1">{renderInline(it.text, `${k}-${j}`)}</span>
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={k} className="my-2 space-y-1.5">
          {cur.items.map((it, j) => (
            <li key={j} className="flex gap-2.5">
              <span className="mt-[0.45rem] h-1 w-1 shrink-0 rounded-full bg-red" />
              <span className="flex-1">{renderInline(it.text, `${k}-${j}`)}</span>
            </li>
          ))}
        </ul>
      );
    }
    list = null;
  };

  lines.forEach((raw, idx) => {
    const line = raw.replace(/\s+$/, "");
    const ol = line.match(/^\s*(\d+)\.\s+(.*)$/);
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    const h = line.match(/^\s*(#{1,3})\s+(.*)$/);
    const hr = /^\s*([═─*_=-]\s*){3,}$/.test(line);

    if (ol) {
      if (!list || list.type !== "ol") { flush(); list = { type: "ol", items: [] }; }
      list.items.push({ num: ol[1], text: ol[2] });
      return;
    }
    if (ul) {
      if (!list || list.type !== "ul") { flush(); list = { type: "ul", items: [] }; }
      list.items.push({ text: ul[1] });
      return;
    }
    flush();
    if (hr) { blocks.push(<hr key={`b-${blocks.length}`} className="my-3 border-line" />); return; }
    if (h) { blocks.push(<p key={`b-${blocks.length}`} className="mt-3 mb-1 font-display text-[0.95rem] font-bold text-bone">{renderInline(h[2], `h-${idx}`)}</p>); return; }
    if (line.trim() === "") { if (blocks.length) blocks.push(<div key={`b-${blocks.length}`} className="h-1.5" />); return; }
    blocks.push(<p key={`b-${blocks.length}`} className="my-1 leading-relaxed">{renderInline(line, `p-${idx}`)}</p>);
  });
  flush();

  return <div className="text-sm leading-relaxed text-bone">{blocks}</div>;
}

// ══════════════════════════════════
export default function ResearchPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedAI, setSelectedAI] = useState<AIChoice>("claude");
  const [quality, setQuality] = useState<QualityLevel>("medium");
  const [enabledFeatures, setEnabledFeatures] = useState<Set<string>>(new Set());
  const [mounted, setMounted] = useState(false);

  const [showModelMenu, setShowModelMenu] = useState(false);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showFeatureMenu, setShowFeatureMenu] = useState(false);
  const [showBuildMenu, setShowBuildMenu] = useState(false);
  const [showYTMenu, setShowYTMenu] = useState(false);
  const [ytLink, setYtLink] = useState("");
  const [ytLinks, setYtLinks] = useState<string[]>([]);
  const [showWebMenu, setShowWebMenu] = useState(false);
  const [webLink, setWebLink] = useState("");
  const [webLinks, setWebLinks] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  // Attachments now carry their content so they actually get sent: images keep
  // base64 (→ /api/vision), text files keep their decoded text (inlined into the
  // message). `kind` distinguishes how each is used downstream.
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Abort controller for the in-flight send (research + enrichment fetches).
  const abortRef = useRef<AbortController | null>(null);

  // History
  const [history, setHistory] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  // Default hidden so the chat column is full-width at <lg (390px); opened as a
  // drawer on mobile and shown inline on desktop (set true at lg on mount).
  const [showHistory, setShowHistory] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Two-step confirm for clearing the active chat (it's auto-saved to History,
  // but the red Trash2 shouldn't wipe the view on a single click).
  const [confirmClear, setConfirmClear] = useState(false);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [playingAudioIdx, setPlayingAudioIdx] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Trigger that last opened a pill menu, so Escape can return focus to it.
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  useEffect(() => {
    setMounted(true);
    // Auto-select the first provider the user actually has a key for, so the
    // composer is usable on load. Includes Groq — the free path — so someone
    // with only a Groq key isn't stuck on a disabled default.
    if (getApiKey("anthropic")) setSelectedAI("claude");
    else if (getApiKey("openai")) setSelectedAI("openai");
    else if (getApiKey("gemini")) setSelectedAI("gemini");
    else if (getApiKey("groq")) setSelectedAI("groq");
    setHistory(loadHistory());
    // Show the history column inline on desktop; keep it a closed drawer on mobile.
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) {
      setShowHistory(true);
    }
  }, []);

  // Save current session to history whenever messages change
  useEffect(() => {
    if (!mounted || messages.length === 0) return;
    const h = loadHistory();
    if (currentSessionId) {
      const idx = h.findIndex(s => s.id === currentSessionId);
      if (idx >= 0) { h[idx].messages = messages; }
      else { h.unshift({ id: currentSessionId, title: messages[0]?.content.slice(0, 40) || "New Chat", messages, createdAt: Date.now() }); }
    } else {
      const id = Date.now().toString(36);
      setCurrentSessionId(id);
      h.unshift({ id, title: messages[0]?.content.slice(0, 40) || "New Chat", messages, createdAt: Date.now() });
    }
    saveHistory(h);
    setHistory(h);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  const closeAllMenus = () => { setShowModelMenu(false); setShowQualityMenu(false); setShowFeatureMenu(false); setShowBuildMenu(false); setShowYTMenu(false); setShowWebMenu(false); };
  const menuRef = useRef<HTMLDivElement>(null);
  const anyMenuOpen = showModelMenu||showQualityMenu||showFeatureMenu||showBuildMenu||showYTMenu||showWebMenu;
  useEffect(() => {
    if (anyMenuOpen) {
      const handler = (e: MouseEvent) => {
        // Don't close if clicking inside a pill menu
        if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
        closeAllMenus();
      };
      // Escape closes the open menu and returns focus to the pill that opened it.
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          closeAllMenus();
          menuTriggerRef.current?.focus();
        }
      };
      const t = setTimeout(() => document.addEventListener("click", handler), 100);
      document.addEventListener("keydown", onKey);
      return () => { clearTimeout(t); document.removeEventListener("click", handler); document.removeEventListener("keydown", onKey); };
    }
  }, [anyMenuOpen]);

  // Escape also closes the mobile drawers (history / ideas / files).
  useEffect(() => {
    if (!showHistory && !showSuggestions && !showUpload) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (anyMenuOpen) return; // let the pill-menu handler take this Escape first
      if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) return;
      setShowHistory(false); setShowSuggestions(false); setShowUpload(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showHistory, showSuggestions, showUpload, anyMenuOpen]);

  useEffect(() => () => { if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current); if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current); if (clearTimerRef.current) clearTimeout(clearTimerRef.current); }, []);

  const toggleFeature = (id: string) => setEnabledFeatures(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const getConfig = () => { const ai = AI_OPTIONS.find(a => a.id === selectedAI)!; const k = getApiKey(ai.provider as "openai"|"anthropic"|"gemini"|"groq"); return k ? { provider: ai.provider, model: ai.models[quality], apiKey: k } : null; };

  const buildSystem = () => {
    let s = SYSTEM_PROMPT;
    if (enabledFeatures.has("youtube")) s += "\n\n[YOUTUBE MODE ACTIVE: Focus on REKVON's channel, analyze videos, suggest improvements, give SEO tips]";
    if (enabledFeatures.has("web")) s += "\n\n[WEB RESEARCH ACTIVE: Give latest trends, popular series, upcoming releases with specific names]";
    if (enabledFeatures.has("novels")) s += "\n\n[MANHWA DB ACTIVE: 10+ recommendations per request with name, genre, plot, YouTube potential, similar titles]";
    if (enabledFeatures.has("lightnovels")) s += `\n\n═══ LIGHT NOVEL MODE ACTIVE ═══
Expert in Japanese light novels, Chinese web novels, Korean web novels. Focus on:
- Underrated and hidden gem light novels that most people don't know about
- Completed light novels with good endings
- Light novels with anime adaptations coming soon
- Isekai, romance, fantasy, action, psychological light novels
- Compare light novel vs manga/anime versions
- Recommend based on: title, author, volumes, status, plot (2 sentences), why it's underrated, YouTube recap potential
- Know the difference: Light Novel (Japanese LN), Web Novel (WN), Chinese Novel (CN), Korean Novel (KN)`;
    if (ytLinks.length > 0) s += `\n\n═══ YOUTUBE REFERENCE VIDEOS ═══\nThe user wants to make videos LIKE these reference videos. Analyze the style, format, genre, and content type of these videos and use them as inspiration:\n${ytLinks.map((l, i) => `${i + 1}. ${l}`).join("\n")}\nWhen creating scripts or giving advice, match the style and format of these reference videos.`;
    return s;
  };

  // Target the owning message by stable id, not numeric index — so the audio
  // attaches to the correct message even if state shifted while in flight.
  const generateAudio = useCallback(async (scriptText: string, msgId: string) => {
    const ak = getApiKey("openai") || getApiKey("gemini");
    if (!ak) {
      setMessages(prev => prev.map(m => m.id === msgId ? { ...m, audioStatus: "error", audioError: "Add an OpenAI or Gemini key in Settings to generate voiceover" } : m));
      return;
    }
    const prov = getApiKey("openai") ? "openai" : "gemini";
    const voice = typeof window !== "undefined" ? localStorage.getItem("manhuascript_default_voice") || "cedar" : "cedar";
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, audioStatus: "pending", audioError: undefined } : m));
    try {
      const res = await fetch("/api/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ script: scriptText, voice, provider: prov, apiKey: ak }) });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e?.error || res.statusText);
      }
      const blob = await res.blob(); const url = URL.createObjectURL(blob);
      setMessages(prev => prev.map(m => m.id === msgId ? { ...m, audioUrl: url, audioStatus: "ready", audioError: undefined } : m));
      addTTSUsage(scriptText.length);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : "Voiceover failed";
      setMessages(prev => prev.map(m => m.id === msgId ? { ...m, audioStatus: "error", audioError: friendlyError(raw).msg } : m));
      logError("research", "Audio generation failed", raw, prov);
    }
  }, []);

  // [GENERATE_IMAGE: …] capability — POST the description to /api/novel/image
  // (returns { imageUrl }). Targets the owning message by id.
  const generateImage = useCallback(async (imgPrompt: string, msgId: string) => {
    const openaiKey = getApiKey("openai") || undefined;
    const geminiKey = getApiKey("gemini") || undefined;
    if (!openaiKey && !geminiKey) {
      setMessages(prev => prev.map(m => m.id === msgId ? { ...m, imageStatus: "error", imageError: "Add an OpenAI or Gemini key in Settings to generate images" } : m));
      return;
    }
    const provider = openaiKey ? "openai" : "gemini";
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, imageStatus: "pending", imageError: undefined } : m));
    try {
      const res = await fetch("/api/novel/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: imgPrompt, provider, apiKey: openaiKey || geminiKey, geminiKey, openaiKey }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e?.error || res.statusText);
      }
      const data = await res.json();
      if (!data.imageUrl) throw new Error("No image returned");
      setMessages(prev => prev.map(m => m.id === msgId ? { ...m, imageUrl: data.imageUrl, imageStatus: "ready", imageError: undefined } : m));
      logAI("research", "Image generated", data.usedProvider || provider, data.usedModel || "");
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : "Image generation failed";
      setMessages(prev => prev.map(m => m.id === msgId ? { ...m, imageStatus: "error", imageError: friendlyError(raw).msg } : m));
      logError("research", "Image generation failed", raw, provider);
    }
  }, []);

  const copyMessage = useCallback((id: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      setCopiedId(id);
      copiedTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
    }).catch(() => {});
  }, []);

  // Fetch YouTube video info from oembed. Returns null on failure so the caller
  // can count the failures and surface a notice (instead of silently degrading).
  const fetchYTInfo = async (url: string, signal?: AbortSignal): Promise<string | null> => {
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, { signal });
    if (res.ok) { const d = await res.json(); return `"${d.title}" by ${d.author_name}`; }
    return null;
  };

  // Build base64 + text context from current attachments. Images are sent to
  // /api/vision (which returns a narration `script`); text files are inlined.
  const buildAttachmentContext = async (signal?: AbortSignal): Promise<string> => {
    if (uploadedFiles.length === 0) return "";
    const sections: string[] = [];
    const visionKey = getApiKey("openai") || getApiKey("anthropic") || getApiKey("gemini");
    const visionProvider = getApiKey("openai") ? "openai" : getApiKey("anthropic") ? "anthropic" : "gemini";
    for (const f of uploadedFiles) {
      if (f.kind === "text" && f.text) {
        sections.push(`\n--- FILE: ${f.name} ---\n${f.text.slice(0, 20000)}`);
      } else if (f.kind === "image" && f.base64) {
        if (!visionKey) { sections.push(`\n--- IMAGE: ${f.name} (no vision-capable key; add OpenAI/Claude/Gemini in Settings) ---`); continue; }
        try {
          const r = await fetch("/api/vision", {
            method: "POST", headers: { "Content-Type": "application/json" }, signal,
            body: JSON.stringify({ provider: visionProvider, apiKey: visionKey, imageBase64: f.base64, mimeType: f.mimeType, systemPrompt: "Describe this image factually for an anime/manhwa YouTube creator: characters, scene, text, mood. Be concise." }),
          });
          if (r.ok) { const d = await r.json(); sections.push(`\n--- IMAGE: ${f.name} (read) ---\n${d.script}`); }
          else sections.push(`\n--- IMAGE: ${f.name} (couldn't read) ---`);
        } catch (e) { if (e instanceof DOMException && e.name === "AbortError") throw e; sections.push(`\n--- IMAGE: ${f.name} (couldn't read) ---`); }
      }
    }
    if (sections.length === 0) return "";
    return `\n\n═══ FILES PROVIDED BY USER ═══\nThe user attached these files. Use their contents to answer:\n${sections.join("\n")}`;
  };

  // Pull [GENERATE_IMAGE: …] out of a reply; returns the cleaned text + prompt.
  const extractImagePrompt = (reply: string): { text: string; imagePrompt?: string } => {
    const m = reply.match(/\[GENERATE_IMAGE:\s*([^\]]+)\]/i);
    if (!m) return { text: reply };
    const text = reply.replace(/\[GENERATE_IMAGE:\s*[^\]]+\]/gi, "").trim();
    return { text, imagePrompt: m[1].trim() };
  };

  // Core turn runner — shared by send and retry/regenerate. Appends the user
  // message, runs enrichment + /api/research, and appends the assistant reply or
  // an error card. `prompt` is the user text for this turn; `history` is the
  // prior conversation it should see.
  const runTurn = async (prompt: string, history: ChatMessage[]) => {
    const config = getConfig(); if (!config) return;
    setLoading(true); closeAllMenus(); setLinkNotice(null);
    const controller = new AbortController();
    abortRef.current = controller;
    const signal = controller.signal;

    // Detect YouTube URLs in the user message and auto-add to references
    const ytUrlRegex = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]+)/g;
    const foundUrls = prompt.match(ytUrlRegex);
    if (foundUrls) foundUrls.forEach(url => { if (!ytLinks.includes(url)) setYtLinks(prev => [...prev, url]); });

    let linkFailures = 0;
    try {
      // ── YouTube reference enrichment ──
      let ytContext = "";
      if (ytLinks.length > 0 || foundUrls) {
        const allLinks = [...ytLinks, ...(foundUrls || [])].filter((v, i, a) => a.indexOf(v) === i);
        const infos = await Promise.all(allLinks.map(async (link) => {
          const info = await fetchYTInfo(link, signal);
          if (info === null) { linkFailures++; return `- ${link} (couldn't read)`; }
          return `- ${info} (${link})`;
        }));
        ytContext = `\n\nYOUTUBE REFERENCE VIDEOS (fetched info):\n${infos.join("\n")}\nAnalyze these videos' style, content type, and format. When the user asks to create content, match this style.`;
      }

      // ── Web page enrichment ──
      let webContext = "";
      if (webLinks.length > 0) {
        const pageResults = await Promise.all(webLinks.map(async (link) => {
          try {
            const r = await fetch("/api/fetch-page", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: link }), signal });
            if (r.ok) { const d = await r.json(); return `\n--- PAGE: ${d.title} (${link}) ---\n${d.text}`; }
          } catch (e) { if (e instanceof DOMException && e.name === "AbortError") throw e; }
          linkFailures++;
          return `\n--- PAGE: ${link} (failed to fetch) ---`;
        }));
        webContext = `\n\n═══ WEB PAGES PROVIDED BY USER ═══\nThe user has given you these web pages to read. Use this content to answer their questions, extract scripts, find information, or create content based on what's written here:\n${pageResults.join("\n")}`;
      }

      // ── Attachment enrichment (images via vision, text inlined) ──
      const attachmentContext = await buildAttachmentContext(signal);
      if (linkFailures > 0) setLinkNotice(`Couldn't read ${linkFailures} link${linkFailures > 1 ? "s" : ""}`);

      const systemWithCtx = buildSystem() + ytContext + webContext + attachmentContext;
      const allMsgs = [{ role: "system", content: systemWithCtx }, ...history.map(m => ({ role: m.role, content: m.content })), { role: "user", content: prompt }];
      const res = await fetch("/api/research", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: allMsgs, provider: config.provider, apiKey: config.apiKey, model: config.model }), signal });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText || "Failed");
      const data = await res.json();

      let content = data.reply as string;
      const assistantMsg: ChatMessage = { id: newId(), role: "assistant", content };
      if (content.includes("[GENERATE_AUDIO]")) { content = content.replace("[GENERATE_AUDIO]", "").trim(); assistantMsg.content = content; assistantMsg.action = "audio"; assistantMsg.actionData = content; assistantMsg.audioStatus = "pending"; }
      const img = extractImagePrompt(content);
      if (img.imagePrompt) { assistantMsg.content = img.text; assistantMsg.imagePrompt = img.imagePrompt; assistantMsg.imageStatus = "pending"; }

      setMessages(prev => [...prev, assistantMsg]);
      addTextUsage(config.model, estimateTokens(prompt), estimateTokens(data.reply));
      logAI("research", `Chat response (${estimateTokens(data.reply)} tokens)`, config.provider, config.model, estimateTokens(prompt), estimateTokens(data.reply));

      if (assistantMsg.action === "audio" && assistantMsg.actionData) { const tts = assistantMsg.actionData; const id = assistantMsg.id; setTimeout(() => generateAudio(tts, id), 500); }
      if (assistantMsg.imagePrompt) { const ip = assistantMsg.imagePrompt; const id = assistantMsg.id; setTimeout(() => generateImage(ip, id), 300); }
    } catch (err: unknown) {
      // Stop pressed → reset to idle silently, never show an error.
      if (err instanceof DOMException && err.name === "AbortError") return;
      const raw = err instanceof Error ? err.message : "Unknown";
      const fe = friendlyError(raw);
      setMessages(prev => [...prev, { id: newId(), role: "assistant", content: "", error: fe.msg, errorDetail: raw !== fe.msg ? raw : undefined, retryInput: prompt }]);
      logError("research", "Chat failed", raw, config.provider, config.model);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    if (!getConfig()) return;
    const prompt = input;
    const history = messages;
    const userMsg: ChatMessage = { id: newId(), role: "user", content: prompt };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    await runTurn(prompt, history);
  };

  const handleStop = () => { abortRef.current?.abort(); };

  // Auto-grow the composer textarea up to its CSS max-height.
  const autoGrow = (el: HTMLTextAreaElement) => { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; };

  // Two-step clear: first click arms "Sure?" (auto-cancels after 4s), second clears.
  const requestClear = () => {
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    if (confirmClear) { setConfirmClear(false); newChat(); return; }
    setConfirmClear(true);
    clearTimerRef.current = setTimeout(() => setConfirmClear(false), 4000);
  };

  // Re-run a turn that previously failed: drop the error card and its preceding
  // user message (we re-add it), restoring the prompt for a clean retry.
  const retryTurn = (errorMsgId: string, prompt: string) => {
    if (loading) return;
    setMessages(prev => {
      const idx = prev.findIndex(m => m.id === errorMsgId);
      if (idx < 0) return prev;
      // Drop the error card and the user message that triggered it; runTurn re-adds the user msg.
      const before = prev.slice(0, idx);
      const trimmed = before[before.length - 1]?.role === "user" && before[before.length - 1]?.content === prompt
        ? before.slice(0, -1) : before;
      const userMsg: ChatMessage = { id: newId(), role: "user", content: prompt };
      // Kick off the turn against the trimmed history after state settles.
      setTimeout(() => runTurn(prompt, trimmed), 0);
      return [...trimmed, userMsg];
    });
  };

  // Regenerate an assistant reply: re-run the prior user turn with the same config.
  const regenerate = (assistantMsgId: string) => {
    if (loading) return;
    const idx = messages.findIndex(m => m.id === assistantMsgId);
    if (idx < 1) return;
    let userIdx = idx - 1;
    while (userIdx >= 0 && messages[userIdx].role !== "user") userIdx--;
    if (userIdx < 0) return;
    const prompt = messages[userIdx].content;
    const history = messages.slice(0, userIdx);
    // Drop the old assistant reply (and anything after the user turn), keep the
    // user message, then re-run the turn against the trimmed history.
    const userMsg: ChatMessage = { id: newId(), role: "user", content: prompt };
    setMessages([...history, userMsg]);
    setTimeout(() => runTurn(prompt, history), 0);
  };

  // ── History handlers ──
  const loadSession = (session: ChatSession) => { setMessages(session.messages); setCurrentSessionId(session.id); setConfirmDeleteId(null); };
  const newChat = () => { setMessages([]); setCurrentSessionId(null); setConfirmDeleteId(null); };
  const deleteSession = (id: string) => { const h = loadHistory().filter(s => s.id !== id); saveHistory(h); setHistory(h); setConfirmDeleteId(null); if (currentSessionId === id) newChat(); };
  // Two-step destructive delete: first click arms a "Confirm?" state (auto-cancels
  // after 4s), second click within that window performs the irreversible delete.
  const requestDelete = (id: string) => {
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    if (confirmDeleteId === id) { deleteSession(id); return; }
    setConfirmDeleteId(id);
    confirmTimerRef.current = setTimeout(() => setConfirmDeleteId(null), 4000);
  };
  const renameSession = (id: string, title: string) => { const h = loadHistory(); const s = h.find(x => x.id === id); if (s) { s.title = title; saveHistory(h); setHistory(h); } setRenamingId(null); };

  // Read attachment contents so they actually get sent: images → base64 (for
  // /api/vision), text files → decoded text (inlined into the message). Other
  // types are kept as visible-but-unsupported chips.
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files; if (!f) return;
    const files = Array.from(f);
    const sizeLabel = (n: number) => n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${(n / 1024).toFixed(0)}KB`;
    const read = await Promise.all(files.map(async (x): Promise<UploadedFile> => {
      const base = { id: newId(), name: x.name, type: x.type.split("/")[0] || "file", size: sizeLabel(x.size) };
      if (x.type.startsWith("image/")) {
        const dataUrl: string = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(x); });
        const base64 = dataUrl.split(",")[1] || "";
        return { ...base, kind: "image", base64, mimeType: x.type };
      }
      const isText = x.type.startsWith("text/") || /\.(txt|md|csv|json|srt|vtt)$/i.test(x.name);
      if (isText) {
        const text: string = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsText(x); });
        return { ...base, kind: "text", text };
      }
      return { ...base, kind: "unsupported" };
    }));
    setUploadedFiles(p => [...p, ...read]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const config = getConfig();
  const currentAI = AI_OPTIONS.find(a => a.id === selectedAI)!;
  const currentQuality = QUALITY_OPTIONS.find(q => q.id === quality)!;
  const hasMessages = messages.length > 0;
  const activeFeatureCount = enabledFeatures.size;

  // ── Pill flyout menu (filmic panel) ──
  const PillMenu = ({ open, children, align = "left", color = "blue" }: { open: boolean; children: React.ReactNode; align?: string; color?: string }) => {
    if (!open) return null;
    void color; // single-accent system: menus share one hairline-framed surface
    return (
      <div className={`panel absolute bottom-full ${align === "center" ? "left-1/2 -translate-x-1/2" : align === "right" ? "right-0" : "left-0"} mb-2 w-52 rounded-sm overflow-hidden shadow-[0_18px_40px_-24px_rgba(0,0,0,0.8)] bg-ink-2/95 backdrop-blur-xl`}
        onClick={e => e.stopPropagation()}>{children}</div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-ink text-bone">
      <Header />
      <audio ref={audioRef} onEnded={() => setPlayingAudioIdx(null)} />

      <div className="flex-1 flex">
        {/* Mobile drawer backdrop (below lg only) */}
        {showHistory && (
          <div className="fixed inset-0 z-30 bg-ink/70 lg:hidden" aria-hidden="true" onClick={() => setShowHistory(false)} />
        )}
        {/* ═══ LEFT — Chat History (inline column at lg, drawer below lg) ═══ */}
        {showHistory && (
          <div className="fixed lg:static inset-y-0 left-0 lg:inset-auto z-40 lg:z-auto w-72 lg:w-64 border-r border-line flex flex-col shrink-0 bg-ink-2/95 lg:bg-ink-2/40 backdrop-blur-xl lg:backdrop-blur-none">
            <div className="flex items-center justify-between px-4 py-3 border-b border-line">
              <h3 className="kicker !tracking-[0.2em] text-bone-dim">History</h3>
              <div className="flex items-center gap-1">
                <button onClick={newChat} className="group flex items-center gap-1.5 text-[11px] font-medium text-bone-dim hover:text-red transition-colors px-1.5 py-1 -my-1 rounded-sm">
                  <PlusCircle className="w-3 h-3" /> New
                </button>
                {/* mobile: dismiss the drawer */}
                <button onClick={() => setShowHistory(false)} aria-label="Close history" className="lg:hidden flex items-center justify-center min-h-[24px] min-w-[24px] -mr-1.5 rounded-sm text-ash hover:text-bone hover:bg-bone/[0.06] transition-colors"><X className="w-3.5 h-3.5" /></button>
                {/* desktop: collapse the inline column (reopen via the slim rail) */}
                <button onClick={() => setShowHistory(false)} aria-label="Collapse history" className="hidden lg:flex items-center justify-center min-h-[24px] min-w-[24px] -mr-1.5 rounded-sm text-ash hover:text-bone hover:bg-bone/[0.06] transition-colors"><PanelLeftClose className="w-3.5 h-3.5" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {history.length === 0 && <p className="text-[11px] text-ash text-center py-8">No sessions yet</p>}
              {history.map(session => (
                <div key={session.id}
                  className={`group rounded-sm px-3 py-2 cursor-pointer transition-colors border ${currentSessionId === session.id ? "bg-red/[0.06] border-red/30" : "hover:bg-bone/[0.03] border-transparent"}`}>
                  {renamingId === session.id ? (
                    <input type="text" value={renameValue} onChange={e => setRenameValue(e.target.value)}
                      onBlur={() => renameSession(session.id, renameValue || session.title)}
                      onKeyDown={e => e.key === "Enter" && renameSession(session.id, renameValue || session.title)}
                      autoFocus aria-label="Rename session" className="w-full bg-transparent text-xs text-bone focus:outline-none border-b border-red/40 pb-0.5" />
                  ) : (
                    <div className="flex items-center gap-2" onClick={() => loadSession(session)}>
                      <MessageSquare className={`w-3 h-3 shrink-0 ${currentSessionId === session.id ? "text-red" : "text-ash"}`} />
                      <p className={`text-[11px] truncate flex-1 ${currentSessionId === session.id ? "text-bone" : "text-bone-dim"}`}>{session.title}</p>
                      {/* Controls stay reachable on touch (always visible <lg) and reveal on hover/focus on desktop */}
                      <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity shrink-0">
                        <button onClick={e => { e.stopPropagation(); setConfirmDeleteId(null); setRenamingId(session.id); setRenameValue(session.title); }}
                          aria-label="Rename session"
                          className="flex items-center justify-center min-h-[24px] min-w-[24px] rounded-sm hover:bg-bone/[0.06] text-ash hover:text-bone transition-colors"><PenLine className="w-3 h-3" /></button>
                        {confirmDeleteId === session.id ? (
                          <button onClick={e => { e.stopPropagation(); requestDelete(session.id); }}
                            aria-label="Confirm delete session"
                            className="flex items-center justify-center min-h-[24px] gap-1 px-1.5 rounded-sm bg-red/15 text-red hover:bg-red/25 transition-colors"><Check className="w-3 h-3" /><span className="text-[10px] font-medium">Sure?</span></button>
                        ) : (
                          <button onClick={e => { e.stopPropagation(); requestDelete(session.id); }}
                            aria-label="Delete session"
                            className="flex items-center justify-center min-h-[24px] min-w-[24px] rounded-sm hover:bg-bone/[0.06] text-ash hover:text-danger transition-colors"><Trash className="w-3 h-3" /></button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Slim reopen rail — desktop only, shown when the history column is
            collapsed. Balances the right rail so the composer stays centered,
            and replaces the old orphaned hamburger that floated in the main column. */}
        {!showHistory && (
          <div className="hidden lg:flex w-12 flex-col items-center py-4 shrink-0 border-r border-line">
            <button onClick={() => setShowHistory(true)} aria-label="Show history" aria-expanded={false}
              className="w-9 h-9 rounded-sm border border-line flex items-center justify-center text-ash hover:text-bone hover:border-line-2 transition-colors" title="Show history">
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ═══ MAIN ═══ */}
        <main id="main-content" tabIndex={-1} className="flex-1 max-w-3xl mx-auto px-4 sm:px-6 flex flex-col w-full min-w-0">
          <BackHome className="self-start mt-3 mb-1" />
          {/* Toggle row — mobile only (desktop history is the inline column / slim rail above). */}
          <div className="flex items-center gap-1 self-start mt-2 mb-1 lg:hidden">
            <button onClick={() => setShowHistory(!showHistory)} aria-label={showHistory ? "Hide history" : "Show history"} aria-expanded={showHistory} className="flex items-center justify-center min-h-[28px] min-w-[28px] p-1.5 rounded-sm text-ash hover:text-bone hover:bg-bone/[0.04] transition-colors">
              <Menu className="w-4 h-4" />
            </button>
            <button onClick={() => { setShowSuggestions(true); setShowUpload(false); }} aria-label="Ideas" aria-expanded={showSuggestions} className="lg:hidden flex items-center justify-center min-h-[28px] min-w-[28px] p-1.5 rounded-sm text-ash hover:text-bone hover:bg-bone/[0.04] transition-colors">
              <Lightbulb className="w-4 h-4" />
            </button>
            <button onClick={() => { setShowUpload(true); setShowSuggestions(false); }} aria-label="Files" aria-expanded={showUpload} className="lg:hidden flex items-center justify-center min-h-[28px] min-w-[28px] p-1.5 rounded-sm text-ash hover:text-bone hover:bg-bone/[0.04] transition-colors">
              <FolderOpen className="w-4 h-4" />
            </button>
          </div>

          <div className={`flex-1 flex flex-col ${hasMessages ? "justify-end" : "justify-center"} pb-4`}>
            {!hasMessages && (
              <div className="flex flex-col items-center mb-10 text-center">
                <span className="kicker kicker-red mb-5">Research Desk</span>
                <h2 className="display text-[clamp(2rem,5vw,3.25rem)] text-bone max-w-[16ch]">
                  Pull the source. Distill the <span className="em-serif text-red">brief.</span>
                </h2>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-bone-dim">
                  Drop a YouTube reference, a web page, or a question. The studio reads it and hands back a clean brief — manhwa, web novels, trends, channel intel.
                </p>
              </div>
            )}

            {hasMessages && (
              <div className="space-y-5 overflow-y-auto flex-1 pt-2" aria-live="polite" aria-atomic="false">
                {messages.filter(m => m.role !== "system").map((msg, i) => (
                  <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "justify-end" : ""}`}>
                    {msg.role === "assistant" && <div className={`w-7 h-7 rounded-sm border border-line bg-ink-2 flex items-center justify-center shrink-0 mt-1 ${msg.error ? "text-danger" : "text-red"}`}>{msg.error ? <AlertCircle className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}</div>}
                    <div className={`max-w-[85%] min-w-0 group ${msg.role === "user" ? "panel rounded-sm px-4 py-3" : ""}`}>
                      {msg.role === "user" ? (
                        <div className="text-sm leading-relaxed whitespace-pre-wrap break-words text-bone">{msg.content}</div>
                      ) : msg.error ? (
                        /* Failed turn — distinct error card with Retry + Copy error, never a green/done state */
                        <div role="alert" className="panel rounded-sm p-3 border border-danger/30 bg-danger/[0.06]">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-danger">{msg.error}</p>
                              {friendlyError(msg.error).needsKey && <Link href="/settings" className="link-underline text-xs text-red hover:text-red-bright transition-colors">Open Settings</Link>}
                              {msg.errorDetail && (
                                <details className="mt-1.5"><summary className="text-[11px] text-ash cursor-pointer hover:text-bone-dim">Details</summary><p className="mt-1 text-[11px] text-ash break-words font-mono">{msg.errorDetail}</p></details>
                              )}
                              <div className="flex items-center gap-2 mt-2.5">
                                {msg.retryInput && <button onClick={() => retryTurn(msg.id, msg.retryInput!)} disabled={loading} className="flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-red text-bone text-[11px] font-medium hover:bg-red-bright transition-colors disabled:opacity-40"><RefreshCw className="w-3 h-3" />Retry</button>}
                                <button onClick={() => copyMessage(msg.id, msg.errorDetail || msg.error || "")} className="flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-line text-bone-dim text-[11px] hover:text-bone hover:border-line-2 transition-colors">{copiedId === msg.id ? <><Check className="w-3 h-3 text-red" />Copied</> : <><Copy className="w-3 h-3" />Copy error</>}</button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <MessageContent content={msg.content} />
                      )}

                      {/* Assistant action row — copy + regenerate */}
                      {msg.role === "assistant" && !msg.error && msg.content && (
                        <div className="flex items-center gap-1 mt-2 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity">
                          <button onClick={() => copyMessage(msg.id, msg.content)} aria-label="Copy message" className="flex items-center gap-1 px-1.5 py-1 rounded-sm text-[11px] text-ash hover:text-bone hover:bg-bone/[0.04] transition-colors">{copiedId === msg.id ? <><Check className="w-3 h-3 text-red" />Copied</> : <><Copy className="w-3 h-3" />Copy</>}</button>
                          <button onClick={() => regenerate(msg.id)} disabled={loading} aria-label="Regenerate response" className="flex items-center gap-1 px-1.5 py-1 rounded-sm text-[11px] text-ash hover:text-bone hover:bg-bone/[0.04] transition-colors disabled:opacity-40"><RefreshCw className="w-3 h-3" />Regenerate</button>
                        </div>
                      )}

                      {/* Voiceover — ready / pending / error with retry */}
                      {msg.audioUrl && (
                        <div className="panel flex items-center gap-3 mt-3 p-3 rounded-sm">
                          <button onClick={() => { if(audioRef.current){if(playingAudioIdx===i){audioRef.current.pause();setPlayingAudioIdx(null);}else{audioRef.current.src=msg.audioUrl!;audioRef.current.play();setPlayingAudioIdx(i);}} }}
                            aria-label={playingAudioIdx===i?"Pause audio":"Play audio"}
                            className="w-9 h-9 rounded-sm bg-red hover:bg-red-bright transition-colors flex items-center justify-center text-bone shrink-0">{playingAudioIdx===i?<Pause className="w-3.5 h-3.5"/>:<Play className="w-3.5 h-3.5 ml-0.5"/>}</button>
                          <div className="flex-1"><p className="kicker !tracking-[0.18em] text-bone-dim">Voiceover ready</p></div>
                          <button onClick={() => { const a=document.createElement("a");a.href=msg.audioUrl!;a.download=`audio-${Date.now()}.mp3`;a.click(); }} aria-label="Download audio" className="p-1.5 rounded-sm text-ash hover:text-red transition-colors"><Download className="w-3.5 h-3.5"/></button>
                        </div>
                      )}
                      {msg.audioStatus === "pending" && !msg.audioUrl && (
                        <div className="panel flex items-center gap-2 mt-3 p-3 rounded-sm" role="status"><Loader2 className="w-4 h-4 text-red animate-spin"/><span className="text-xs text-bone-dim">Generating voiceover…</span></div>
                      )}
                      {msg.audioStatus === "error" && (
                        <div className="panel flex items-center gap-2 mt-3 p-3 rounded-sm border border-danger/30 bg-danger/[0.06]">
                          <AlertCircle className="w-4 h-4 text-danger shrink-0"/>
                          <span className="flex-1 text-xs text-danger">{msg.audioError || "Voiceover failed"}</span>
                          {friendlyError(msg.audioError || "").needsKey
                            ? <Link href="/settings" className="link-underline text-[11px] text-red hover:text-red-bright transition-colors shrink-0">Settings</Link>
                            : <button onClick={() => generateAudio(msg.actionData || msg.content, msg.id)} className="flex items-center gap-1 px-2 py-1 rounded-sm bg-red text-bone text-[11px] font-medium hover:bg-red-bright transition-colors shrink-0"><RefreshCw className="w-3 h-3"/>Retry voiceover</button>}
                        </div>
                      )}

                      {/* Image — ready / pending / error with retry + download */}
                      {msg.imageUrl && (
                        <div className="panel mt-3 p-2 rounded-sm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={msg.imageUrl} alt={msg.imagePrompt || "Generated image"} className="w-full rounded-sm border border-line" />
                          <div className="flex items-center gap-2 mt-2 px-1">
                            <p className="kicker !tracking-[0.18em] text-bone-dim flex-1 truncate">Image ready</p>
                            <button onClick={() => { const a=document.createElement("a");a.href=msg.imageUrl!;a.download=`image-${Date.now()}.png`;a.click(); }} aria-label="Download image" className="p-1.5 rounded-sm text-ash hover:text-red transition-colors"><Download className="w-3.5 h-3.5"/></button>
                          </div>
                        </div>
                      )}
                      {msg.imageStatus === "pending" && !msg.imageUrl && (
                        <div className="panel flex items-center gap-2 mt-3 p-3 rounded-sm" role="status"><Loader2 className="w-4 h-4 text-red animate-spin"/><span className="text-xs text-bone-dim">Generating image…</span></div>
                      )}
                      {msg.imageStatus === "error" && (
                        <div className="panel flex items-center gap-2 mt-3 p-3 rounded-sm border border-danger/30 bg-danger/[0.06]">
                          <AlertCircle className="w-4 h-4 text-danger shrink-0"/>
                          <span className="flex-1 text-xs text-danger">{msg.imageError || "Image failed"}</span>
                          {friendlyError(msg.imageError || "").needsKey
                            ? <Link href="/settings" className="link-underline text-[11px] text-red hover:text-red-bright transition-colors shrink-0">Settings</Link>
                            : <button onClick={() => msg.imagePrompt && generateImage(msg.imagePrompt, msg.id)} className="flex items-center gap-1 px-2 py-1 rounded-sm bg-red text-bone text-[11px] font-medium hover:bg-red-bright transition-colors shrink-0"><RefreshCw className="w-3 h-3"/>Retry image</button>}
                        </div>
                      )}
                    </div>
                    {msg.role === "user" && <div className="w-7 h-7 rounded-sm border border-line bg-ink-2 flex items-center justify-center shrink-0 mt-1 text-bone-dim"><User className="w-3.5 h-3.5"/></div>}
                  </div>
                ))}
                {loading && <div className="flex gap-3" role="status"><span className="sr-only">Generating response</span><div className="w-7 h-7 rounded-sm border border-line bg-ink-2 flex items-center justify-center shrink-0 text-red"><Loader2 className="w-3.5 h-3.5 animate-spin"/></div><div className="flex gap-1.5 py-3" aria-hidden="true">{[0,150,300].map(d=><div key={d} className="w-2 h-2 rounded-full bg-red/40 animate-bounce" style={{animationDelay:`${d}ms`}}/>)}</div></div>}
                <div ref={chatEndRef}/>
              </div>
            )}

            {uploadedFiles.length > 0 && (
              <div className="flex gap-2 mb-2 flex-wrap">{uploadedFiles.map((f)=>(
                <div key={f.id} className="panel flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-[10px] text-bone-dim" title={f.kind==="unsupported"?"This file type can't be read and won't be sent":undefined}>
                  {f.type==="image"?<ImageIcon className="w-3 h-3"/>:f.type==="video"?<Video className="w-3 h-3"/>:<FileText className="w-3 h-3"/>}
                  <span className="truncate max-w-20">{f.name}</span>
                  {f.kind==="unsupported"&&<span className="text-ash">· not read</span>}
                  <button onClick={()=>setUploadedFiles(p=>p.filter(x=>x.id!==f.id))} aria-label={`Remove ${f.name}`} className="text-ash hover:text-danger"><X className="w-2.5 h-2.5"/></button>
                </div>
              ))}</div>
            )}

            {linkNotice && (
              <div className="flex items-center gap-1.5 mb-2 text-[11px] text-bone-dim"><AlertCircle className="w-3 h-3 text-danger shrink-0"/>{linkNotice}</div>
            )}

            {/* ═══ INPUT BAR ═══ */}
            <div className="w-full max-w-2xl mx-auto">
              <div className="panel rounded-sm p-1.5 focus-within:border-line-2 transition-colors">
                <div className="flex items-end gap-1.5">
                  <button onClick={()=>fileInputRef.current?.click()} aria-label="Attach files" className="p-2 rounded-sm text-ash hover:text-red transition-colors shrink-0"><Paperclip className="w-4 h-4"/></button>
                  <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileUpload} accept="image/*,video/*,.pdf,.txt,.md,.csv,.json,.srt,.vtt,.doc"/>
                  {hasMessages && (
                    confirmClear
                      ? <button onClick={requestClear} aria-label="Confirm clear chat" className="flex items-center justify-center min-h-[28px] gap-1 px-2 rounded-sm bg-danger/15 text-danger hover:bg-danger/25 transition-colors shrink-0" title="Clear chat? (it stays saved in History)"><Check className="w-3.5 h-3.5"/><span className="text-[10px] font-medium">Sure?</span></button>
                      : <button onClick={requestClear} aria-label="New chat" className="p-2 rounded-sm text-ash hover:text-danger transition-colors shrink-0" title="New chat (current chat is saved in History)"><Trash2 className="w-4 h-4"/></button>
                  )}
                  <textarea ref={textareaRef} rows={1} value={input}
                    onChange={e=>{setInput(e.target.value);autoGrow(e.target);}}
                    onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();handleSend();}}}
                    placeholder="Ask the studio anything…" disabled={loading||(mounted&&!config)}
                    aria-label="Ask the studio anything"
                    className="flex-1 resize-none bg-transparent px-2 py-3 text-sm text-bone placeholder:text-ash focus:outline-none disabled:opacity-50 max-h-40 overflow-y-auto leading-relaxed"/>
                  {loading ? (
                    <button onClick={handleStop} aria-label="Stop generating"
                      className="w-10 h-10 rounded-sm bg-red flex items-center justify-center text-bone hover:bg-red-bright transition-colors shrink-0">
                      <Square className="w-3.5 h-3.5 fill-current"/>
                    </button>
                  ) : (
                    <button onClick={handleSend} disabled={!input.trim()||(mounted&&!config)} aria-label="Send message"
                      className="w-10 h-10 rounded-sm bg-red flex items-center justify-center text-bone disabled:opacity-20 hover:bg-red-bright transition-colors shrink-0">
                      <Send className="w-4 h-4"/>
                    </button>
                  )}
                </div>
              </div>

              {/* ═══ CONTROL PILLS ═══ */}
              <div ref={menuRef} className="flex items-center gap-2 mt-2.5 justify-center flex-wrap">

                {/* MODEL */}
                <div className="relative">
                  <button onClick={e=>{e.stopPropagation();menuTriggerRef.current=e.currentTarget;const next=!showModelMenu;closeAllMenus();setShowModelMenu(next);}}
                    aria-label="Select model" aria-expanded={showModelMenu} aria-haspopup="menu"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[11px] font-medium border transition-colors ${showModelMenu?"border-red bg-red/[0.08] text-red":"border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                    <Cpu className="w-3 h-3"/>{currentAI.label}<ChevronUp className={`w-2.5 h-2.5 transition-transform ${showModelMenu?"":"rotate-180"}`}/>
                  </button>
                  <PillMenu open={showModelMenu}>
                    {AI_OPTIONS.map(ai=>{const hasKey=!!getApiKey(ai.provider as "openai"|"anthropic"|"gemini"|"groq");const active=selectedAI===ai.id;return(
                      <button key={ai.id} onClick={()=>{if(hasKey){setSelectedAI(ai.id);setShowModelMenu(false);}}} disabled={!hasKey}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${active?"bg-red/[0.08] text-red":hasKey?"text-bone-dim hover:bg-bone/[0.03] hover:text-bone":"text-ash/60 cursor-not-allowed"}`}>
                        <div className={`w-6 h-6 rounded-sm border flex items-center justify-center text-[10px] font-bold ${active?"border-red text-red":"border-line text-ash"}`}>{ai.icon}</div>
                        <div className="flex-1"><p className="text-xs font-medium">{ai.label}</p><p className="text-[10px] text-ash tnum">{ai.models[quality]}</p></div>
                        {active&&<Check className="w-3 h-3 text-red"/>}
                      </button>);})}
                  </PillMenu>
                </div>

                {/* QUALITY */}
                <div className="relative">
                  <button onClick={e=>{e.stopPropagation();menuTriggerRef.current=e.currentTarget;const next=!showQualityMenu;closeAllMenus();setShowQualityMenu(next);}}
                    aria-label="Select quality" aria-expanded={showQualityMenu} aria-haspopup="menu"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[11px] font-medium border transition-colors ${showQualityMenu?"border-red bg-red/[0.08] text-red":"border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                    {currentQuality.icon}{currentQuality.label}<ChevronUp className={`w-2.5 h-2.5 transition-transform ${showQualityMenu?"":"rotate-180"}`}/>
                  </button>
                  <PillMenu open={showQualityMenu} align="center">
                    {QUALITY_OPTIONS.map(q=>{const active=quality===q.id;return(
                      <button key={q.id} onClick={()=>{setQuality(q.id);setShowQualityMenu(false);}}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${active?"bg-red/[0.08] text-red":"text-bone-dim hover:bg-bone/[0.03] hover:text-bone"}`}>
                        <span className={active?"text-red":"text-ash"}>{q.icon}</span>
                        <div className="flex-1"><p className="text-xs font-medium">{q.label}</p><p className="text-[10px] text-ash">{q.desc}</p></div>
                        {active&&<Check className="w-3 h-3 text-red"/>}
                      </button>);})}
                  </PillMenu>
                </div>

                {/* FEATURES */}
                <div className="relative">
                  <button onClick={e=>{e.stopPropagation();menuTriggerRef.current=e.currentTarget;const next=!showFeatureMenu;closeAllMenus();setShowFeatureMenu(next);}}
                    aria-label="Toggle features" aria-expanded={showFeatureMenu} aria-haspopup="menu"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[11px] font-medium border transition-colors ${showFeatureMenu?"border-red bg-red/[0.08] text-red":"border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                    <Plus className="w-3 h-3"/>Features
                    {activeFeatureCount>0&&<span className="min-w-4 h-4 px-1 rounded-sm bg-red text-bone text-[10px] font-bold flex items-center justify-center">{activeFeatureCount}</span>}
                    <ChevronUp className={`w-2.5 h-2.5 transition-transform ${showFeatureMenu?"":"rotate-180"}`}/>
                  </button>
                  <PillMenu open={showFeatureMenu} align="right">
                    <div className="px-4 py-2 border-b border-line"><p className="kicker !tracking-[0.2em] text-ash">Connect to</p></div>
                    {FEATURES.map(feat=>{const active=enabledFeatures.has(feat.id);return(
                      <button key={feat.id} onClick={()=>toggleFeature(feat.id)}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${active?"bg-red/[0.06]":"hover:bg-bone/[0.02]"}`}>
                        <span className={active?"text-red":"text-ash"}>{feat.icon}</span>
                        <div className="flex-1"><p className={`text-xs font-medium ${active?"text-red":"text-bone-dim"}`}>{feat.label}</p><p className="text-[10px] text-ash">{feat.desc}</p></div>
                        <div className={`w-4 h-4 rounded-sm border flex items-center justify-center ${active?"bg-red border-red":"border-line-2"}`}>
                          {active&&<Check className="w-2.5 h-2.5 text-bone"/>}
                        </div>
                      </button>);})}
                  </PillMenu>
                </div>

                {/* BUILD */}
                <div className="relative">
                  <button onClick={e=>{e.stopPropagation();menuTriggerRef.current=e.currentTarget;const next=!showBuildMenu;closeAllMenus();setShowBuildMenu(next);}}
                    aria-label="Open studio tools" aria-expanded={showBuildMenu} aria-haspopup="menu"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[11px] font-medium border transition-colors ${showBuildMenu?"border-red bg-red/[0.08] text-red":"border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                    <Hammer className="w-3 h-3"/>Build<ChevronUp className={`w-2.5 h-2.5 transition-transform ${showBuildMenu?"":"rotate-180"}`}/>
                  </button>
                  <PillMenu open={showBuildMenu} align="right">
                    <div className="px-4 py-2 border-b border-line"><p className="kicker !tracking-[0.2em] text-ash">Go to</p></div>
                    {BUILD_OPTIONS.map(opt=>(
                      <Link key={opt.id} href={opt.href} className="group w-full flex items-center gap-3 px-4 py-3 text-left transition-colors text-bone-dim hover:bg-bone/[0.03] hover:text-bone">
                        <span className="text-ash group-hover:text-red transition-colors">{opt.icon}</span>
                        <div className="flex-1"><p className="text-xs font-medium">{opt.label}</p><p className="text-[10px] text-ash">{opt.desc}</p></div>
                      </Link>
                    ))}
                  </PillMenu>
                </div>

                {/* YOUTUBE REFERENCES */}
                <div className="relative">
                  <button onClick={e=>{e.stopPropagation();menuTriggerRef.current=e.currentTarget;const next=!showYTMenu;closeAllMenus();setShowYTMenu(next);}}
                    aria-label="YouTube reference videos" aria-expanded={showYTMenu} aria-haspopup="menu"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[11px] font-medium border transition-colors ${showYTMenu?"border-red bg-red/[0.08] text-red":"border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                    <Tv className="w-3 h-3"/>YouTube
                    {ytLinks.length>0&&<span className="min-w-4 h-4 px-1 rounded-sm bg-red text-bone text-[10px] font-bold flex items-center justify-center">{ytLinks.length}</span>}
                    <ChevronUp className={`w-2.5 h-2.5 transition-transform ${showYTMenu?"":"rotate-180"}`}/>
                  </button>
                  <PillMenu open={showYTMenu} align="right">
                    <div className="px-4 py-2 border-b border-line">
                      <p className="kicker !tracking-[0.2em] text-ash">Reference videos</p>
                      <p className="text-[11px] text-ash mt-1">Paste links — the studio matches their style</p>
                    </div>
                    <div className="p-3" onClick={e=>e.stopPropagation()}>
                      <div className="flex gap-1.5 mb-2">
                        <input type="text" value={ytLink} onChange={e=>setYtLink(e.target.value)}
                          onKeyDown={e=>{if(e.key==="Enter"&&ytLink.trim()){setYtLinks(p=>[...p,ytLink.trim()]);setYtLink("");}}}
                          placeholder="Paste YouTube link…"
                          aria-label="YouTube link"
                          className="field !py-1.5 !px-2.5 !text-[11px] flex-1"/>
                        <button onClick={()=>{if(ytLink.trim()){setYtLinks(p=>[...p,ytLink.trim()]);setYtLink("");}}}
                          className="px-2.5 py-1.5 rounded-sm bg-red text-bone text-[10px] font-medium hover:bg-red-bright transition-colors shrink-0">Add</button>
                      </div>
                      {ytLinks.length===0&&<p className="text-[10px] text-ash text-center py-2">No links added</p>}
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        {ytLinks.map((link,i)=>(
                          <div key={i} className="flex items-center gap-2 px-2 py-1.5 rounded-sm bg-bone/[0.03]">
                            <Tv className="w-3 h-3 text-red shrink-0"/>
                            <p className="text-[10px] text-bone-dim truncate flex-1">{link}</p>
                            <button onClick={()=>setYtLinks(p=>p.filter((_,idx)=>idx!==i))} aria-label="Remove link" className="text-ash hover:text-danger shrink-0"><X className="w-2.5 h-2.5"/></button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </PillMenu>
                </div>

                {/* WEB LINKS */}
                <div className="relative">
                  <button onClick={e=>{e.stopPropagation();menuTriggerRef.current=e.currentTarget;const next=!showWebMenu;closeAllMenus();setShowWebMenu(next);}}
                    aria-label="Web page sources" aria-expanded={showWebMenu} aria-haspopup="menu"
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-[11px] font-medium border transition-colors ${showWebMenu?"border-red bg-red/[0.08] text-red":"border-line text-bone-dim hover:text-bone hover:border-line-2"}`}>
                    <Link2 className="w-3 h-3"/>Web Links
                    {webLinks.length>0&&<span className="min-w-4 h-4 px-1 rounded-sm bg-red text-bone text-[10px] font-bold flex items-center justify-center">{webLinks.length}</span>}
                    <ChevronUp className={`w-2.5 h-2.5 transition-transform ${showWebMenu?"":"rotate-180"}`}/>
                  </button>
                  <PillMenu open={showWebMenu} align="right">
                    <div className="px-4 py-2 border-b border-line">
                      <p className="kicker !tracking-[0.2em] text-ash">Web pages</p>
                      <p className="text-[11px] text-ash mt-1">Paste a URL — the studio reads the full page</p>
                    </div>
                    <div className="p-3" onClick={e=>e.stopPropagation()}>
                      <div className="flex gap-1.5 mb-2">
                        <input type="text" value={webLink} onChange={e=>setWebLink(e.target.value)}
                          onKeyDown={e=>{if(e.key==="Enter"&&webLink.trim()){setWebLinks(p=>[...p,webLink.trim()]);setWebLink("");}}}
                          placeholder="Paste any web page URL…"
                          aria-label="Web page URL"
                          className="field !py-1.5 !px-2.5 !text-[11px] flex-1"/>
                        <button onClick={()=>{if(webLink.trim()){setWebLinks(p=>[...p,webLink.trim()]);setWebLink("");}}}
                          className="px-2.5 py-1.5 rounded-sm bg-red text-bone text-[10px] font-medium hover:bg-red-bright transition-colors shrink-0">Add</button>
                      </div>
                      {webLinks.length===0&&<p className="text-[10px] text-ash text-center py-2">No links added</p>}
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        {webLinks.map((link,i)=>(
                          <div key={i} className="flex items-center gap-2 px-2 py-1.5 rounded-sm bg-bone/[0.03]">
                            <Link2 className="w-3 h-3 text-red shrink-0"/>
                            <p className="text-[10px] text-bone-dim truncate flex-1">{link}</p>
                            <button onClick={()=>setWebLinks(p=>p.filter((_,idx)=>idx!==i))} aria-label="Remove link" className="text-ash hover:text-danger shrink-0"><X className="w-2.5 h-2.5"/></button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </PillMenu>
                </div>
              </div>
            </div>
          </div>

          {mounted&&!config&&<div className="text-center pb-4"><Link href="/settings" className="link-underline text-xs text-red hover:text-red-bright transition-colors">Add an API key in Settings to start</Link></div>}
        </main>

        {/* ═══ RIGHT SIDEBAR (hidden below lg; mobile uses the top toggle row) ═══ */}
        <div className="hidden lg:flex w-12 flex-col items-center py-4 gap-2 shrink-0 border-l border-line">
          <button onClick={()=>{setShowSuggestions(!showSuggestions);setShowUpload(false);}}
            aria-label="Ideas" aria-pressed={showSuggestions}
            className={`w-9 h-9 rounded-sm border flex items-center justify-center transition-colors ${showSuggestions?"border-red text-red":"border-line text-ash hover:text-bone hover:border-line-2"}`} title="Ideas">
            <Lightbulb className="w-4 h-4"/>
          </button>
          <button onClick={()=>{setShowUpload(!showUpload);setShowSuggestions(false);}}
            aria-label="Files" aria-pressed={showUpload}
            className={`w-9 h-9 rounded-sm border flex items-center justify-center transition-colors ${showUpload?"border-red text-red":"border-line text-ash hover:text-bone hover:border-line-2"}`} title="Files">
            <FolderOpen className="w-4 h-4"/>
          </button>
        </div>

        {/* Mobile backdrop for the right-side drawers (Ideas / Files) */}
        {(showSuggestions||showUpload)&&(
          <div className="fixed inset-0 z-30 bg-ink/70 lg:hidden" aria-hidden="true" onClick={()=>{setShowSuggestions(false);setShowUpload(false);}} />
        )}

        {/* Suggestions panel (inline column at lg, right drawer below lg) */}
        {showSuggestions&&(
          <div className="fixed lg:static inset-y-0 right-0 lg:inset-auto z-40 lg:z-auto w-72 lg:w-64 border-l border-line p-4 flex flex-col shrink-0 bg-ink-2/95 lg:bg-ink-2/40 backdrop-blur-xl lg:backdrop-blur-none">
            <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-2"><Lightbulb className="w-3.5 h-3.5 text-red"/><h3 className="kicker !tracking-[0.2em] text-bone-dim">Ideas</h3></div><button onClick={()=>setShowSuggestions(false)} aria-label="Close ideas" className="flex items-center justify-center min-h-[24px] min-w-[24px] -mr-1.5 rounded-sm text-ash hover:text-bone hover:bg-bone/[0.06] transition-colors"><X className="w-3.5 h-3.5"/></button></div>
            <div className="space-y-1 flex-1 overflow-y-auto">{SUGGESTIONS.map(s=>(<button key={s} onClick={()=>{setInput(s);setShowSuggestions(false);}} className="w-full text-left px-3 py-2 rounded-sm text-[11px] text-bone-dim hover:text-bone hover:bg-bone/[0.03] transition-colors leading-relaxed">{s}</button>))}</div>
          </div>
        )}

        {/* Upload panel (inline column at lg, right drawer below lg) */}
        {showUpload&&(
          <div className="fixed lg:static inset-y-0 right-0 lg:inset-auto z-40 lg:z-auto w-72 lg:w-64 border-l border-line p-4 flex flex-col shrink-0 bg-ink-2/95 lg:bg-ink-2/40 backdrop-blur-xl lg:backdrop-blur-none">
            <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-2"><FolderOpen className="w-3.5 h-3.5 text-red"/><h3 className="kicker !tracking-[0.2em] text-bone-dim">Files</h3></div><button onClick={()=>setShowUpload(false)} aria-label="Close files" className="flex items-center justify-center min-h-[24px] min-w-[24px] -mr-1.5 rounded-sm text-ash hover:text-bone hover:bg-bone/[0.06] transition-colors"><X className="w-3.5 h-3.5"/></button></div>
            <button onClick={()=>fileInputRef.current?.click()} className="w-full border border-dashed border-line-2 rounded-sm p-5 flex flex-col items-center gap-1.5 text-ash hover:text-bone hover:border-red transition-colors mb-3"><Paperclip className="w-4 h-4"/><span className="text-[11px]">Upload files</span></button>
            <div className="space-y-1 flex-1 overflow-y-auto">
              {uploadedFiles.length===0&&<p className="text-[10px] text-ash text-center py-3">No files</p>}
              {uploadedFiles.map((f,i)=>(<div key={i} className="flex items-center gap-2 px-2.5 py-1.5 rounded-sm bg-bone/[0.02]">
                {f.type==="image"?<ImageIcon className="w-3 h-3 text-bone-dim"/>:f.type==="video"?<Video className="w-3 h-3 text-bone-dim"/>:<FileText className="w-3 h-3 text-bone-dim"/>}
                <p className="text-[10px] text-bone-dim truncate flex-1">{f.name}</p>
                <button onClick={()=>setUploadedFiles(p=>p.filter((_,idx)=>idx!==i))} aria-label={`Remove ${f.name}`} className="flex items-center justify-center min-h-[24px] min-w-[24px] rounded-sm text-ash hover:text-danger transition-colors"><X className="w-2.5 h-2.5"/></button>
              </div>))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
