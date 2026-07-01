import {
  Wand2,
  Film,
  Play,
  ImageIcon,
  Volume2,
  ListOrdered,
  Search,
  Clapperboard,
  TrendingUp,
  MessageSquare,
} from "lucide-react";

type IconType = React.ComponentType<{ className?: string }>;

export type StudioTool = {
  title: string;
  href: string;
  flow: string;
  blurb: string;
  icon: IconType;
  tag?: string;
};

export type Service = {
  num: string;
  title: string;
  href: string;
  blurb: string;
  icon: IconType;
  items: string[];
};

export const STUDIO_TOOLS: StudioTool[] = [
  {
    title: "Panel Script Writer",
    href: "/rewriter",
    flow: "Image → Script → Audio",
    blurb: "Upload manhwa panels. The studio reads each image, writes narration, and voices it.",
    icon: Wand2,
    tag: "Popular",
  },
  {
    title: "Video Creator",
    href: "/novel",
    flow: "Novel → Panels → Images → Audio",
    blurb: "Paste a script and generate panels, anime stills, and a full voiceover — end to end.",
    icon: Film,
    tag: "Full pipeline",
  },
  {
    title: "YouTube Creator",
    href: "/youtube",
    flow: "Raw novel → Viral script",
    blurb: "Turn raw novel chapters into fast-paced, retention-built YouTube narration.",
    icon: Play,
  },
  {
    title: "Audio Generator",
    href: "/audio",
    flow: "Script → Voiceover",
    blurb: "44 cinematic voices across OpenAI and Gemini. Studio-grade narration in minutes.",
    icon: Volume2,
  },
  {
    title: "Image Generator",
    href: "/novel?images",
    flow: "Prompt → Anime still",
    blurb: "Generate consistent anime-style frames from text — characters, scenes, key art.",
    icon: ImageIcon,
  },
  {
    title: "Top 10 Generator",
    href: "/top10",
    flow: "Topic → Ranked script",
    blurb: "Custom topics and preset categories, written as a complete voiceover script.",
    icon: ListOrdered,
  },
  {
    title: "Research",
    href: "/research",
    flow: "Source → Brief",
    blurb: "Pull and distill source material into a clean working brief before you write.",
    icon: Search,
  },
];

/* Where REKVON is reachable in the wild. Single source of truth so the footer
   "Connect" column can't drift from the /contact channel picker. Discord first —
   it's the priority channel. */
export type Social = { label: string; href: string };

export const SOCIALS: Social[] = [
  { label: "Discord", href: "https://discord.gg/68Javzz4RZ" },
  { label: "Instagram", href: "https://www.instagram.com/rekvonyt/" },
  { label: "YouTube", href: "https://www.youtube.com/@REKVON" },
];

export const SERVICES: Service[] = [
  {
    num: "01",
    title: "Creator Services",
    href: "/services/creators",
    blurb: "Editors, channel managers, and strategists who speak fluent anime and manhwa.",
    icon: Clapperboard,
    items: ["Video Editing", "Channel Management", "Content Strategy", "Thumbnail Design"],
  },
  {
    num: "02",
    title: "Growth & Marketing",
    href: "/services/growth",
    blurb: "Distribution, SEO, and paid promotion that takes a channel from zero to scale.",
    icon: TrendingUp,
    items: ["PR Campaigns", "Paid Promotion", "SEO", "Analytics"],
  },
  {
    num: "03",
    title: "Community & Tech",
    href: "/services/community",
    blurb: "Discord, bots, and the engineering to build whatever the channel needs next.",
    icon: MessageSquare,
    items: ["Discord Setup", "Bot Development", "Web Development", "Tech Support"],
  },
];
