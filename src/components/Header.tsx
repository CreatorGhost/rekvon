"use client";

import { Settings, Coins, Zap, FileText, AlertTriangle, Menu, X, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { loadUsage, formatCost, loadCurrency, UsageRecord } from "@/lib/usage";
import { getCooldowns, formatCooldownTime, getModelDisplayName, CooldownEntry } from "@/lib/cooldowns";
import { STUDIO_TOOLS, SERVICES } from "@/lib/site-nav";
import NavMenu, { type NavItem } from "@/components/NavMenu";

function formatTokens(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return n.toString();
}

// One source of truth for the in-app tool list + the way back out to the site.
const TOOL_ITEMS: NavItem[] = STUDIO_TOOLS.map((t) => ({
  label: t.title,
  href: t.href,
  desc: t.flow,
}));
const SITE_ITEMS: NavItem[] = [
  { label: "Home", href: "/", desc: "The studio homepage" },
  // All three service pages (mirrors MarketingNav so the navs never drift)
  ...SERVICES.map((s) => ({ label: s.title, href: s.href, desc: s.blurb })),
  { label: "About", href: "/about", desc: "What REKVON is" },
  { label: "Contact", href: "/contact", desc: "Start a project" },
];

export default function Header() {
  const pathname = usePathname();
  const [cost, setCost] = useState("");
  const [tokens, setTokens] = useState("");
  const [currencyCode, setCurrencyCode] = useState("USD");
  const [cooldowns, setCooldowns] = useState<CooldownEntry[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const update = () => {
      const usage: UsageRecord = loadUsage();
      const code = loadCurrency();
      setCost(formatCost(usage.totalCostUSD, code));
      setCurrencyCode(code);
      setTokens(formatTokens(usage.totalInputTokens + usage.totalOutputTokens));
      setCooldowns(getCooldowns());
    };
    update();
    const interval = setInterval(update, 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen]);

  const linkActive = (href: string) => pathname === href;

  return (
    <>
    <header className="sticky top-0 z-50 bg-ink border-b border-line lg:bg-ink/80 lg:backdrop-blur-xl">
      {/* WCAG 2.4.1 — first tab stop skips the nav */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[60] focus:rounded-sm focus:bg-red focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Logo + primary nav */}
          <div className="flex items-center gap-3 lg:gap-5">
            <Link href="/" className="flex items-center group shrink-0" aria-label="REKVON home">
              <Image
                src="/rekvon-logo.png"
                alt="REKVON"
                width={1077}
                height={231}
                sizes="122px"
                className="h-[26px] w-[122px] shrink-0 object-contain object-left transition-opacity duration-300 group-hover:opacity-70"
              />
            </Link>
            {/* hairline separates the brand mark from the nav (desktop only) */}
            <span className="hidden lg:block h-6 w-px bg-line" aria-hidden="true" />
            <nav className="hidden lg:flex items-center gap-1" aria-label="Studio">
              <NavMenu label="Studio" items={TOOL_ITEMS} />
              <NavMenu label="Site" items={SITE_ITEMS} />
            </nav>
          </div>

          {/* Right side */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Exhausted models — only show if any are rate limited */}
            {cooldowns.length > 0 && (
              <Link
                href="/settings"
                className="hidden sm:flex items-center gap-2 rounded-sm border border-red/40 px-2.5 py-1.5 text-red transition-colors hover:border-red hover:bg-red/[0.06]"
                aria-label="Models rate limited — open settings"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <div className="flex items-center gap-2">
                  {cooldowns.slice(0, 2).map((cd, i) => (
                    <span key={i} className="kicker !tracking-[0.16em] !text-red text-[10px]">
                      {getModelDisplayName(cd.model).split(" ").slice(0, 2).join(" ")} {formatCooldownTime(Math.max(0, cd.cooldownUntil - Date.now()))}
                    </span>
                  ))}
                  {cooldowns.length > 2 && (
                    <span className="kicker !tracking-[0.16em] text-[10px] text-red/60">+{cooldowns.length - 2}</span>
                  )}
                </div>
              </Link>
            )}

            {/* Tokens chip */}
            <div className="hidden md:flex items-center gap-2 rounded-sm border border-line px-3 py-1.5">
              <Zap className="h-3.5 w-3.5 text-ash" aria-hidden="true" />
              <span className="kicker !tracking-[0.16em] tnum text-bone">{tokens || "0"}</span>
              <span className="kicker !tracking-[0.16em] text-ash">tokens</span>
            </div>

            {/* Cost chip */}
            <div className="flex items-center gap-2 rounded-sm border border-line px-3 py-1.5">
              <Coins className="h-3.5 w-3.5 text-ash" aria-hidden="true" />
              <span className="kicker !tracking-[0.16em] tnum text-red">{cost || "$0.00"}</span>
              <span className="kicker !tracking-[0.16em] hidden sm:inline text-ash">{currencyCode}</span>
            </div>

            <span className="hidden sm:block h-5 w-px bg-line" aria-hidden="true" />

            {/* Settings + Logs (desktop) */}
            <Link
              href="/settings"
              aria-current={linkActive("/settings") ? "page" : undefined}
              className={`hidden lg:inline-flex group items-center gap-2 rounded-sm px-2.5 py-2 transition-colors ${
                linkActive("/settings") ? "text-bone" : "text-bone-dim hover:text-bone"
              }`}
              aria-label="Settings"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span className="text-sm font-medium hidden lg:inline">Settings</span>
            </Link>
            <Link
              href="/logs"
              aria-current={linkActive("/logs") ? "page" : undefined}
              className={`hidden lg:inline-flex group items-center gap-2 rounded-sm px-2.5 py-2 transition-colors ${
                linkActive("/logs") ? "text-bone" : "text-bone-dim hover:text-bone"
              }`}
              aria-label="Logs"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span className="text-sm font-medium hidden lg:inline">Logs</span>
            </Link>

            {/* Mobile menu trigger */}
            <button
              type="button"
              onClick={() => setMobileOpen((m) => !m)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-sm text-bone"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

    </header>

      {/* Mobile sheet — rendered OUTSIDE <header> on purpose: the header's
          backdrop-filter would otherwise be the containing block for this
          position:fixed panel and collapse it to 0 height. As a sibling its
          containing block is the viewport. */}
      <div
        className={`lg:hidden fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto bg-ink transition-[opacity,transform] duration-300 ${
          mobileOpen ? "opacity-100 translate-y-0" : "pointer-events-none opacity-0 -translate-y-2"
        }`}
      >
        <div className="px-5 py-7">
          <MobileGroup title="Studio" items={TOOL_ITEMS} pathname={pathname} />
          <MobileGroup title="Site" items={SITE_ITEMS} pathname={pathname} />
          <div className="mt-6 grid grid-cols-2 gap-px bg-line">
            <Link href="/settings" className="flex items-center gap-2 bg-ink py-3.5 text-bone" aria-current={linkActive("/settings") ? "page" : undefined}>
              <Settings className="h-4 w-4 text-ash" /> Settings
            </Link>
            <Link href="/logs" className="flex items-center gap-2 bg-ink py-3.5 text-bone" aria-current={linkActive("/logs") ? "page" : undefined}>
              <FileText className="h-4 w-4 text-ash" /> Logs
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

function MobileGroup({ title, items, pathname }: { title: string; items: NavItem[]; pathname: string }) {
  return (
    <div className="mb-7">
      <p className="kicker mb-3">{title}</p>
      <div className="grid gap-px bg-line">
        {items.map((it) => {
          const active = !it.external && (it.href === pathname);
          const inner = (
            <>
              <span className={`text-base ${active ? "text-red" : "text-bone"}`}>{it.label}</span>
              <ArrowUpRight className="h-4 w-4 text-ash" />
            </>
          );
          return it.external ? (
            <a key={it.href} href={it.href} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between bg-ink py-3.5">
              {inner}
            </a>
          ) : (
            <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined} className="flex items-center justify-between bg-ink py-3.5">
              {inner}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
