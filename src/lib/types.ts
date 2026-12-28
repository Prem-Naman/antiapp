import { z } from "zod";

export const templateSchema = z.enum(["bill_split", "quick_vote", "event_rsvp"]);
export type TemplateType = z.infer<typeof templateSchema>;

export const destroyStyleSchema = z.enum(["explosion", "black_hole", "glitch"]);
export type DestroyStyle = z.infer<typeof destroyStyleSchema>;

export const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
  .default("INR");

export const personShareSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(40, "Name too long"),
  amount: z.number().finite().positive("Amount must be positive").max(10_000_000),
});
export type PersonShare = z.infer<typeof personShareSchema>;

export const upiIdSchema = z
  .string()
  .trim()
  .max(80)
  .regex(/^[a-zA-Z0-9._-]+@[a-zA-Z][a-zA-Z0-9.-]*$/, "Enter a valid UPI ID (e.g. name@okaxis)");

export const billSplitConfigSchema = z.object({
  currency: currencySchema,
  total: z.number().finite().positive("Total must be positive").max(100_000_000),
  splitMode: z.enum(["equal", "custom"]).default("equal"),
  people: z
    .array(personShareSchema)
    .min(2, "Add at least 2 people")
    .max(30, "Maximum 30 people"),
  upiId: upiIdSchema.optional().or(z.literal("")),
  note: z.string().trim().max(200).optional().or(z.literal("")),
  ends: z.enum(["all_paid", "deadline"]).default("all_paid"),
});
export type BillSplitConfig = z.infer<typeof billSplitConfigSchema>;

export const quickVoteConfigSchema = z.object({
  options: z
    .array(z.string().trim().min(1, "Option cannot be empty").max(100))
    .min(2, "Add at least 2 options")
    .max(10, "Maximum 10 options"),
  note: z.string().trim().max(200).optional().or(z.literal("")),
  ends: z.literal("deadline").default("deadline"),
});
export type QuickVoteConfig = z.infer<typeof quickVoteConfigSchema>;

export const eventRsvpConfigSchema = z.object({
  eventAt: z.string().trim().optional().or(z.literal("")),
  venue: z.string().trim().max(120).optional().or(z.literal("")),
  note: z.string().trim().max(240).optional().or(z.literal("")),
  ends: z.enum(["event_time", "deadline"]).default("event_time"),
});
export type EventRsvpConfig = z.infer<typeof eventRsvpConfigSchema>;

export const createAppRequestSchema = z.discriminatedUnion("template", [
  z.object({
    template: z.literal("bill_split"),
    title: z.string().trim().min(1, "Title is required").max(80),
    config: billSplitConfigSchema,
    destroyStyle: destroyStyleSchema.default("explosion"),
    expiresInMinutes: z.number().finite().min(1).max(60 * 24 * 30).default(72 * 60),
  }),
  z.object({
    template: z.literal("quick_vote"),
    title: z.string().trim().min(1, "Title is required").max(80),
    config: quickVoteConfigSchema,
    destroyStyle: destroyStyleSchema.default("explosion"),
    expiresInMinutes: z.number().finite().min(1).max(60 * 24 * 30).default(24 * 60),
  }),
  z.object({
    template: z.literal("event_rsvp"),
    title: z.string().trim().min(1, "Title is required").max(80),
    config: eventRsvpConfigSchema,
    destroyStyle: destroyStyleSchema.default("explosion"),
    expiresInMinutes: z.number().finite().min(1).max(60 * 24 * 30).default(72 * 60),
  }),
]);
export type CreateAppRequest = z.infer<typeof createAppRequestSchema>;

export const generateRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(3, "Write a short sentence describing what you need")
    .max(400, "Keep your sentence under 400 characters"),
});

export interface AppDraft {
  template: TemplateType;
  title: string;
  destroyStyle: DestroyStyle;
  expiresInMinutes: number;
  billSplit: BillSplitConfig;
  quickVote: QuickVoteConfig;
  eventRsvp: EventRsvpConfig;
}

export interface GenerateResult {
  supported: boolean;
  message?: string;
  suggestedTemplate?: TemplateType;
  draft?: Partial<{
    template: TemplateType;
    title: string;
    expiresInMinutes: number;
    billSplit: Partial<BillSplitConfig>;
    quickVote: Partial<QuickVoteConfig>;
    eventRsvp: Partial<EventRsvpConfig>;
  }>;
}

// Entry payloads sent to POST /api/apps/[id]/entries
export const billSplitEntrySchema = z.object({
  template: z.literal("bill_split"),
  personName: z.string().trim().min(1).max(40),
  markedPaid: z.boolean().default(true),
  entryKey: z.string().trim().max(120).optional(),
});

export const quickVoteEntrySchema = z.object({
  template: z.literal("quick_vote"),
  name: z.string().trim().min(1, "Enter your first name").max(40),
  optionIndex: z.number().int().min(0).max(9),
  entryKey: z.string().trim().max(120).optional(),
});

export const eventRsvpEntrySchema = z.object({
  template: z.literal("event_rsvp"),
  name: z.string().trim().min(1, "Enter your first name").max(40),
  status: z.enum(["yes", "no", "maybe"]),
  note: z.string().trim().max(120).optional().or(z.literal("")),
  entryKey: z.string().trim().max(120).optional(),
});

export const submitEntrySchema = z.discriminatedUnion("template", [
  billSplitEntrySchema,
  quickVoteEntrySchema,
  eventRsvpEntrySchema,
]);

export const confirmPaymentSchema = z.object({
  personName: z.string().trim().min(1).max(40),
  confirmed: z.boolean(),
});

// Stored entry shapes
export interface BillSplitEntryData {
  markedPaid: boolean;
  confirmed: boolean;
  markedPaidAt?: string;
  confirmedAt?: string;
}

export interface QuickVoteEntryData {
  optionIndex: number;
}

export interface EventRsvpEntryData {
  status: "yes" | "no" | "maybe";
  note?: string;
}

export interface PublicEntry {
  id: string;
  name: string;
  data: BillSplitEntryData | QuickVoteEntryData | EventRsvpEntryData;
  updatedAt: string;
}

export interface ActiveAppResponse {
  status: "active";
  id: string;
  template: TemplateType;
  title: string;
  config: BillSplitConfig | QuickVoteConfig | EventRsvpConfig;
  destroyStyle: DestroyStyle;
  expiresAt: string;
  createdAt: string;
  isCreator: boolean;
  serverTime: string;
  entries: PublicEntry[];
}

export interface AnnihilatedAppResponse {
  status: "annihilated";
  id: string;
  destroyStyle: DestroyStyle;
  annihilatedAt: string;
  serverTime: string;
}

export type AppResponse = ActiveAppResponse | AnnihilatedAppResponse;
