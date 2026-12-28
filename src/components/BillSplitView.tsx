"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, CheckCircle2, Clock, ExternalLink, IndianRupee, QrCode, ShieldAlert, Undo2, X } from "lucide-react";
import { loadEntryKey, saveEntryKey } from "@/lib/client-keys";
import { buildUpiLink, formatMoney } from "@/lib/upi";
import type {
  AnnihilatedAppResponse,
  BillSplitConfig,
  BillSplitEntryData,
  PublicEntry,
} from "@/lib/types";

export function BillSplitView({
  appId,
  title,
  config,
  entries,
  isCreator,
  creatorKey,
  onMutated,
  onAnnihilated,
}: {
  appId: string;
  title: string;
  config: BillSplitConfig;
  entries: PublicEntry[];
  isCreator: boolean;
  creatorKey: string | null;
  onMutated: () => void;
  onAnnihilated: (payload: AnnihilatedAppResponse) => void;
}) {
  const [busyPerson, setBusyPerson] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [upiModalPerson, setUpiModalPerson] = useState<{ name: string; amount: number } | null>(
    null
  );
  const [upiQr, setUpiQr] = useState<string>("");

  const entryByName = new Map<string, BillSplitEntryData>();
  entries.forEach((e) => {
    entryByName.set(e.name.toLowerCase(), e.data as BillSplitEntryData);
  });

  const confirmedCount = config.people.filter(
    (p) => entryByName.get(p.name.toLowerCase())?.confirmed
  ).length;
  const markedCount = config.people.filter((p) => {
    const d = entryByName.get(p.name.toLowerCase());
    return d?.markedPaid || d?.confirmed;
  }).length;
  const confirmedAmount = config.people.reduce(
    (sum, p) => sum + (entryByName.get(p.name.toLowerCase())?.confirmed ? p.amount : 0),
    0
  );
  const pct = config.people.length ? Math.round((confirmedCount / config.people.length) * 100) : 0;

  const activeUpiLink =
    upiModalPerson && config.upiId
      ? buildUpiLink({
          upiId: config.upiId,
          payeeName: title,
          amount: upiModalPerson.amount,
          note: `${title} - ${upiModalPerson.name}`,
          currency: config.currency,
        })
      : "";

  useEffect(() => {
    if (!activeUpiLink) {
      setUpiQr("");
      return;
    }
    let alive = true;
    QRCode.toDataURL(activeUpiLink, {
      width: 260,
      margin: 2,
      color: { dark: "#111111", light: "#FFFFFF" },
    })
      .then((url) => {
        if (alive) setUpiQr(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activeUpiLink]);

  const handleMarkPaid = async (personName: string, markedPaid: boolean) => {
    setBusyPerson(personName);
    setError(null);
    try {
      const slot = personName.toLowerCase();
      const entryKey = loadEntryKey(appId, slot) || undefined;
      const res = await fetch(`/api/apps/${appId}/entries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(creatorKey ? { "x-creator-key": creatorKey } : {}),
        },
        body: JSON.stringify({
          template: "bill_split",
          personName,
          markedPaid,
          entryKey,
        }),
      });
      const json = await res.json();
      if (res.status === 410 && json.status === "annihilated") {
        onAnnihilated(json as AnnihilatedAppResponse);
        return;
      }
      if (!res.ok) {
        setError(json.error || "Could not update payment status.");
        return;
      }
      if (json.entryKey) {
        saveEntryKey(appId, slot, json.entryKey);
      }
      onMutated();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusyPerson(null);
    }
  };

  const handleConfirm = async (personName: string, confirmed: boolean) => {
    if (!creatorKey) return;
    setBusyPerson(personName);
    setError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/confirm`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-creator-key": creatorKey,
        },
        body: JSON.stringify({ personName, confirmed }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not confirm payment.");
        return;
      }
      if (json.annihilated) {
        onAnnihilated(json.annihilated as AnnihilatedAppResponse);
        return;
      }
      onMutated();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusyPerson(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Totals + progress */}
      <div className="neo-card bg-[#FFE600] p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#111]/75">
              Total Bill
            </p>
            <p className="text-4xl font-black tracking-tight">
              {formatMoney(config.total, config.currency)}
            </p>
          </div>
          <div className="text-right font-mono">
            <p className="text-xs font-bold text-[#111]/75">CONFIRMED</p>
            <p className="text-lg font-black">
              {confirmedCount}/{config.people.length} ({formatMoney(confirmedAmount, config.currency)})
            </p>
          </div>
        </div>

        <div className="mt-4 h-5 bg-white border-[2.5px] border-[#111] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#A3FF12] border-r-[2.5px] border-[#111] transition-all duration-300"
            style={{ width: `${Math.max(pct, markedCount > 0 && pct === 0 ? 4 : 0)}%` }}
          />
        </div>
        <p className="mt-2 text-xs font-bold">
          {config.ends === "all_paid"
            ? "Auto-annihilates the instant every share is confirmed by the creator."
            : "Runs until the timer expires or the creator hits Destroy."}
        </p>
        {config.note && (
          <p className="mt-2 text-sm font-semibold bg-white/80 border-2 border-[#111] rounded-lg px-3 py-1.5">
            {config.note}
          </p>
        )}
      </div>

      {/* Honest money disclaimer + UPI badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold px-1">
        <span className="inline-flex items-center gap-1.5 text-[#333]">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          Tracks who says they paid — does not move or verify money.
        </span>
        {config.upiId && (
          <span className="neo-pill bg-[#00E5FF] px-2.5 py-0.5 font-mono text-[11px] inline-flex items-center gap-1">
            <IndianRupee className="w-3 h-3" />
            UPI: {config.upiId}
          </span>
        )}
      </div>

      {error && (
        <div className="neo-card-sm bg-[#FF4D8D] text-white px-4 py-2.5 text-sm font-bold">
          {error}
        </div>
      )}

      {/* People list */}
      <div className="space-y-3">
        {config.people.map((person) => {
          const state = entryByName.get(person.name.toLowerCase());
          const isConfirmed = Boolean(state?.confirmed);
          const isMarked = Boolean(state?.markedPaid);
          const isBusy = busyPerson === person.name;
          const canUndoMark =
            !isConfirmed &&
            isMarked &&
            (isCreator || Boolean(loadEntryKey(appId, person.name.toLowerCase())));

          return (
            <div
              key={person.name}
              className={`neo-card-sm p-4 transition-colors ${
                isConfirmed
                  ? "bg-[#A3FF12]"
                  : isMarked
                  ? "bg-[#FFF2A6]"
                  : "bg-white"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-lg tracking-tight truncate">
                      {person.name}
                    </span>
                    {isConfirmed ? (
                      <span className="neo-pill bg-white px-2.5 py-0.5 font-mono text-[10px] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> CONFIRMED
                      </span>
                    ) : isMarked ? (
                      <span className="neo-pill bg-[#FFE600] px-2.5 py-0.5 font-mono text-[10px] inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> WAITING CONFIRM
                      </span>
                    ) : (
                      <span className="neo-pill bg-[#F4F4F4] px-2.5 py-0.5 font-mono text-[10px] text-[#555]">
                        UNPAID
                      </span>
                    )}
                  </div>
                  <p className="font-mono font-black text-xl mt-0.5">
                    {formatMoney(person.amount, config.currency)}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {config.upiId && !isConfirmed && (
                    <button
                      type="button"
                      onClick={() => setUpiModalPerson(person)}
                      className="neo-btn bg-[#00E5FF] px-3 py-2 text-xs inline-flex items-center gap-1.5"
                    >
                      <QrCode className="w-3.5 h-3.5 stroke-[2.5]" />
                      Pay UPI
                    </button>
                  )}

                  {!isConfirmed && !isMarked && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleMarkPaid(person.name, true)}
                      className="neo-btn bg-[#FFE600] px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      {isBusy ? "..." : "I Paid"}
                    </button>
                  )}

                  {canUndoMark && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleMarkPaid(person.name, false)}
                      className="neo-btn bg-white px-2.5 py-2 text-xs inline-flex items-center gap-1"
                      title="Undo paid mark"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo
                    </button>
                  )}

                  {isCreator && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleConfirm(person.name, !isConfirmed)}
                      className={`neo-btn px-3.5 py-2 text-xs inline-flex items-center gap-1.5 ${
                        isConfirmed
                          ? "bg-white text-[#111]"
                          : "bg-[#111] text-[#A3FF12]"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                      {isBusy ? "..." : isConfirmed ? "Unconfirm" : "Confirm"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* UPI QR Modal */}
      {upiModalPerson && config.upiId && (
        <div
          className="fixed inset-0 z-40 bg-[#111]/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="neo-card bg-white max-w-sm w-full p-6 text-center relative">
            <button
              type="button"
              onClick={() => setUpiModalPerson(null)}
              className="absolute top-3 right-3 w-8 h-8 rounded-lg border-2 border-[#111] bg-[#FFF8E7] flex items-center justify-center"
              aria-label="Close UPI QR"
            >
              <X className="w-4 h-4 stroke-[2.5]" />
            </button>

            <span className="neo-pill bg-[#00E5FF] px-3 py-1 font-mono text-xs inline-block">
              UPI PAYMENT
            </span>
            <h3 className="mt-3 text-xl font-black">
              {upiModalPerson.name}&apos;s share
            </h3>
            <p className="font-mono font-black text-3xl mt-1">
              {formatMoney(upiModalPerson.amount, config.currency)}
            </p>
            <p className="font-mono text-xs text-[#555] mt-1 break-all">{config.upiId}</p>

            <div className="mt-4 inline-block bg-white border-[3px] border-[#111] shadow-[4px_4px_0_#111] rounded-xl p-2.5">
              {upiQr ? (
                <img src={upiQr} alt="UPI payment QR code" className="w-44 h-44 block" />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center font-mono text-xs">
                  Loading QR...
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <a
                href={activeUpiLink}
                className="neo-btn bg-[#A3FF12] py-2.5 px-4 text-sm inline-flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4 stroke-[2.5]" />
                Open UPI App
              </a>
              <button
                type="button"
                onClick={() => {
                  const target = upiModalPerson.name;
                  setUpiModalPerson(null);
                  void handleMarkPaid(target, true);
                }}
                className="neo-btn bg-[#FFE600] py-2.5 px-4 text-sm"
              >
                Done — Mark as Paid
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
