import Link from "next/link";
import { ArrowUpRight, Mail, Play, Clock } from "lucide-react";
import MarketingNav from "@/components/site/MarketingNav";
import SiteFooter from "@/components/site/SiteFooter";
import PanelDrift from "@/components/site/PanelDrift";
import LumenCard from "@/components/site/LumenCard";
import Reveal from "@/components/Reveal";

/* The contact page is a channel picker, not a form: nothing was being sent
   anywhere, so we point people at lines that actually reach a human —
   email for a project brief, Discord + Instagram to hang out, YouTube to
   watch the work. The corridor motion (drifting script pages) stays. */

type IconType = React.ComponentType<{ className?: string }>;

/* Brand glyphs lucide doesn't ship — official simple-icons paths. */
function DiscordIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M20.317 4.3698a19.7913 19.7913 0 0 0-4.8851-1.5152.0741.0741 0 0 0-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 0 0-.0785-.037 19.7363 19.7363 0 0 0-4.8852 1.515.0699.0699 0 0 0-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 0 0 .0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 0 0 .0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 0 0-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 0 1-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 0 1 .0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 0 1 .0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 0 1-.0066.1276 12.2986 12.2986 0 0 1-1.873.8914.0766.0766 0 0 0-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 0 0 .0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 0 0 .0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 0 0-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.0044 11.977.0018 8.718.008 8.31.0223 7.0301.084m.1402 21.6932c-1.169-.0509-1.8042-.2453-2.2273-.408-.5602-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.0577-.4171-2.2265-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.0508-1.169.2456-1.805.408-2.2271.216-.5608.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.4234-.1648 1.0573-.3625 2.2256-.4174 1.2655-.0599 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0509 1.8053.2447 2.2268.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1652.4214.3623 1.0553.4171 2.2238.06 1.2645.0739 1.6443.0793 4.848.0053 3.2037-.0072 3.5835-.0631 4.848-.051 1.169-.2455 1.805-.408 2.2279-.216.5604-.4763.96-.8954 1.3816-.419.4216-.8181.6811-1.3783.9-.4224.1645-1.0577.3626-2.2253.4174-1.2655.0599-1.6447.072-4.8493.079-3.2046.007-3.5825-.0053-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0078a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0078" />
    </svg>
  );
}

type Channel = {
  icon: IconType;
  kicker: string;
  handle: string;
  note: string;
  href: string;
};

// Discord is the priority — it's where REKVON is most active — so it's the
// featured card below. These are the secondary lines (email + socials).
const CHANNELS: Channel[] = [
  {
    icon: Mail,
    kicker: "Project brief",
    handle: "rekvonyt@gmail.com",
    note: "Prefer email? Send the shape of a project and we'll come back with a plan, not a sales pitch — within one working day.",
    href: "mailto:rekvonyt@gmail.com",
  },
  {
    icon: InstagramIcon,
    kicker: "Instagram",
    handle: "@rekvonyt",
    note: "Behind the scenes, new drops, and DMs open if that's easier.",
    href: "https://www.instagram.com/rekvonyt/",
  },
  {
    icon: Play,
    kicker: "Watch first",
    handle: "@REKVON",
    note: "See the work before you write a word — every arc we've brought to screen.",
    href: "https://www.youtube.com/@REKVON",
  },
];

