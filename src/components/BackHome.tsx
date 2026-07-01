"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/**
 * The one in-app return control for every Studio tool & utility page.
 * "Back" pops history (so a user who deep-linked into Settings from a tool's
 * "Add API keys" error lands back on that tool); "Home" is an explicit link to
 * the marketing homepage. Single source of truth so the pattern can't drift
 * page-to-page (it used to: tools hard-linked home, settings/logs used back()).
 */
export default function BackHome({ className = "" }: { className?: string }) {
  const router = useRouter();
  return (
    <div className={`flex items-center gap-4 text-sm ${className}`}>
      <button
        type="button"
        onClick={() => router.back()}
        className="link-underline inline-flex items-center gap-2 text-bone-dim transition-colors hover:text-bone"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <span className="h-3 w-px bg-line" aria-hidden="true" />
      <Link
        href="/"
        className="link-underline inline-flex items-center gap-2 text-bone-dim transition-colors hover:text-bone"
      >
        Home
      </Link>
    </div>
  );
}
