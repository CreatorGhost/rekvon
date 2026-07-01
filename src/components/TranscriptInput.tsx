"use client";

import { FileText, Clipboard, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";

interface Props {
  transcript: string;
  onChange: (value: string) => void;
  manhuaName: string;
  onManhuaNameChange: (value: string) => void;
  style: string;
  onStyleChange: (value: string) => void;
  disabled: boolean;
}

import { STYLE_OPTIONS } from "@/lib/prompts";

export default function TranscriptInput({
  transcript,
  onChange,
  manhuaName,
  onManhuaNameChange,
  style,
  onStyleChange,
  disabled,
}: Props) {
  const [showTranscript, setShowTranscript] = useState(false);

  const wordCount = transcript
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
  const charCount = transcript.length;

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      onChange(text);
    } catch {
      // Clipboard permission denied
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="flex h-6 w-6 items-center justify-center border border-line text-red">
          <FileText className="w-3.5 h-3.5" />
        </span>
        <h3 className="kicker text-bone">Transcript &amp; Settings</h3>
      </div>

      {/* Manhua Name */}
      <div>
        <label className="block kicker !text-[0.625rem] mb-2">
          Manga / Manhua / Manhwa Name
        </label>
        <input
          type="text"
          value={manhuaName}
          onChange={(e) => onManhuaNameChange(e.target.value)}
          placeholder="e.g., One Piece, Solo Leveling, Tower of God…"
          disabled={disabled}
          className="field disabled:opacity-50"
        />
      </div>

      {/* Narration Style */}
      <div>
        <label className="block kicker !text-[0.625rem] mb-2">
          Narration Style
        </label>
        <select
          value={style}
          onChange={(e) => onStyleChange(e.target.value)}
          disabled={disabled}
          className="field disabled:opacity-50"
        >
          {STYLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Optional Transcript Toggle */}
      <div>
        <button
          onClick={() => {
            setShowTranscript(!showTranscript);
            if (showTranscript) onChange(""); // clear transcript when hiding
          }}
          disabled={disabled}
          className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-sm border transition-colors text-sm font-medium disabled:opacity-50 ${
            showTranscript
              ? "border-red bg-red/5 text-bone"
              : "border-dashed border-line-2 bg-[rgba(236,228,214,0.025)] text-bone-dim hover:text-bone hover:border-line-strong"
          }`}
        >
          <div className="flex items-center gap-2">
            <Clipboard className="w-4 h-4" />
            <span>
              {showTranscript
                ? "I have a script to paste"
                : "I have a script to paste (Optional)"}
            </span>
          </div>
          {showTranscript ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {!showTranscript && (
          <p className="text-xs text-ash mt-2 px-1 leading-relaxed">
            Click above if you already have a YouTube transcript to rewrite.
            Otherwise the AI writes the script from scratch.
          </p>
        )}
      </div>

      {/* Transcript Textarea — only shown when toggled */}
      {showTranscript && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between mb-2">
            <label className="kicker !text-[0.625rem]">
              Paste YouTube Transcript
            </label>
            <div className="flex items-center gap-3">
              <button
                onClick={handlePaste}
                disabled={disabled}
                className="flex items-center gap-1 text-xs text-bone hover:text-red transition-colors disabled:opacity-50"
              >
                <Clipboard className="w-3 h-3" />
                Paste
              </button>
              {transcript && (
                <button
                  onClick={() => onChange("")}
                  disabled={disabled}
                  className="flex items-center gap-1 text-xs text-bone-dim hover:text-danger transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>
          </div>
          <textarea
            value={transcript}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            placeholder={`Paste the full YouTube transcript here…\n\nTip: You can pull transcripts from YouTube by:\n1. Open the YouTube video\n2. Click "..." below the video\n3. Click "Show transcript"\n4. Copy all the text`}
            className="field !h-64 resize-y disabled:opacity-50 font-mono leading-relaxed"
          />
          <div className="flex items-center justify-between mt-2">
            <p className="text-xs text-ash tnum">
              {wordCount > 0
                ? `${wordCount.toLocaleString()} words`
                : "No content yet"}
              {charCount > 0 && ` / ${charCount.toLocaleString()} characters`}
            </p>
            {wordCount > 0 && (
              <p className="text-xs text-ash tnum">
                ~{Math.ceil(wordCount / 150)} min read
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
