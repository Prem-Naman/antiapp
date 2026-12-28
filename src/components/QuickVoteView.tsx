"use client";

import { useEffect, useState } from "react";
import { Check, Vote } from "lucide-react";
import { loadEntryKey, saveEntryKey } from "@/lib/client-keys";
import type {
  AnnihilatedAppResponse,
  PublicEntry,
  QuickVoteConfig,
  QuickVoteEntryData,
} from "@/lib/types";

const BAR_COLORS = ["bg-[#FFE600]", "bg-[#FF4D8D]", "bg-[#00E5FF]", "bg-[#A3FF12]", "bg-[#C4A1FF]", "bg-[#FF7A00]"];

export function QuickVoteView({
  appId,
  config,
  entries,
  onMutated,
  onAnnihilated,
}: {
  appId: string;
  config: QuickVoteConfig;
  entries: PublicEntry[];
  onMutated: () => void;
  onAnnihilated: (payload: AnnihilatedAppResponse) => void;
}) {
  const [name, setName] = useState("");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    const savedKey = loadEntryKey(appId, "vote");
    const savedName = loadEntryKey(appId, "vote_name");
    if (savedKey) setHasVoted(true);
    if (savedName) setName(savedName);
  }, [appId]);

  const totalVotes = entries.length;
  const counts = config.options.map(() => 0);
  const votersByOption: string[][] = config.options.map(() => []);

  entries.forEach((e) => {
    const d = e.data as QuickVoteEntryData;
    if (typeof d.optionIndex === "number" && d.optionIndex >= 0 && d.optionIndex < config.options.length) {
      counts[d.optionIndex] += 1;
      votersByOption[d.optionIndex].push(e.name);
    }
  });

  const maxCount = Math.max(0, ...counts);

  const handleVote = async (optionIndex: number) => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Enter your first name first so friends know who voted.");
      return;
    }
    setBusy(true);
    setError(null);
    setSavedBanner(false);
    try {
      const entryKey = loadEntryKey(appId, "vote") || undefined;
      const res = await fetch(`/api/apps/${appId}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template: "quick_vote",
          name: cleanName,
          optionIndex,
          entryKey,
        }),
      });
      const json = await res.json();
      if (res.status === 410 && json.status === "annihilated") {
        onAnnihilated(json as AnnihilatedAppResponse);
        return;
      }
      if (!res.ok) {
        setError(json.error || "Could not submit vote.");
        return;
      }
      if (json.entryKey) saveEntryKey(appId, "vote", json.entryKey);
      saveEntryKey(appId, "vote_name", cleanName);
      setSelectedIndex(optionIndex);
      setHasVoted(true);
      setSavedBanner(true);
      window.setTimeout(() => setSavedBanner(false), 2200);
      onMutated();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header / name box */}
      <div className="neo-card bg-[#FF4D8D] text-white p-5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="neo-pill bg-[#FFE600] text-[#111] px-3 py-0.5 font-mono text-xs inline-flex items-center gap-1.5">
            <Vote className="w-3.5 h-3.5" />
            {totalVotes} {totalVotes === 1 ? "VOTE" : "VOTES"} LIVE
          </span>
          <span className="font-mono text-xs font-bold">
            {hasVoted ? "Tap any option to switch your vote" : "Pick once — change anytime"}
          </span>
        </div>

        {config.note && (
          <p className="mt-3 text-sm font-semibold bg-white text-[#111] border-2 border-[#111] rounded-lg px-3 py-1.5">
            {config.note}
          </p>
        )}

        <div className="mt-4">
          <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-white/90">
            Your First Name
          </label>
          <input
            type="text"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Riya"
            className="neo-input w-full mt-1.5 px-3.5 py-2.5 font-bold text-base"
          />
        </div>
      </div>

      {error && (
        <div className="neo-card-sm bg-[#FFE600] text-[#111] px-4 py-2.5 text-sm font-bold">
          {error}
        </div>
      )}

      {savedBanner && (
        <div className="neo-card-sm bg-[#A3FF12] text-[#111] px-4 py-2 text-sm font-black inline-flex items-center gap-2">
          <Check className="w-4 h-4 stroke-[3]" /> Vote locked in live!
        </div>
      )}

      {/* Options with live bars */}
      <div className="space-y-3">
        {config.options.map((opt, idx) => {
          const count = counts[idx];
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const isLeading = maxCount > 0 && count === maxCount;
          const isMine = selectedIndex === idx;
          const barColor = BAR_COLORS[idx % BAR_COLORS.length];

          return (
            <button
              key={`${opt}-${idx}`}
              type="button"
              disabled={busy}
              onClick={() => void handleVote(idx)}
              className={`w-full text-left neo-card-sm bg-white overflow-hidden relative transition-transform hover:-translate-y-0.5 active:translate-y-0.5 ${
                isMine ? "ring-4 ring-[#111]" : ""
              }`}
            >
              {/* Animated fill bar */}
              <div
                className={`absolute inset-y-0 left-0 ${barColor} opacity-85 transition-all duration-500 border-r-[2px] border-[#111]/40`}
                style={{ width: `${pct}%` }}
                aria-hidden
              />
              <div className="relative z-10 p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-lg leading-snug">{opt}</span>
                    {isLeading && totalVotes > 0 && (
                      <span className="neo-pill bg-[#111] text-[#FFE600] px-2 py-0.5 font-mono text-[10px]">
                        LEADING
                      </span>
                    )}
                    {isMine && (
                      <span className="neo-pill bg-white px-2 py-0.5 font-mono text-[10px] inline-flex items-center gap-1">
                        <Check className="w-3 h-3 stroke-[3]" /> YOU
                      </span>
                    )}
                  </div>
                  {votersByOption[idx].length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {votersByOption[idx].map((voter, vIdx) => (
                        <span
                          key={`${voter}-${vIdx}`}
                          className="bg-white/90 border border-[#111] rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                        >
                          {voter}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0 font-mono">
                  <p className="text-2xl font-black leading-none">{pct}%</p>
                  <p className="text-[11px] font-bold mt-1">{count} vote{count === 1 ? "" : "s"}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
