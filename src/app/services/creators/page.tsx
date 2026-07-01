"use client";

import {
  Film,
  Settings,
  BarChart3,
  Users,
  ImageIcon,
  PenTool,
} from "lucide-react";
import ServicePage, { type ServiceItem } from "@/components/site/ServicePage";

const SERVICES: ServiceItem[] = [
  {
    num: "01",
    title: "Video Editing",
    icon: Film,
    blurb:
      "Editors who cut anime and manhwa for a living — pacing built for retention, motion-tracked panels, sound design, and a colour grade that reads cinematic. Drafts back in 48 hours, revisions until it lands.",
    items: ["Panel motion", "Sound design", "Cinematic grade", "48h drafts"],
  },
  {
    num: "02",
    title: "Channel Management",
    icon: Settings,
    blurb:
      "Hand us the back office. Uploads, metadata, end screens, scheduling, comment triage, and a weekly read on what the analytics are actually telling you — so you only ever touch the creative.",
    items: ["Uploads & metadata", "Scheduling", "Comment triage", "Weekly reporting"],
  },
  {
    num: "03",
    title: "Content Strategy",
    icon: BarChart3,
    blurb:
      "A 90-day slate grounded in niche research and outlier analysis — which arcs to recap, in what order, and why. We map the series, the hooks, and the cadence before a single frame is cut.",
    items: ["Niche mapping", "Series planning", "Hook research", "Content calendar"],
  },
  {
    num: "04",
    title: "Growth Consulting",
    icon: Users,
    blurb:
      "A working session with someone who has scaled recap channels past millions of views. We audit the funnel end to end, name the two things choking growth, and leave you a fix list — not a pep talk.",
    items: ["Channel audit", "Retention teardown", "Packaging review", "Action plan"],
  },
  {
    num: "05",
    title: "Thumbnail Design",
    icon: ImageIcon,
    blurb:
      "Thumbnails engineered for the click — bold focal hierarchy, legible at phone scale, on-brand across the catalogue. We ship variants and read the CTR back into the next batch.",
    items: ["Click-first composition", "A/B variants", "Mobile-legible", "Series consistency"],
  },
  {
    num: "06",
    title: "Script Writing",
    icon: PenTool,
    blurb:
      "Writers fluent in system, regression, and revenge arcs who keep the plot tight and the cliffhangers earned. Recaps, reviews, and web-novel narration written to be heard, not read.",
    items: ["Recap scripts", "Series reviews", "Web-novel narration", "Hook engineering"],
  },
];

export default function CreatorServicesPage() {
  return (
    <ServicePage
      kicker="Creator Services"
      title="The team behind the"
      emWord="channel."
      intro="The editors, managers, strategists, and writers who run the parts of a creator's channel that don't need to be done by the creator — all fluent in anime and manhwa."
      services={SERVICES}
      ctaTitle="Tell us where the channel is stuck."
      ctaText="Whether it's one edit a week or the whole operation, we'll scope a plan and a timeline within a day."
      ctaHref="/contact"
      drift="frame"
    />
  );
}