export default function ContactPage() {
  return (
    <div className="lumen-bg text-bone">
      <MarketingNav />

      <main id="main-content" className="relative">
        {/* corridor motion — drifting script pages behind the masthead, masked
            out before the channels so the cards stay crisp */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[620px]"
          style={{
            maskImage: "linear-gradient(180deg, #000 52%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(180deg, #000 52%, transparent 100%)",
          }}
          aria-hidden
        >
          <PanelDrift flavor="script" />
        </div>

        <section className="relative mx-auto max-w-[1400px] px-5 pb-24 pt-32 sm:px-8 sm:pb-32 sm:pt-40">
          {/* ── Masthead ── */}
          <div className="grid gap-10 border-b border-line pb-16 lg:grid-cols-12 lg:gap-12 lg:pb-20">
            <div className="lg:col-span-8">
              <Reveal>
                <p className="kicker kicker-red mb-7">Start a project</p>
              </Reveal>
              <Reveal delay={80}>
                <h1 className="display text-[clamp(2.6rem,8vw,6.5rem)]">
                  Tell us what you&apos;re{" "}
                  <span className="em-serif text-red">making.</span>
                </h1>
              </Reveal>
            </div>
            <div className="lg:col-span-4 lg:pt-3">
              <Reveal delay={160}>
                <p className="text-pretty text-base leading-relaxed text-bone-dim sm:text-lg">
                  No forms, no ticket queue. Discord is where we&apos;re most
                  active and reply fastest — or email a project brief, with
                  Instagram and YouTube for the rest.
                </p>
              </Reveal>
            </div>
          </div>

          {/* ── Featured: Discord (where we're most active) ── */}
          <Reveal>
            <LumenCard
              href="https://discord.gg/68Javzz4RZ"
              external
              radius={360}
              ariaLabel="Join the REKVON Discord — opens in a new tab"
              className="group block border-x border-b border-line bg-ink p-7 transition-colors duration-500 hover:bg-ink-2 sm:p-12"
            >
              <div className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
                <div className="lg:col-span-7">
                  <div className="flex items-center gap-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-line text-red transition-colors duration-500 group-hover:border-red">
                      <DiscordIcon className="h-5 w-5" />
                    </span>
                    <span className="kicker kicker-red">Most active · 01</span>
                  </div>
                  <p className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 font-display text-[clamp(1.9rem,4.5vw,3.25rem)] font-bold leading-none text-bone transition-colors group-hover:text-red">
                    Join the Discord
                    <ArrowUpRight
                      className="h-7 w-7 text-ash transition-all duration-300 group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:text-red"
                      aria-hidden
                    />
                  </p>
                </div>
                <div className="lg:col-span-5">
                  <p className="text-pretty text-base leading-relaxed text-bone-dim">
                    This is where REKVON lives — questions, works-in-progress,
                    first looks at new arcs, and the fastest way to reach the
                    team and the community.
                  </p>
                  <p className="mt-5 flex items-center gap-2.5 text-sm text-ash">
                    <Clock className="h-4 w-4 shrink-0" aria-hidden />
                    Usually answered within hours — drop in anytime.
                  </p>
                </div>
              </div>
            </LumenCard>
          </Reveal>

          {/* ── Community channels ── */}
          <div className="mt-16">
            <Reveal>
              <div className="mb-7 flex items-baseline justify-between gap-4">
                <p className="kicker kicker-red">Find us in the wild</p>
                <span className="kicker index-num text-ash" aria-hidden>
                  {String(CHANNELS.length).padStart(2, "0")} channels
                </span>
              </div>
            </Reveal>
            <div className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
              {CHANNELS.map((c, i) => (
                <Reveal key={c.handle} delay={i * 70} variant="fade">
                  <ChannelCard channel={c} index={i + 1} />
                </Reveal>
              ))}
            </div>
          </div>

          {/* ── Browse instead ── */}
          <Reveal delay={120}>
            <div className="mt-px flex flex-col gap-5 border-x border-b border-line bg-ink px-7 py-9 sm:flex-row sm:items-center sm:justify-between sm:px-12">
              <div>
                <p className="kicker kicker-red mb-2.5">Prefer to browse first</p>
                <p className="max-w-xl text-pretty text-sm leading-relaxed text-bone-dim">
                  Not sure which lane fits yet? Walk the four disciplines and the
                  AI Studio, then reach out with specifics.
                </p>
              </div>
              <Link
                href="/#studio"
                className="link-underline inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-bone transition-colors hover:text-red"
              >
                Tour the Studio
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

function ChannelCard({ channel, index }: { channel: Channel; index: number }) {
  const { icon: Icon, kicker, handle, note, href } = channel;
  return (
    <LumenCard
      href={href}
      external
      ariaLabel={`${handle} — opens in a new tab`}
      className="group flex h-full flex-col bg-ink p-7 transition-colors duration-500 hover:bg-ink-2"
    >
      <div className="flex items-start justify-between">
        <span className="flex h-11 w-11 items-center justify-center border border-line text-bone-dim transition-colors duration-500 group-hover:border-red group-hover:text-red">
          <Icon className="h-5 w-5" />
        </span>
        <span className="ghost-num text-3xl" aria-hidden>
          {String(index).padStart(2, "0")}
        </span>
      </div>
      <p className="kicker mt-6 text-ash">{kicker}</p>
      <h3 className="mt-1.5 flex items-center gap-1.5 font-display text-xl font-bold text-bone transition-colors group-hover:text-red">
        {handle}
        <ArrowUpRight
          className="h-4 w-4 text-ash transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-red"
          aria-hidden
        />
      </h3>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-bone-dim">{note}</p>
    </LumenCard>
  );
}
