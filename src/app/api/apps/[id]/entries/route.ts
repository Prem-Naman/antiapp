import { NextResponse } from "next/server";
import { fetchAppWithExpiryCheck } from "@/lib/annihilate";
import { generateEntryId, generateSecretKey, hashSecret, safeEqual } from "@/lib/crypto";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin, SupabaseConfigError } from "@/lib/supabase";
import {
  submitEntrySchema,
  type BillSplitConfig,
  type BillSplitEntryData,
  type QuickVoteConfig,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const rl = await checkRateLimit(request, "entry", 35, 60);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many updates. Slow down a bit!" }, { status: 429 });
    }

    const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(id)) {
      return NextResponse.json({ error: "App not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = submitEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid entry." },
        { status: 400 }
      );
    }

    const appResult = await fetchAppWithExpiryCheck(id);
    if (appResult.state === "not_found") {
      return NextResponse.json({ error: "App not found." }, { status: 404 });
    }
    if (appResult.state === "annihilated") {
      return NextResponse.json(appResult.payload, { status: 410 });
    }

    const { row } = appResult;
    const payload = parsed.data;
    if (payload.template !== row.template) {
      return NextResponse.json({ error: "Entry type does not match app template." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const creatorKeyHeader = request.headers.get("x-creator-key")?.trim() || "";
    const isCreator =
      Boolean(creatorKeyHeader) &&
      Boolean(row.creator_key_hash) &&
      safeEqual(hashSecret(creatorKeyHeader), row.creator_key_hash!);

    const nowIso = new Date().toISOString();

    // 1. BILL SPLIT: Mark paid / undo mark paid
    if (payload.template === "bill_split") {
      const config = (row.config || {}) as unknown as BillSplitConfig;
      const person = config.people?.find(
        (p) => p.name.toLowerCase() === payload.personName.toLowerCase()
      );
      if (!person) {
        return NextResponse.json({ error: "Person not found on this split." }, { status: 400 });
      }

      const { data: existing } = await supabase
        .from("entries")
        .select("id, name, data, entry_key_hash")
        .eq("app_id", id)
        .eq("name", person.name)
        .maybeSingle();

      if (existing) {
        const existingData = (existing.data || {}) as BillSplitEntryData;
        if (existingData.confirmed && !isCreator) {
          return NextResponse.json(
            { error: "Already confirmed by creator." },
            { status: 409 }
          );
        }

        const keyMatches =
          Boolean(payload.entryKey) &&
          safeEqual(hashSecret(payload.entryKey!), existing.entry_key_hash as string);

        // Allow toggling back to unpaid only by the original claimer or creator.
        // Allow marking paid if not currently marked paid.
        if (existingData.markedPaid && !payload.markedPaid && !keyMatches && !isCreator) {
          return NextResponse.json(
            { error: "Only the person who marked paid or the creator can undo it." },
            { status: 403 }
          );
        }

        const nextEntryKey =
          payload.markedPaid && !keyMatches && !existingData.markedPaid
            ? generateSecretKey()
            : undefined;

        const nextData: BillSplitEntryData = {
          markedPaid: payload.markedPaid,
          confirmed: existingData.confirmed || false,
          markedPaidAt: payload.markedPaid ? nowIso : undefined,
          confirmedAt: existingData.confirmedAt,
        };

        const updatePayload: Record<string, unknown> = {
          data: nextData,
          updated_at: nowIso,
        };
        if (nextEntryKey) {
          updatePayload.entry_key_hash = hashSecret(nextEntryKey);
        }

        const { error: updError } = await supabase
          .from("entries")
          .update(updatePayload)
          .eq("id", existing.id);

        if (updError) throw new Error(updError.message);
        return NextResponse.json({
          ok: true,
          entryId: existing.id,
          entryKey: nextEntryKey || payload.entryKey,
        });
      }

      const entryKey = generateSecretKey();
      const entryId = generateEntryId();
      const entryData: BillSplitEntryData = {
        markedPaid: payload.markedPaid,
        confirmed: false,
        markedPaidAt: payload.markedPaid ? nowIso : undefined,
      };

      const { error: insError } = await supabase.from("entries").insert({
        id: entryId,
        app_id: id,
        name: person.name,
        data: entryData,
        entry_key_hash: hashSecret(entryKey),
        updated_at: nowIso,
      });

      if (insError) throw new Error(insError.message);
      return NextResponse.json({ ok: true, entryId, entryKey }, { status: 201 });
    }

    // 2. QUICK VOTE: Single choice (editable via entryKey)
    if (payload.template === "quick_vote") {
      const config = (row.config || {}) as unknown as QuickVoteConfig;
      if (!config.options || payload.optionIndex >= config.options.length) {
        return NextResponse.json({ error: "Invalid vote option." }, { status: 400 });
      }

      if (payload.entryKey) {
        const keyHash = hashSecret(payload.entryKey);
        const { data: existing } = await supabase
          .from("entries")
          .select("id")
          .eq("app_id", id)
          .eq("entry_key_hash", keyHash)
          .maybeSingle();

        if (existing) {
          const { error: updError } = await supabase
            .from("entries")
            .update({
              name: payload.name,
              data: { optionIndex: payload.optionIndex },
              updated_at: nowIso,
            })
            .eq("id", existing.id);

          if (updError) throw new Error(updError.message);
          return NextResponse.json({ ok: true, entryId: existing.id, entryKey: payload.entryKey });
        }
      }

      const entryKey = generateSecretKey();
      const entryId = generateEntryId();
      const { error: insError } = await supabase.from("entries").insert({
        id: entryId,
        app_id: id,
        name: payload.name,
        data: { optionIndex: payload.optionIndex },
        entry_key_hash: hashSecret(entryKey),
        updated_at: nowIso,
      });
      if (insError) throw new Error(insError.message);

      return NextResponse.json({ ok: true, entryId, entryKey }, { status: 201 });
    }

    // 3. EVENT RSVP: Yes/No/Maybe + optional short note (editable via entryKey)
    if (payload.entryKey) {
      const keyHash = hashSecret(payload.entryKey);
      const { data: existing } = await supabase
        .from("entries")
        .select("id")
        .eq("app_id", id)
        .eq("entry_key_hash", keyHash)
        .maybeSingle();

      if (existing) {
        const { error: updError } = await supabase
          .from("entries")
          .update({
            name: payload.name,
            data: { status: payload.status, note: payload.note?.trim() || "" },
            updated_at: nowIso,
          })
          .eq("id", existing.id);
        if (updError) throw new Error(updError.message);
        return NextResponse.json({ ok: true, entryId: existing.id, entryKey: payload.entryKey });
      }
    }

    const entryKey = generateSecretKey();
    const entryId = generateEntryId();
    const { error: insError } = await supabase.from("entries").insert({
      id: entryId,
      app_id: id,
      name: payload.name,
      data: { status: payload.status, note: payload.note?.trim() || "" },
      entry_key_hash: hashSecret(entryKey),
      updated_at: nowIso,
    });
    if (insError) throw new Error(insError.message);

    return NextResponse.json({ ok: true, entryId, entryKey }, { status: 201 });
  } catch (err) {
    if (err instanceof SupabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[POST /api/apps/[id]/entries]", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
