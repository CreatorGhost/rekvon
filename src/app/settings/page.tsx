"use client";

import { useState, useEffect, useRef } from "react";
import Header from "@/components/Header";
import BackHome from "@/components/BackHome";
import { loadApiKeys, saveApiKeys, SavedApiKeys } from "@/lib/api-keys";
import {
  loadUsage,
  resetUsage,
  formatCost,
  loadCurrency,
  saveCurrency,
  CURRENCIES,
  UsageRecord,
} from "@/lib/usage";
import {
  SlidersHorizontal,
  Eye,
  EyeOff,
  Save,
  Trash2,
  Check,
  ShieldCheck,
  KeyRound,
  Coins,
  RotateCcw,
  Globe,
  AlertTriangle,
  Clock,
  ImageIcon,
  Volume2,
  Cpu,
  AlertCircle,
} from "lucide-react";
import { getCooldowns, clearCooldowns, formatCooldownTime, getModelDisplayName, CooldownEntry } from "@/lib/cooldowns";

const PROVIDERS: {
  key: keyof SavedApiKeys;
  label: string;
  icon: string;
  placeholder: string;
  prefix: string;
  helpUrl: string;
  helpText: string;
  free?: string;
}[] = [
  {
    key: "groq",
    label: "Groq",
    icon: "Q",
    placeholder: "gsk_...",
    prefix: "gsk_",
    helpUrl: "https://console.groq.com/keys",
    helpText: "Groq Console",
    free: "Free tier — runs Llama, Qwen & GPT-OSS for scripts at no cost.",
  },
  {
    key: "gemini",
    label: "Google Gemini",
    icon: "G",
    placeholder: "AIza...",
    prefix: "AIza",
    helpUrl: "https://aistudio.google.com/apikey",
    helpText: "Google AI Studio",
    free: "Free tier covers text, images AND voice — the whole pipeline.",
  },
  {
    key: "openai",
    label: "OpenAI",
    icon: "O",
    placeholder: "sk-...",
    prefix: "sk-",
    helpUrl: "https://platform.openai.com/api-keys",
    helpText: "OpenAI Dashboard",
  },
  {
    key: "anthropic",
    label: "Claude (Anthropic)",
    icon: "C",
    placeholder: "sk-ant-...",
    prefix: "sk-ant-",
    helpUrl: "https://console.anthropic.com/settings/keys",
    helpText: "Anthropic Console",
  },
];

// A key with text that doesn't match the provider's expected prefix is almost
// certainly pasted into the wrong field — flag it inline before it silently fails.
function keyPrefixValid(provider: (typeof PROVIDERS)[number], value: string): boolean {
  if (!value) return true; // empty is "not invalid"
  return value.startsWith(provider.prefix);
}

