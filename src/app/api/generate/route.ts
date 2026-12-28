import { NextResponse } from "next/server";
import { generateAppDraftFromSentence } from "@/lib/ai";
import { checkRateLimit } from "@/lib/rate-limit";
import { generateRequestSchema } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rl = await checkRateLimit(request, "generate", 15, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many AI requests. Wait a minute or use the manual form." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = generateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid prompt." },
        { status: 400 }
      );
    }

    const result = await generateAppDraftFromSentence(parsed.data.prompt);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not parse your request. Try the manual form.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
