"use client";

import {
  AIProvider,
  AIConfig,
  SIMPLE_MODELS,
  SimpleModel,
} from "@/lib/types";
import { getApiKey } from "@/lib/api-keys";
import {
  Cpu,
  KeyRound,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from "lucide-react";
import { useState, useEffect } from "react";
import Link from "next/link";

interface Props {
  config: AIConfig;
  onChange: (config: AIConfig) => void;
}

const PROVIDERS: {
  value: AIProvider;
  label: string;
  icon: string;
}[] = [
  { value: "openai", label: "OpenAI", icon: "O" },
  { value: "anthropic", label: "Claude", icon: "C" },
  { value: "gemini", label: "Gemini", icon: "G" },
  { value: "groq", label: "Groq · Free", icon: "Q" },
];

const TIER_CONFIG = {
  best: {
    label: "Best Quality",
    dot: "bg-bone",
  },
  recommended: {
    label: "Recommended",
    dot: "bg-red",
  },
  budget: {
    label: "Budget / Fast",
    dot: "bg-ash",
  },
};

function ModelSlide({
  model,
  isSelected,
  onClick,
}: {
  model: SimpleModel;
  isSelected: boolean;
  onClick: () => void;
}) {
  const tier = TIER_CONFIG[model.tier];
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-start gap-3 px-3 py-3 rounded-sm border transition-colors duration-200 text-left
        ${
          isSelected
            ? "border-red bg-red/5"
            : "border-transparent hover:border-line-2 hover:bg-[rgba(236,228,214,0.04)]"
        }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${tier.dot}`}
        aria-hidden
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-bone">
            {model.label}
          </span>
        </div>
        <p className="text-xs text-bone-dim mt-0.5 leading-relaxed">
          {model.description}
        </p>
      </div>
    </button>
  );
}

export default function AIProviderSelector({ config, onChange }: Props) {
  const [showModels, setShowModels] = useState(false);

  useEffect(() => {
    const savedKey = getApiKey(config.provider);
    if (savedKey && !config.apiKey) {
      onChange({ ...config, apiKey: savedKey });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleProviderChange = (provider: AIProvider) => {
    const savedKey = getApiKey(provider);
    onChange({
      ...config,
      provider,
      model: SIMPLE_MODELS[provider][0].value,
      apiKey: savedKey || "",
    });
    setShowModels(false);
  };

  const handleModelSelect = (modelValue: string) => {
    onChange({ ...config, model: modelValue });
    setShowModels(false);
  };

  const currentProvider = PROVIDERS.find((p) => p.value === config.provider);
  const models = SIMPLE_MODELS[config.provider];
  const currentModel = models.find((m) => m.value === config.model);
  const currentModelTier = currentModel
    ? TIER_CONFIG[currentModel.tier]
    : null;
  const hasSavedKey = config.apiKey.length > 0;

  // Group by tier
  const bestModels = models.filter((m) => m.tier === "best");
  const recModels = models.filter((m) => m.tier === "recommended");
  const budgetModels = models.filter((m) => m.tier === "budget");

  const tiers = [
    { key: "best" as const, models: bestModels },
    { key: "recommended" as const, models: recModels },
    { key: "budget" as const, models: budgetModels },
  ];

  return (
    <div className="space-y-5">
      {/* Section Title */}
      <div className="flex items-center gap-2.5">
        <span className="flex h-6 w-6 items-center justify-center border border-line text-red">
          <Cpu className="w-3.5 h-3.5" />
        </span>
        <h3 className="kicker text-bone">AI Provider &amp; Model</h3>
      </div>

      {/* Provider Selection Tabs */}
      <div className="grid grid-cols-3 gap-2">
        {PROVIDERS.map((provider) => {
          const isActive = config.provider === provider.value;
          const providerHasKey = getApiKey(provider.value).length > 0;
          return (
            <button
              key={provider.value}
              onClick={() => handleProviderChange(provider.value)}
              aria-pressed={isActive}
              className={`relative flex flex-col items-center gap-2 px-3 py-3.5 rounded-sm border transition-colors duration-200
                ${
                  isActive
                    ? "border-red bg-red/5 text-bone"
                    : "border-line bg-[rgba(236,228,214,0.025)] hover:border-line-2 text-bone-dim hover:text-bone"
                }`}
            >
              {providerHasKey && (
                <span
                  className="absolute top-2 right-2 text-success"
                  role="img"
                  aria-label="API key saved"
                  title="API key saved"
                >
                  <KeyRound className="w-3 h-3" aria-hidden="true" />
                </span>
              )}
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-sm border text-xs font-bold font-mono transition-colors ${
                  isActive
                    ? "border-red text-bone"
                    : "border-line-2 text-bone-dim"
                }`}
                aria-hidden
              >
                {provider.icon}
              </span>
              <span className="text-xs font-medium tracking-wide">
                {provider.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Current Model Display + Change Button */}
      <div>
        <label className="block kicker !text-[0.625rem] mb-2">
          Model — {currentProvider?.label}
        </label>

        {/* Currently selected model card */}
        <div className="rounded-sm panel p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {currentModelTier && (
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${currentModelTier.dot}`}
                  aria-hidden
                />
              )}
              <div className="min-w-0">
                <span className="text-sm font-medium text-bone">
                  {currentModel?.label || config.model}
                </span>
                {currentModel && (
                  <p className="text-xs text-bone-dim mt-0.5 leading-relaxed">
                    {currentModel.description}
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => setShowModels(!showModels)}
              aria-expanded={showModels}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-line-2 text-bone hover:border-red hover:text-red transition-colors text-xs font-medium shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              Change
              {showModels ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        {/* Model picker — only shown when "Change" is clicked */}
        {showModels && (
          <div className="mt-2 rounded-sm border border-line bg-ink-2 overflow-hidden">
            {tiers.map(({ key, models: tierModels }) => {
              const tierInfo = TIER_CONFIG[key];
              return (
                <div
                  key={key}
                  className="border-b border-line last:border-b-0"
                >
                  <div className="flex items-center gap-2 px-3 py-2 bg-[rgba(236,228,214,0.025)]">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${tierInfo.dot}`}
                      aria-hidden
                    />
                    <span className="kicker !text-[0.625rem] text-bone-dim">
                      {tierInfo.label}
                    </span>
                  </div>
                  <div className="p-1">
                    {tierModels.map((model) => (
                      <ModelSlide
                        key={model.value}
                        model={model}
                        isSelected={config.model === model.value}
                        onClick={() => handleModelSelect(model.value)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* API Key Status */}
      <div className="flex items-center justify-between px-1 hair-top pt-4">
        {hasSavedKey ? (
          <span className="flex items-center gap-1.5 text-xs text-success font-medium">
            <KeyRound className="w-3.5 h-3.5" />
            API key saved
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-warning font-medium">
            <KeyRound className="w-3.5 h-3.5" />
            No API key set
          </span>
        )}
        <Link
          href="/settings"
          className="link-underline text-xs text-bone hover:text-red transition-colors font-medium"
        >
          {hasSavedKey ? "Manage keys" : "Add key in Settings"}
        </Link>
      </div>
    </div>
  );
}
