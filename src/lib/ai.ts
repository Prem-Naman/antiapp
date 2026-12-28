import { z } from "zod";
import { splitEqually } from "@/lib/upi";
import type { GenerateResult, TemplateType } from "@/lib/types";

const rawAiResponseSchema = z.object({
  supported: z.boolean().nullish().transform((v) => v ?? true),
  message: z.string().nullish(),
  suggestedTemplate: z.enum(["bill_split", "quick_vote", "event_rsvp"]).nullish(),
  template: z.enum(["bill_split", "quick_vote", "event_rsvp"]).nullish(),
  title: z.string().max(120).nullish(),
  currency: z.string().max(10).nullish(),
  total: z.number().finite().positive().nullish(),
  people: z
    .array(
      z.union([
        z.string().min(1).max(40),
        z.object({
          name: z.string().min(1).max(40),
          amount: z.number().finite().positive().nullish(),
        }),
      ])
    )
    .nullish(),
  options: z.array(z.string().min(1).max(100)).nullish(),
  eventAt: z.string().nullish(),
  venue: z.string().max(120).nullish(),
  note: z.string().max(240).nullish(),
  maxHours: z.number().finite().positive().max(720).nullish(),
});

function normalizeCurrency(raw?: string | null): string {
  if (!raw) return "INR";
  const upper = raw.trim().toUpperCase();
  if (upper === "RS" || upper === "₹" || upper === "RUPEES" || upper === "INR") return "INR";
  if (upper === "$" || upper === "USD") return "USD";
  if (upper === "€" || upper === "EUR") return "EUR";
  if (upper === "£" || upper === "GBP") return "GBP";
  return /^[A-Z]{3}$/.test(upper) ? upper : "INR";
}

function buildSystemPrompt(nowIso: string): string {
  return `You are the JSON parser for AntiApp, an ephemeral mini-app generator.
Current date/time (ISO): ${nowIso}. User timezone assumption: Asia/Kolkata (IST, +05:30).

Users may write in English, Hindi (Devanagari), or Hinglish (e.g. "Goa trip ka 6000 bill 5 doston me split karo: Aman, Riya, Sam, Neha, main").

You ONLY output valid JSON (no markdown fences, no prose) choosing one of 3 templates:
1. "bill_split": Splitting money/expenses among friends.
2. "quick_vote": Group poll / voting between options (food, movie, place, time, etc.).
3. "event_rsvp": Meetup/party/plan attendance (Yes/No/Maybe).

Return this exact JSON shape:
{
  "supported": true,
  "message": "optional short friendly note in English",
  "suggestedTemplate": "bill_split" | "quick_vote" | "event_rsvp",
  "template": "bill_split" | "quick_vote" | "event_rsvp",
  "title": "Short crisp title (max 50 chars)",
  "currency": "INR",
  "total": 6000,
  "people": ["Aman", "Riya", "Sam", "Neha", "You"],
  "options": ["Option 1", "Option 2"],
  "eventAt": "2026-12-30T19:00",
  "venue": "optional venue",
  "note": "optional short note",
  "maxHours": 72
}

Rules:
- Default currency to "INR" unless the user explicitly mentions USD/$, EUR/€, GBP/£, etc.
- For "bill_split":
  - Include "total" (number) and "people" (array of first names or objects { "name": "...", "amount": 123 } if custom amounts are stated).
  - If the user says "5 friends" without all names, generate placeholder names like ["Friend 1", "Friend 2", ...] plus "You" when appropriate.
  - Convert Hindi/Hinglish numbers (e.g. "chhe hazaar" = 6000, "paanch sau" = 500, "dhai hazaar" = 2500).
  - Default maxHours to 72.
- For "quick_vote":
  - Include 2 to 8 crisp "options". If the user didn't list options (e.g. "vote for dinner"), infer 3-4 sensible choices.
  - Default maxHours to 6 (or match stated deadline).
- For "event_rsvp":
  - Set "eventAt" as local datetime "YYYY-MM-DDTHH:mm" if a date/time is mentioned (resolve "tomorrow", "kal", "tonight", "aaj shaam", "Saturday" relative to ${nowIso}).
  - Include "venue" if mentioned.
  - Default maxHours to 48 (or hours until event + 2).
- If the request really does NOT fit bill_split, quick_vote, or event_rsvp (e.g., "build me a full CRM" or "write an essay"):
  - Return { "supported": false, "message": "Short explanation that v1 supports Bill Split, Quick Vote, and Event RSVP.", "suggestedTemplate": "bill_split" | "quick_vote" | "event_rsvp" }.`;
}

