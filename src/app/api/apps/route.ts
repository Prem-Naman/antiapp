import { NextResponse } from "next/server";
import { generateAppId, generateSecretKey, hashSecret } from "@/lib/crypto";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin, SupabaseConfigError } from "@/lib/supabase";
import { createAppRequestSchema } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveBaseUrl(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const proto = request.headers.get("x-forwarded-proto") || "http";
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export async function POST(request: Request) {
  try {
    const rl = await checkRateLimit(request, "create_app", 12, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit hit. Please wait a minute before creating another app." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = createAppRequestSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue
            ? `${firstIssue.path.join(".") || "form"}: ${firstIssue.message}`
            : "Invalid app configuration.",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const supabase = getSupabaseAdmin();

    // Extra validation for bill_split totals
    let sanitizedConfig: Record<string, unknown> = data.config as Record<string, unknown>;
    if (data.template === "bill_split") {
      const sum = Number(
        data.config.people.reduce((acc, p) => acc + p.amount, 0).toFixed(2)
      );
      sanitizedConfig = {
        ...data.config,
        total: sum,
        upiId: data.config.upiId?.trim() || "",
        note: data.config.note?.trim() || "",
      };
    }

    const id = generateAppId();
    const creatorKey = generateSecretKey();
    const creatorKeyHash = hashSecret(creatorKey);
    const expiresAt = new Date(Date.now() + data.expiresInMinutes * 60_000).toISOString();

    const { error } = await supabase.from("apps").insert({
      id,
      template: data.template,
      title: data.title,
      config: sanitizedConfig,
      status: "active",
      destroy_style: data.destroyStyle,
      expires_at: expiresAt,
      creator_key_hash: creatorKeyHash,
    });

    if (error) {
      console.error("[api/apps] insert error:", error.message);
      return NextResponse.json(
        { error: "Failed to save mini-app. Ensure supabase/schema.sql has been run." },
        { status: 500 }
      );
    }

    const baseUrl = resolveBaseUrl(request);
    const shareUrl = `${baseUrl}/a/${id}`;
    // Secret key lives in #hash fragment so browsers never send it in server logs or Referer headers
    const adminUrl = `${shareUrl}#k=${creatorKey}`;

    return NextResponse.json(
      {
        id,
        shareUrl,
        adminUrl,
        creatorKey,
        expiresAt,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof SupabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[api/apps] unexpected error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
