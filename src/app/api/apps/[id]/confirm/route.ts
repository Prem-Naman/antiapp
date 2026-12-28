import { NextResponse } from "next/server";
import { annihilateApp, fetchAppWithExpiryCheck } from "@/lib/annihilate";
import { generateEntryId, generateSecretKey, hashSecret, safeEqual } from "@/lib/crypto";
import { getSupabaseAdmin, SupabaseConfigError } from "@/lib/supabase";
import {
  confirmPaymentSchema,
  type BillSplitConfig,
  type BillSplitEntryData,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(id)) {
      return NextResponse.json({ error: "App not found." }, { status: 404 });
    }

    const creatorKey = request.headers.get("x-creator-key")?.trim() || "";
    if (!creatorKey) {
      return NextResponse.json({ error: "Creator key required." }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = confirmPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payload." },
        { status: 400 }
      );
    }

    const appResult = await fetchAppWithExpiryCheck(id);
    if (appResult.state === "not_found") {
      return NextResponse.json({ error: "App not found." }, { status: 404 });
    }
    if (appResult.state === "annihilated") {
      return NextResponse.json(appResult.payload);
    }

    const { row } = appResult;
    if (row.template !== "bill_split") {
      return NextResponse.json({ error: "Only bill splits support payment confirmation." }, { status: 400 });
    }
    if (
      !row.creator_key_hash ||
      !safeEqual(hashSecret(creatorKey), row.creator_key_hash)
    ) {
      return NextResponse.json({ error: "Invalid creator key." }, { status: 403 });
    }

    const config = (row.config || {}) as unknown as BillSplitConfig;
    const person = config.people?.find(
      (p) => p.name.toLowerCase() === parsed.data.personName.toLowerCase()
    );
    if (!person) {
      return NextResponse.json({ error: "Person not found on this split." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    const { data: existing } = await supabase
      .from("entries")
      .select("id, data")
      .eq("app_id", id)
      .eq("name", person.name)
      .maybeSingle();

    if (existing) {
      const prev = (existing.data || {}) as BillSplitEntryData;
      const nextData: BillSplitEntryData = {
        markedPaid: parsed.data.confirmed ? true : prev.markedPaid,
        confirmed: parsed.data.confirmed,
        markedPaidAt: parsed.data.confirmed ? prev.markedPaidAt || nowIso : prev.markedPaidAt,
        confirmedAt: parsed.data.confirmed ? nowIso : undefined,
      };
      const { error: updError } = await supabase
        .from("entries")
        .update({ data: nextData, updated_at: nowIso })
        .eq("id", existing.id);
      if (updError) throw new Error(updError.message);
    } else {
      const nextData: BillSplitEntryData = {
        markedPaid: parsed.data.confirmed,
        confirmed: parsed.data.confirmed,
        markedPaidAt: parsed.data.confirmed ? nowIso : undefined,
        confirmedAt: parsed.data.confirmed ? nowIso : undefined,
      };
      const { error: insError } = await supabase.from("entries").insert({
        id: generateEntryId(),
        app_id: id,
        name: person.name,
        data: nextData,
        entry_key_hash: hashSecret(generateSecretKey()),
        updated_at: nowIso,
      });
      if (insError) throw new Error(insError.message);
    }

    // Check if ALL shares are now confirmed -> trigger automatic annihilation!
    if (parsed.data.confirmed && config.ends !== "deadline") {
      const { data: allEntries, error: listError } = await supabase
        .from("entries")
        .select("name, data")
        .eq("app_id", id);
      if (listError) throw new Error(listError.message);

      const confirmedNames = new Set(
        (allEntries || [])
          .filter((e) => Boolean((e.data as BillSplitEntryData | null)?.confirmed))
          .map((e) => String(e.name).toLowerCase())
      );

      const allConfirmed = config.people.every((p) => confirmedNames.has(p.name.toLowerCase()));
      if (allConfirmed) {
        const annihilated = await annihilateApp(id);
        return NextResponse.json({ ok: true, annihilated });
      }
    }

    return NextResponse.json({ ok: true, annihilated: null });
  } catch (err) {
    if (err instanceof SupabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[POST /api/apps/[id]/confirm]", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