export async function generateAppDraftFromSentence(prompt: string): Promise<GenerateResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemPrompt(new Date().toISOString()) }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error(`[gemini] HTTP ${response.status}:`, errText.slice(0, 400));
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        "Gemini API key was rejected. Check GEMINI_API_KEY in .env.local (standard Google AI Studio keys start with AIza...)."
      );
    }
    throw new Error(`Gemini request failed (${response.status}). Try the manual form below.`);
  }

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("AI returned an empty response. Try the manual form.");
  }

  let parsedUnknown: unknown;
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "");
    parsedUnknown = JSON.parse(cleaned);
  } catch {
    throw new Error("AI returned invalid JSON. Switched to manual form.");
  }

  const parsed = rawAiResponseSchema.safeParse(parsedUnknown);
  if (!parsed.success) {
    throw new Error("AI response did not match the template schema. Use the manual form.");
  }

  const data = parsed.data;
  if (!data.supported) {
    return {
      supported: false,
      message:
        data.message ||
        "AntiApp v1 supports Bill Split, Quick Vote, and Event RSVP. Pick a template manually below!",
      suggestedTemplate: data.suggestedTemplate || "quick_vote",
    };
  }

  const template: TemplateType = data.template || data.suggestedTemplate || "bill_split";
  const expiresInMinutes = Math.max(
    5,
    Math.min(60 * 24 * 30, Math.round((data.maxHours ?? 72) * 60))
  );

  if (template === "bill_split") {
    const rawPeople = data.people && data.people.length >= 2 ? data.people : ["Friend 1", "You"];
    const hasCustomAmounts = rawPeople.some(
      (p) => typeof p === "object" && typeof p.amount === "number"
    );
    const total =
      data.total ??
      (hasCustomAmounts
        ? rawPeople.reduce((sum, p) => sum + (typeof p === "object" ? p.amount || 0 : 0), 0)
        : 1000);
    const shares = splitEqually(total, rawPeople.length);
    const people = rawPeople.map((p, idx) =>
      typeof p === "string"
        ? { name: p.trim(), amount: shares[idx] ?? 0 }
        : { name: p.name.trim(), amount: p.amount ?? shares[idx] ?? 0 }
    );
    const finalTotal = Number(people.reduce((s, p) => s + p.amount, 0).toFixed(2));

    return {
      supported: true,
      message: data.message ?? undefined,
      draft: {
        template: "bill_split",
        title: (data.title || "Group Bill Split").slice(0, 80),
        expiresInMinutes,
        billSplit: {
          currency: normalizeCurrency(data.currency),
          total: finalTotal > 0 ? finalTotal : total,
          splitMode: hasCustomAmounts ? "custom" : "equal",
          people,
          note: (data.note || "").slice(0, 200),
          ends: "all_paid",
        },
      },
    };
  }

  if (template === "quick_vote") {
    const options =
      data.options && data.options.length >= 2 ? data.options.slice(0, 10) : ["Option A", "Option B"];
    return {
      supported: true,
      message: data.message ?? undefined,
      draft: {
        template: "quick_vote",
        title: (data.title || "Quick Vote").slice(0, 80),
        expiresInMinutes: Math.min(expiresInMinutes, 7 * 24 * 60),
        quickVote: {
          options,
          note: (data.note || "").slice(0, 200),
          ends: "deadline",
        },
      },
    };
  }

  return {
    supported: true,
    message: data.message ?? undefined,
    draft: {
      template: "event_rsvp",
      title: (data.title || "Event RSVP").slice(0, 80),
      expiresInMinutes,
      eventRsvp: {
        eventAt: data.eventAt || "",
        venue: data.venue || "",
        note: (data.note || "").slice(0, 240),
        ends: data.eventAt ? "event_time" : "deadline",
      },
    },
  };
}
