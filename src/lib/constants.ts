import type { DestroyStyle, TemplateType } from "@/lib/types";

export const SAMPLE_PROMPTS: Array<{
  label: string;
  tag: string;
  prompt: string;
  accent: string;
}> = [
  {
    label: "Goa Trip Split",
    tag: "ENG",
    prompt: "Split Rs 6000 for Goa trip between Aman, Riya, Sam, Neha and You",
    accent: "bg-[#FFE600]",
  },
  {
    label: "Dinner Poll",
    tag: "HINGLISH",
    prompt: "Aaj dinner kaha karein? Pizza, Biryani, Momos ya South Indian - 2 ghante me vote band",
    accent: "bg-[#FF4D8D]",
  },
  {
    label: "Chai Party RSVP",
    tag: "HINGLISH",
    prompt: "Kal shaam 6 baje terrace chai party at Block C hostel rooftop, RSVP yes no maybe",
    accent: "bg-[#00E5FF]",
  },
  {
    label: "Custom Split",
    tag: "ENG",
    prompt: "Split ₹2400 Uber + snacks: Kabir 900, Meera 700, Dev 500, You 300",
    accent: "bg-[#A3FF12]",
  },
];

export const DURATION_PRESETS: Array<{ label: string; minutes: number; badge?: string }> = [
  { label: "2 min", minutes: 2, badge: "DEMO" },
  { label: "1 hour", minutes: 60 },
  { label: "6 hours", minutes: 360 },
  { label: "24 hours", minutes: 1440 },
  { label: "72 hours", minutes: 4320 },
  { label: "7 days", minutes: 10080 },
];

export const DESTROY_STYLES: Array<{
  id: DestroyStyle;
  label: string;
  tagline: string;
  color: string;
  emoji: string;
}> = [
  {
    id: "explosion",
    label: "Blast",
    tagline: "Comic boom + shockwave + flying shards",
    color: "bg-[#FF4D8D]",
    emoji: "💥",
  },
  {
    id: "black_hole",
    label: "Black Hole",
    tagline: "Gravity vortex pulls the page into void",
    color: "bg-[#C4A1FF]",
    emoji: "🕳️",
  },
  {
    id: "glitch",
    label: "Glitch Wipe",
    tagline: "RGB tear + scanline static corruption",
    color: "bg-[#00E5FF]",
    emoji: "⚡",
  },
];

export const TEMPLATE_META: Record<
  TemplateType,
  { label: string; shortDesc: string; endRule: string; color: string }
> = {
  bill_split: {
    label: "Bill Split",
    shortDesc: "Split costs, optional UPI QR, confirm payments",
    endRule: "All shares confirmed or deadline",
    color: "bg-[#FFE600]",
  },
  quick_vote: {
    label: "Quick Vote",
    shortDesc: "Single-choice poll with live bar results",
    endRule: "Deadline reached or creator destroys",
    color: "bg-[#FF4D8D]",
  },
  event_rsvp: {
    label: "Event RSVP",
    shortDesc: "Yes / No / Maybe with venue & notes",
    endRule: "Event time passes or creator destroys",
    color: "bg-[#00E5FF]",
  },
};
