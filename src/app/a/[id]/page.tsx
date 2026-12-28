"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Bomb, KeyRound, Plus, QrCode, Radio } from "lucide-react";
import { AnnihilatedScreen } from "@/components/AnnihilatedScreen";
import { AnnihilationOverlay } from "@/components/AnnihilationOverlay";
import { BillSplitView } from "@/components/BillSplitView";
import { ConfirmDestroyModal } from "@/components/ConfirmDestroyModal";
import { CountdownBadge } from "@/components/CountdownBadge";
import { EventRsvpView } from "@/components/EventRsvpView";
import { NeoHeader } from "@/components/NeoHeader";
import { QuickVoteView } from "@/components/QuickVoteView";
import { SharePanel } from "@/components/SharePanel";
import {
  extractAndStoreCreatorKeyFromHash,
  loadSfxMuted,
  saveSfxMuted,
} from "@/lib/client-keys";
import { TEMPLATE_META } from "@/lib/constants";
import type {
  ActiveAppResponse,
  AnnihilatedAppResponse,
  AppResponse,
  BillSplitConfig,
  DestroyStyle,
  EventRsvpConfig,
  QuickVoteConfig,
} from "@/lib/types";

const POLL_INTERVAL_MS = 1500;

export default function LiveAppPage() {
  const params = useParams<{ id: string }>();
  const appId = params?.id || "";

  const [creatorKey, setCreatorKey] = useState<string | null>(null);
  const [data, setData] = useState<AppResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [muted, setMuted] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmDestroyOpen, setConfirmDestroyOpen] = useState(false);
  const [destroyBusy, setDestroyBusy] = useState(false);

  // Synced annihilation overlay state
  const [playingStyle, setPlayingStyle] = useState<DestroyStyle | null>(null);
  const [showTombstone, setShowTombstone] = useState(false);
  const prevStatusRef = useRef<"active" | "annihilated" | null>(null);

  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setMuted(loadSfxMuted());
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
      const key = extractAndStoreCreatorKeyFromHash(appId);
      setCreatorKey(key);

      if (window.location.search.includes("created=1")) {
        setShareOpen(true);
        const cleanUrl = window.location.pathname;
        window.history.replaceState(null, "", cleanUrl);
      }
    }
  }, [appId]);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      saveSfxMuted(next);
      return next;
    });
  };

  const triggerAnnihilation = useCallback((payload: AnnihilatedAppResponse, animate: boolean) => {
    setData(payload);
    setConfirmDestroyOpen(false);
    setShareOpen(false);
    if (animate) {
      setShowTombstone(false);
      setPlayingStyle(payload.destroyStyle || "explosion");
    } else {
      setPlayingStyle(null);
      setShowTombstone(true);
    }
    prevStatusRef.current = "annihilated";
  }, []);

  const fetchApp = useCallback(async () => {
    if (!appId) return;
    try {
      const key = creatorKey ?? undefined;
      const res = await fetch(`/api/apps/${appId}`, {
        cache: "no-store",
        headers: key ? { "x-creator-key": key } : {},
      });
      if (res.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const json = (await res.json()) as AppResponse & { error?: string };
      if (!res.ok) {
        setLoadError(json.error || "Could not load this app.");
        setLoading(false);
        return;
      }
      setLoadError(null);
      if (json.status === "annihilated") {
        // Play explosion/black-hole/glitch live if we transitioned from active -> annihilated!
        const wasActive = prevStatusRef.current === "active";
        if (prevStatusRef.current !== "annihilated") {
          triggerAnnihilation(json, wasActive);
        }
      } else {
        setData(json);
        prevStatusRef.current = "active";
      }
    } catch {
      // keep existing UI visible during transient blips
    } finally {
      setLoading(false);
    }
  }, [appId, creatorKey, triggerAnnihilation]);

  // Fast 1.5s server polling, paused while tab is hidden
  useEffect(() => {
    void fetchApp();
    if (prevStatusRef.current === "annihilated") return;

    const tick = () => {
      if (document.visibilityState === "hidden") return;
      if (prevStatusRef.current === "annihilated") return;
      void fetchApp();
    };

    const interval = window.setInterval(tick, POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible" && prevStatusRef.current !== "annihilated") {
        void fetchApp();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchApp]);

  const handleDestroy = async () => {
    if (!creatorKey) return;
    setDestroyBusy(true);
    try {
      const res = await fetch(`/api/apps/${appId}`, {
        method: "DELETE",
        headers: { "x-creator-key": creatorKey },
      });
      const json = (await res.json()) as AnnihilatedAppResponse & { error?: string };
      if (!res.ok) {
        setLoadError(json.error || "Failed to destroy app.");
        setConfirmDestroyOpen(false);
        return;
      }
      triggerAnnihilation(json, true);
    } catch {
      setLoadError("Network error while destroying app.");
    } finally {
      setDestroyBusy(false);
    }
  };

  const shareUrl = origin ? `${origin}/a/${appId}` : `/a/${appId}`;
  const adminUrl = creatorKey && origin ? `${shareUrl}#k=${creatorKey}` : null;

  return (
    <div className="min-h-screen flex flex-col">
      {playingStyle && (
        <AnnihilationOverlay
          style={playingStyle}
          muted={muted}
          onDone={() => {
            setPlayingStyle(null);
            setShowTombstone(true);
          }}
        />
      )}

      <NeoHeader
        muted={muted}
        onToggleMute={toggleMute}
        rightSlot={
          data?.status === "active" ? (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="neo-btn bg-[#00E5FF] px-3 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <QrCode className="w-4 h-4 stroke-[2.5]" />
              <span>Share / QR</span>
            </button>
          ) : null
        }
      />

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-3 pb-16">
        {loading && (
          <div className="neo-card bg-white p-8 text-center mt-8">
            <p className="font-mono text-sm font-bold animate-pulse">
              Loading live AntiApp...
            </p>
          </div>
        )}

        {!loading && notFound && (
          <div className="neo-card bg-white p-8 text-center mt-8">
            <h1 className="text-3xl font-black">App not found</h1>
            <p className="mt-2 text-sm text-[#444] font-medium">
              Check the link — or maybe this AntiApp never existed.
            </p>
            <Link
              href="/"
              className="neo-btn bg-[#FFE600] px-5 py-3 text-sm mt-6 inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4 stroke-[3]" /> Create an AntiApp
            </Link>
          </div>
        )}

        {!loading && loadError && !data && (
          <div className="neo-card bg-[#FF4D8D] text-white p-6 text-center mt-8">
            <h1 className="text-2xl font-black">Something went wrong</h1>
            <p className="mt-2 text-sm font-semibold">{loadError}</p>
            <Link href="/" className="neo-btn bg-white text-[#111] px-4 py-2.5 text-sm mt-5 inline-block">
              Back home
            </Link>
          </div>
        )}

        {!loading && data?.status === "annihilated" && showTombstone && (
          <AnnihilatedScreen
            id={data.id}
            destroyStyle={data.destroyStyle}
            annihilatedAt={data.annihilatedAt}
            onReplay={() => setPlayingStyle(data.destroyStyle)}
          />
        )}

        {!loading && data?.status === "active" && (
          <div className="space-y-4">
            {/* Top status bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="neo-pill bg-[#A3FF12] px-2.5 py-1 font-mono text-[11px] inline-flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  LIVE
                </span>
                <span
                  className={`neo-pill ${TEMPLATE_META[data.template].color} px-2.5 py-1 font-mono text-[11px] uppercase`}
                >
                  {TEMPLATE_META[data.template].label}
                </span>
                {data.isCreator && (
                  <span className="neo-pill bg-[#C4A1FF] px-2.5 py-1 font-mono text-[11px] inline-flex items-center gap-1">
                    <KeyRound className="w-3 h-3" /> CREATOR
                  </span>
                )}
              </div>

              <CountdownBadge expiresAt={data.expiresAt} onExpire={() => void fetchApp()} />
            </div>

            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
                {data.title}
              </h1>
            </div>

            {loadError && (
              <div className="neo-card-sm bg-[#FF4D8D] text-white px-4 py-2 text-xs font-bold">
                {loadError}
              </div>
            )}

            {/* Template body */}
            {data.template === "bill_split" && (
              <BillSplitView
                appId={data.id}
                title={data.title}
                config={data.config as BillSplitConfig}
                entries={data.entries}
                isCreator={data.isCreator}
                creatorKey={creatorKey}
                onMutated={() => void fetchApp()}
                onAnnihilated={(payload) => triggerAnnihilation(payload, true)}
              />
            )}

            {data.template === "quick_vote" && (
              <QuickVoteView
                appId={data.id}
                config={data.config as QuickVoteConfig}
                entries={data.entries}
                onMutated={() => void fetchApp()}
                onAnnihilated={(payload) => triggerAnnihilation(payload, true)}
              />
            )}

            {data.template === "event_rsvp" && (
              <EventRsvpView
                appId={data.id}
                config={data.config as EventRsvpConfig}
                entries={data.entries}
                onMutated={() => void fetchApp()}
                onAnnihilated={(payload) => triggerAnnihilation(payload, true)}
              />
            )}

            {/* Creator controls */}
            {data.isCreator && (
              <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t-[2.5px] border-dashed border-[#111]/25">
                <p className="text-xs font-semibold text-[#555]">
                  Finished early? Trigger the{" "}
                  <strong className="capitalize">{data.destroyStyle.replace("_", " ")}</strong>{" "}
                  wipe on every phone.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmDestroyOpen(true)}
                  className="neo-btn bg-[#FF4D8D] text-white px-5 py-3 text-sm inline-flex items-center gap-2"
                >
                  <Bomb className="w-4 h-4 stroke-[2.8]" />
                  Destroy App
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {data?.status === "active" && (
        <>
          <SharePanel
            title={(data as ActiveAppResponse).title}
            shareUrl={shareUrl}
            adminUrl={adminUrl}
            isCreator={(data as ActiveAppResponse).isCreator}
            open={shareOpen}
            onClose={() => setShareOpen(false)}
          />
          {confirmDestroyOpen && (
            <ConfirmDestroyModal
              title={(data as ActiveAppResponse).title}
              destroyStyle={(data as ActiveAppResponse).destroyStyle}
              busy={destroyBusy}
              onCancel={() => setConfirmDestroyOpen(false)}
              onConfirm={() => void handleDestroy()}
            />
          )}
        </>
      )}
    </div>
  );
}