export default function SettingsPage() {
  const [keys, setKeys] = useState<SavedApiKeys>({
    openai: "",
    anthropic: "",
    gemini: "",
    groq: "",
  });
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({
    openai: false,
    anthropic: false,
    gemini: false,
    groq: false,
  });
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // Snapshot of what is actually persisted, so the per-key badge reflects the
  // saved state — not whatever has merely been typed into the input.
  const [savedKeys, setSavedKeys] = useState<SavedApiKeys>({
    openai: "",
    anthropic: "",
    gemini: "",
    groq: "",
  });
  const [removed, setRemoved] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);
  const [currency, setCurrencyState] = useState("USD");
  const [usage, setUsage] = useState<UsageRecord | null>(null);
  const [usageReset, setUsageReset] = useState(false);
  const [confirmResetUsage, setConfirmResetUsage] = useState(false);
  const [confirmRemoveAll, setConfirmRemoveAll] = useState(false);
  const [cooldowns, setCooldowns] = useState<CooldownEntry[]>([]);
  const [cooldownsCleared, setCooldownsCleared] = useState(false);
  const [expandedCooldown, setExpandedCooldown] = useState<string | null>(null);

  useEffect(() => {
    const stored = loadApiKeys();
    setKeys(stored);
    setSavedKeys(stored);
    setCurrencyState(loadCurrency());
    setUsage(loadUsage());
    setCooldowns(getCooldowns());
    setLoaded(true);

    // Update cooldowns every second for live countdown
    const cdInterval = setInterval(() => setCooldowns(getCooldowns()), 1000);
    return () => clearInterval(cdInterval);
  }, []);

  // Let the Header (and any other listener) refresh its cost/token chips the
  // instant usage or keys change, instead of waiting for its poll interval.
  const notifyUsageChanged = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("usage-changed"));
    }
  };

  const handleClearCooldowns = () => {
    clearCooldowns();
    setCooldowns([]);
    setCooldownsCleared(true);
    setTimeout(() => setCooldownsCleared(false), 2000);
  };

  // Persist keys, then verify the write actually landed so a full/disabled
  // localStorage shows an error instead of a misleading "Saved".
  const persistKeys = (next: SavedApiKeys): boolean => {
    saveApiKeys(next);
    const written = loadApiKeys();
    const ok =
      written.openai === next.openai &&
      written.anthropic === next.anthropic &&
      written.gemini === next.gemini &&
      written.groq === next.groq;
    if (ok) setSavedKeys(next);
    return ok;
  };

  const handleSave = () => {
    setSaveError(false);
    const ok = persistKeys(keys);
    if (!ok) {
      setSaveError(true);
      return;
    }
    notifyUsageChanged();
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleRemove = (provider: "openai" | "anthropic" | "gemini" | "groq") => {
    const updated = { ...keys, [provider]: "" };
    setKeys(updated);
    persistKeys(updated);
    notifyUsageChanged();
    setRemoved((prev) => ({ ...prev, [provider]: true }));
    setTimeout(() => setRemoved((prev) => ({ ...prev, [provider]: false })), 2000);
  };

  const handleRemoveAll = () => {
    if (!confirmRemoveAll) {
      setConfirmRemoveAll(true);
      setTimeout(() => setConfirmRemoveAll(false), 4000);
      return;
    }
    const empty: SavedApiKeys = { openai: "", anthropic: "", gemini: "", groq: "" };
    setKeys(empty);
    persistKeys(empty);
    notifyUsageChanged();
    setConfirmRemoveAll(false);
  };

  const toggleShow = (provider: string) => {
    setShowKeys((prev) => ({ ...prev, [provider]: !prev[provider] }));
  };

  const handleCurrencyChange = (code: string) => {
    setCurrencyState(code);
    saveCurrency(code);
  };

  const handleResetUsage = () => {
    if (!confirmResetUsage) {
      setConfirmResetUsage(true);
      setTimeout(() => setConfirmResetUsage(false), 4000);
      return;
    }
    resetUsage();
    setUsage(loadUsage());
    notifyUsageChanged();
    setConfirmResetUsage(false);
    setUsageReset(true);
    setTimeout(() => setUsageReset(false), 2000);
  };

  const hasAnyKey = keys.openai || keys.anthropic || keys.gemini || keys.groq;

  if (!loaded) return null;

  return (
    <div className="flex min-h-screen flex-col bg-ink text-bone">
      <Header />

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-5 py-14 sm:px-8 sm:py-20">
        <BackHome className="mb-10" />

        {/* Title */}
        <header className="hair-bottom mb-12 pb-10">
          <p className="kicker kicker-red mb-5">Studio configuration</p>
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-line text-red">
              <SlidersHorizontal className="h-5 w-5" />
            </span>
            <h1 className="display text-[clamp(2.25rem,6vw,3.5rem)]">Settings</h1>
          </div>
          <p className="mt-5 max-w-md text-pretty leading-relaxed text-bone-dim">
            Provider keys, billing currency, and spend tracking — everything the
            studio needs to call the models, kept on this device.
          </p>
        </header>

        {/* ═══════ EXHAUSTED MODELS — Only shown when models are rate-limited ═══════ */}
        {cooldowns.length > 0 && (
          <section className="mb-14">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="flex items-center gap-2.5 font-display text-lg font-bold text-bone">
                <AlertTriangle className="h-4 w-4 text-red" />
                Exhausted models
                <span className="kicker !tracking-[0.16em] text-ash">
                  {cooldowns.length} rate-limited
                </span>
              </h2>
              <button
                onClick={handleClearCooldowns}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-bone-dim transition-colors hover:text-danger"
              >
                {cooldownsCleared ? <Check className="h-3.5 w-3.5 text-success" /> : <RotateCcw className="h-3.5 w-3.5" />}
                {cooldownsCleared ? "Cleared" : "Clear all"}
              </button>
            </div>

            <div className="space-y-3">
              {cooldowns.map((cd) => {
                const cdKey = `${cd.provider}-${cd.model}-${cd.type}`;
                const remaining = Math.max(0, cd.cooldownUntil - Date.now());
                const totalDuration = cd.cooldownUntil - cd.exhaustedAt;
                const elapsed = Date.now() - cd.exhaustedAt;
                const progressPct = Math.min(100, (elapsed / totalDuration) * 100);
                const TypeIcon = cd.type === "image" ? ImageIcon : cd.type === "audio" ? Volume2 : Cpu;
                const expanded = expandedCooldown === cdKey;

                return (
                  <div key={cdKey} className="panel rounded-sm p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-line text-bone-dim">
                          <TypeIcon className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-bone">{getModelDisplayName(cd.model)}</p>
                          <p className="kicker !text-[0.625rem] !tracking-[0.16em] text-ash">{cd.provider} / {cd.type}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-red" />
                          <span className="tnum text-sm font-bold text-red">{formatCooldownTime(remaining)}</span>
                        </div>
                        <p className="kicker !text-[0.625rem] !tracking-[0.16em] text-ash">until available</p>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-px w-full overflow-hidden bg-line">
                      <div
                        className="h-px bg-red transition-all duration-1000"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    {/* Error message — click to expand the full provider error */}
                    {cd.errorMessage && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCooldown(expanded ? null : cdKey)
                        }
                        title={cd.errorMessage}
                        aria-expanded={expanded}
                        className={`mt-2.5 block w-full text-left text-[0.6875rem] text-ash transition-colors hover:text-bone-dim ${
                          expanded ? "whitespace-normal break-words" : "truncate"
                        }`}
                      >
                        {cd.errorMessage}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ═══════ USAGE & CURRENCY ═══════ */}
        <div className="mb-5 flex items-center gap-2.5">
          <Coins className="h-4 w-4 text-red" />
          <h2 className="font-display text-lg font-bold text-bone">Usage &amp; currency</h2>
        </div>
        <div className="mb-14 grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2">
          {/* Usage Stats */}
          <section className="bg-ink p-6">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Coins className="h-4 w-4 text-red" />
                <h3 className="kicker !tracking-[0.18em] text-bone">Total spend</h3>
              </div>
              <button
                onClick={handleResetUsage}
                className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                  confirmResetUsage
                    ? "text-danger"
                    : "text-bone-dim hover:text-danger"
                }`}
                title="Reset usage counter"
                aria-label={
                  confirmResetUsage
                    ? "Confirm reset usage counter"
                    : "Reset usage counter"
                }
              >
                {usageReset ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : confirmResetUsage ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                {usageReset ? "Done" : confirmResetUsage ? "Confirm reset?" : "Reset"}
              </button>
            </div>
            <p className="tnum mb-5 font-display text-[clamp(2.5rem,7vw,3.5rem)] font-bold leading-none text-bone">
              {usage ? formatCost(usage.totalCostUSD, currency) : "$0.00"}
            </p>
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-bone-dim">Input tokens</dt>
                <dd className="tnum font-medium text-bone">
                  {usage?.totalInputTokens.toLocaleString() || 0}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-bone-dim">Output tokens</dt>
                <dd className="tnum font-medium text-bone">
                  {usage?.totalOutputTokens.toLocaleString() || 0}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-bone-dim">TTS characters</dt>
                <dd className="tnum font-medium text-bone">
                  {usage?.totalTTSChars.toLocaleString() || 0}
                </dd>
              </div>
            </dl>
          </section>

          {/* Currency Selector */}
          <section className="bg-ink p-6">
            <div className="mb-5 flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-red" />
              <h3 className="kicker !tracking-[0.18em] text-bone">Currency</h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {CURRENCIES.map((cur) => {
                const active = currency === cur.code;
                return (
                  <button
                    key={cur.code}
                    onClick={() => handleCurrencyChange(cur.code)}
                    aria-pressed={active}
                    className={`flex items-center justify-center gap-1.5 rounded-sm border px-3 py-2.5 text-sm transition-colors ${
                      active
                        ? "border-red bg-red/[0.07] text-bone"
                        : "border-line text-bone-dim hover:border-line-2 hover:text-bone"
                    }`}
                  >
                    <span className="font-semibold">{cur.symbol}</span>
                    <span className="tnum text-xs text-ash">{cur.code}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-ash">
              The cost readout in the header switches to this currency.
            </p>
          </section>
        </div>

        {/* ═══════ API KEYS ═══════ */}
        <div className="mb-5 flex items-center gap-2.5">
          <KeyRound className="h-4 w-4 text-red" />
          <h2 className="font-display text-lg font-bold text-bone">API keys</h2>
        </div>

        {/* No-budget path — surface the genuinely free options first */}
        <div className="mb-6 rounded-sm border border-red/30 bg-red/[0.04] p-4">
          <div className="flex items-start gap-3">
            <Coins className="mt-0.5 h-5 w-5 shrink-0 text-red" />
            <div>
              <p className="text-sm font-semibold text-bone">
                No budget? Run the studio for free.
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-bone-dim">
                Two providers below have real free tiers — no card required:
              </p>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-bone-dim">
                <li className="flex gap-2">
                  <span className="font-semibold text-bone">Groq</span>
                  <span>
                    — free &amp; fast for <span className="text-bone">scripts</span> (Llama, Qwen, GPT-OSS).
                    Best for the Rewriter, YouTube, Top 10 and Research tools.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="font-semibold text-bone">Gemini</span>
                  <span>
                    — a free tier that covers <span className="text-bone">text, images and voice</span>,
                    so the full Video Creator pipeline can run end-to-end at no cost.
                  </span>
                </li>
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-ash">
                Free tiers are rate-limited — if a model is busy, the studio falls back or you wait a
                minute. Paid keys (OpenAI, Claude) remove the limits.
              </p>
            </div>
          </div>
        </div>

        {/* Security Notice */}
        <div className="panel mb-6 flex items-start gap-3 rounded-sm p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-red" />
          <div>
            <p className="text-sm font-semibold text-bone">
              Stored on your device, nowhere else
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-bone-dim">
              Keys live only in this browser&apos;s localStorage. They are sent
              straight to each provider when the studio makes a call — never to
              REKVON&apos;s servers.
            </p>
          </div>
        </div>

        {/* API Key Cards */}
        <div className="mb-12 space-y-3">
          {PROVIDERS.map((provider) => {
            const value = keys[provider.key];
            const isVisible = showKeys[provider.key];
            const hasKey = value.length > 0;
            const persistedValue = savedKeys[provider.key];
            // "Saved" only when the input matches what is actually persisted.
            const isSaved = hasKey && value === persistedValue;
            const isUnsaved = hasKey && value !== persistedValue;
            const prefixOk = keyPrefixValid(provider, value);
            const justRemoved = removed[provider.key];

            return (
              <div
                key={provider.key}
                className={`panel rounded-sm p-5 transition-colors ${
                  hasKey ? "border-line-2" : ""
                }`}
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-line font-display text-sm font-bold text-bone">
                      {provider.icon}
                    </span>
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-bone">
                        {provider.label}
                        {provider.free && (
                          <span className="kicker rounded-full border border-red/40 px-2 py-0.5 !text-[0.5625rem] !tracking-[0.16em] text-red">
                            Free tier
                          </span>
                        )}
                      </h3>
                      {provider.free && (
                        <p className="mt-1 text-xs leading-relaxed text-bone-dim">
                          {provider.free}
                        </p>
                      )}
                      <a
                        href={provider.helpUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link-underline mt-1 inline-block text-xs text-bone-dim transition-colors hover:text-red"
                      >
                        Get a key — {provider.helpText} &rarr;
                      </a>
                    </div>
                  </div>
                  {justRemoved ? (
                    <div className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-success" />
                      <span className="kicker !tracking-[0.16em] text-success">
                        Removed
                      </span>
                    </div>
                  ) : isSaved ? (
                    <div className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-success" />
                      <span className="kicker !tracking-[0.16em] text-success">
                        Saved
                      </span>
                    </div>
                  ) : isUnsaved ? (
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-warning" />
                      <span className="kicker !tracking-[0.16em] text-warning">
                        Unsaved
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={isVisible ? "text" : "password"}
                      value={value}
                      onChange={(e) =>
                        setKeys((prev) => ({
                          ...prev,
                          [provider.key]: e.target.value,
                        }))
                      }
                      placeholder={provider.placeholder}
                      aria-invalid={!prefixOk}
                      aria-label={`${provider.label} API key`}
                      className={`field pr-11 font-mono ${
                        !prefixOk ? "!border-warning/60" : ""
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => toggleShow(provider.key)}
                      aria-label={isVisible ? `Hide ${provider.label} key` : `Show ${provider.label} key`}
                      className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center text-ash transition-colors hover:text-bone"
                    >
                      {isVisible ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {hasKey && (
                    <button
                      onClick={() => handleRemove(provider.key)}
                      className="flex items-center justify-center rounded-sm border border-line px-3 text-bone-dim transition-colors hover:border-danger hover:text-danger"
                      aria-label={`Remove ${provider.label} key`}
                      title="Remove this key"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Inline prefix validation — catches a key pasted in the wrong field */}
                {!prefixOk && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-warning">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    Doesn&apos;t look like a {provider.label} key — expected it to
                    start with <code className="font-mono">{provider.prefix}</code>
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className="hair-top flex items-center justify-between gap-4 pt-8">
          <div>
            {hasAnyKey && (
              <button
                onClick={handleRemoveAll}
                aria-label={confirmRemoveAll ? "Confirm remove all keys" : "Remove all keys"}
                className={`inline-flex items-center gap-2 rounded-sm border px-4 py-2.5 text-sm font-medium transition-colors ${
                  confirmRemoveAll
                    ? "border-danger text-danger"
                    : "border-line text-bone-dim hover:border-danger hover:text-danger"
                }`}
              >
                {confirmRemoveAll ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {confirmRemoveAll ? "Confirm remove all?" : "Remove all"}
              </button>
            )}
          </div>
          <div className="flex items-center gap-4">
            {saveError && (
              <span className="flex items-center gap-1.5 text-xs text-danger">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Couldn&apos;t save — this browser may be blocking storage.
              </span>
            )}
            <button onClick={handleSave} className="btn btn-primary">
              {saved ? (
                <>
                  <Check className="h-4 w-4" />
                  Saved
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save keys
                </>
              )}
            </button>
          </div>
        </div>
      </main>

      <footer className="hair-top py-8 text-center">
        <p className="kicker !tracking-[0.18em] text-ash">
          REKVON Studio — keys never leave this browser
        </p>
      </footer>
    </div>
  );
}
