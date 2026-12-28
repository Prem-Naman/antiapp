import { NextResponse } from "next/server";
import { annihilateApp, fetchAppWithExpiryCheck } from "@/lib/annihilate";
import { hashSecret, safeEqual } from "@/lib/crypto";
import { getSupabaseAdmin, SupabaseConfigError } from "@/lib/supabase";
import type { ActiveAppResponse, PublicEntry } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidAppId(id: string): boolean {
  return /^[A-Za-z0-9_-]{12,64}$/.test(id);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidAppId(id)) {
      return NextResponse.json({ error: "App not found." }, { status: 404 });
    }

    const result = await fetchAppWithExpiryCheck(id);
    if (result.state === "not_found") {
      return NextResponse.json({ error: "App not found." }, { status: 404 });
    }
    if (result.state === "annihilated") {
      return NextResponse.json(result.payload, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const { row } = result;
    const creatorKeyHeader = request.headers.get("x-creator-key")?.trim() || "";
    const isCreator =
      Boolean(creatorKeyHeader) &&
      Boolean(row.creator_key_hash) &&
      safeEqual(hashSecret(creatorKeyHeader), row.creator_key_hash!);

    const supabase = getSupabaseAdmin();
    const { data: entryRows, error: entryError } = await supabase
      .from("entries")
      .select("id, name, data, updated_at")
      .eq("app_id", id)
      .order("updated_at", { ascending: true });

    if (entryError) {
      throw new Error(`Failed to fetch entries: ${entryError.message}`);
    }

    const entries: PublicEntry[] = (entryRows || []).map((e) => ({
      id: e.id as string,
      name: e.name as string,
      data: (e.data || {}) as PublicEntry["data"],
      updatedAt: e.updated_at as string,
    }));

    const response: ActiveAppResponse = {
      status: "active",
      id: row.id,
      template: row.template,
      title: row.title || "Untitled",
      config: (row.config || {}) as ActiveAppResponse["config"],
      destroyStyle: row.destroy_style || "explosion",
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      isCreator,
      serverTime: new Date().toISOString(),
      entries,
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof SupabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[GET /api/apps/[id]]", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidAppId(id)) {
      return NextResponse.json({ error: "App not found." }, { status: 404 });
    }

    const creatorKey = request.headers.get("x-creator-key")?.trim() || "";
    if (!creatorKey) {
      return NextResponse.json({ error: "Creator key required to destroy." }, { status: 403 });
    }

    const result = await fetchAppWithExpiryCheck(id);
    if (result.state === "not_found") {
      return NextResponse.json({ error: "App not found." }, { status: 404 });
    }
    if (result.state === "annihilated") {
      return NextResponse.json(result.payload);
    }

    const { row } = result;
    if (
      !row.creator_key_hash ||
      !safeEqual(hashSecret(creatorKey), row.creator_key_hash)
    ) {
      return NextResponse.json({ error: "Invalid creator key." }, { status: 403 });
    }

    const annihilated = await annihilateApp(id);
    return NextResponse.json(annihilated, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof SupabaseConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[DELETE /api/apps/[id]]", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
