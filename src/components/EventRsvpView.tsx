"use client";

import { useEffect, useState } from "react";
import { Calendar, Check, HelpCircle, MapPin, XCircle } from "lucide-react";
import { loadEntryKey, saveEntryKey } from "@/lib/client-keys";
import type {
  AnnihilatedAppResponse,
  EventRsvpConfig,
  EventRsvpEntryData,
  PublicEntry,
} from "@/lib/types";

export function EventRsvpView({
  appId,
  config,
  entries,
  onMutated,
  onAnnihilated,
}: {
  appId: string;
  config: EventRsvpConfig;
  entries: PublicEntry[];
  onMutated: () => void;
  onAnnihilated: (payload: AnnihilatedAppResponse) => void;
}) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busyStatus, setBusyStatus] = useState<"yes" | "no" | "maybe" | null>(null);
  const [myStatus, setMyStatus] = useState<"yes" | "no" | "maybe" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedName = loadEntryKey(appId, "rsvp_name");
    const savedNote = loadEntryKey(appId, "rsvp_note");
    const savedStatus = loadEntryKey(appId, "rsvp_status") as "yes" | "no" | "maybe" | null;
    if (savedName) setName(savedName);
    if (savedNote) setNote(savedNote);
    if (savedStatus) setMyStatus(savedStatus);
  }, [appId]);

  const groups: Record<"yes" | "maybe" | "no", Array<{ name: string; note?: string }>> = {
    yes: [],
    maybe: [],
    no: [],
  };
  entries.forEach((e) => {
    const d = e.data as EventRsvpEntryData;
    if (d.status && groups[d.status]) {
      groups[d.status].push({ name: e.name, note: d.note });
    }
  });

  const formattedEventTime = (() => {
    if (!config.eventAt) return "";
    const date = new Date(config.eventAt);
    if (Number.isNaN(date.getTime())) return config.eventAt;
    return date.toLocaleString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  })();

  const handleRsvp = async (status: "yes" | "no" | "maybe") => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Enter your first name to RSVP.");
      return;
    }
    setBusyStatus(status);
    setError(null);
    try {
      const entryKey = loadEntryKey(appId, "rsvp") || undefined;
      const res = await fetch(`/api/apps/${appId}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template: "event_rsvp",
          name: cleanName,
          status,
          note: note.trim(),
          entryKey,
        }),
      });
      const json = await res.json();
      if (res.status === 410 && json.status === "annihilated") {
        onAnnihilated(json as AnnihilatedAppResponse);
        return;
      }
      if (!res.ok) {
        setError(json.error || "Could not save RSVP.");
        return;
      }
      if (json.entryKey) saveEntryKey(appId, "rsvp", json.entryKey);
      saveEntryKey(appId, "rsvp_name", cleanName);
      saveEntryKey(appId, "rsvp_note", note.trim());
      saveEntryKey(appId, "rsvp_status", status);
      setMyStatus(status);
      onMutated();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusyStatus(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Event details card */}
      <div className="neo-card bg-[#00E5FF] p-5">
        <div className="flex flex-wrap gap-2">
          {formattedEventTime && (
            <span className="neo-pill bg-white px-3 py-1 font-mono text-xs inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {formattedEventTime}
            </span>
          )}
          {config.venue && (
            <span className="neo-pill bg-[#FFE600] px-3 py-1 font-mono text-xs inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {config.venue}
            </span>
          )}
        </div>

        {config.note && (
          <p className="mt-3 text-sm font-semibold bg-white border-2 border-[#111] rounded-lg px-3 py-2">
            {config.note}
          </p>
        )}

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-mono text-[11px] font-bold uppercase tracking-wider">
              First Name
            </label>
            <input
              type="text"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aman"
              className="neo-input w-full mt-1 px-3 py-2 font-bold text-sm"
            />
          </div>
          <div>
            <label className="font-mono text-[11px] font-bold uppercase tracking-wider">
              Short Note (optional)
            </label>
            <input
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Reaching by 6:30"
              className="neo-input w-full mt-1 px-3 py-2 font-semibold text-sm"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <button
            type="button"
            disabled={Boolean(busyStatus)}
            onClick={() => void handleRsvp("yes")}
            className={`neo-btn py-3 px-2 text-sm inline-flex items-center justify-center gap-1.5 bg-[#A3FF12] ${
              myStatus === "yes" ? "ring-4 ring-[#111]" : ""
            }`}
          >
            <Check className="w-4 h-4 stroke-[3]" />
            {busyStatus === "yes" ? "..." : "YES"}
          </button>
          <button
            type="button"
            disabled={Boolean(busyStatus)}
            onClick={() => void handleRsvp("maybe")}
            className={`neo-btn py-3 px-2 text-sm inline-flex items-center justify-center gap-1.5 bg-[#FFE600] ${
              myStatus === "maybe" ? "ring-4 ring-[#111]" : ""
            }`}
          >
            <HelpCircle className="w-4 h-4 stroke-[2.5]" />
            {busyStatus === "maybe" ? "..." : "MAYBE"}
          </button>
          <button
            type="button"
            disabled={Boolean(busyStatus)}
            onClick={() => void handleRsvp("no")}
            className={`neo-btn py-3 px-2 text-sm inline-flex items-center justify-center gap-1.5 bg-[#FF4D8D] text-white ${
              myStatus === "no" ? "ring-4 ring-[#111]" : ""
            }`}
          >
            <XCircle className="w-4 h-4 stroke-[2.5]" />
            {busyStatus === "no" ? "..." : "NO"}
          </button>
        </div>
      </div>

      {error && (
        <div className="neo-card-sm bg-[#FF4D8D] text-white px-4 py-2.5 text-sm font-bold">
          {error}
        </div>
      )}

      {/* Attendance breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(
          [
            { key: "yes", label: "Going", color: "bg-[#A3FF12]" },
            { key: "maybe", label: "Maybe", color: "bg-[#FFE600]" },
            { key: "no", label: "Can't make it", color: "bg-[#FF4D8D] text-white" },
          ] as const
        ).map((bucket) => (
          <div key={bucket.key} className="neo-card-sm bg-white overflow-hidden">
            <div className={`${bucket.color} border-b-[2.5px] border-[#111] px-3.5 py-2 flex items-center justify-between`}>
              <span className="font-black text-sm uppercase">{bucket.label}</span>
              <span className="font-mono font-black text-sm">{groups[bucket.key].length}</span>
            </div>
            <div className="p-3 space-y-2 min-h-[76px]">
              {groups[bucket.key].length === 0 ? (
                <p className="font-mono text-[11px] text-[#777]">Nobody yet</p>
              ) : (
                groups[bucket.key].map((g, idx) => (
                  <div
                    key={`${g.name}-${idx}`}
                    className="bg-[#FFF8E7] border-[1.5px] border-[#111] rounded-lg px-2.5 py-1.5"
                  >
                    <p className="font-bold text-sm leading-tight">{g.name}</p>
                    {g.note && (
                      <p className="text-[11px] text-[#444] mt-0.5 leading-snug">{g.note}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
