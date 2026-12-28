"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Bomb,
  Calendar,
  IndianRupee,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Vote,
  Wand2,
} from "lucide-react";
import { AnnihilationOverlay } from "@/components/AnnihilationOverlay";
import { NeoHeader } from "@/components/NeoHeader";
import {
  DESTROY_STYLES,
  DURATION_PRESETS,
  SAMPLE_PROMPTS,
  TEMPLATE_META,
} from "@/lib/constants";
import { loadSfxMuted, saveCreatorKey, saveSfxMuted } from "@/lib/client-keys";
import { formatMoney, splitEqually } from "@/lib/upi";
import type {
  BillSplitConfig,
  DestroyStyle,
  EventRsvpConfig,
  GenerateResult,
  QuickVoteConfig,
  TemplateType,
} from "@/lib/types";

function makeDefaultBill(): BillSplitConfig {
  const shares = splitEqually(1200, 3);
  return {
    currency: "INR",
    total: 1200,
    splitMode: "equal",
    people: [
      { name: "Aman", amount: shares[0] },
      { name: "Riya", amount: shares[1] },
      { name: "You", amount: shares[2] },
    ],
    upiId: "",
    note: "",
    ends: "all_paid",
  };
}

const DEFAULT_VOTE: QuickVoteConfig = {
  options: ["Pizza", "Biryani", "Momos"],
  note: "",
  ends: "deadline",
};

const DEFAULT_RSVP: EventRsvpConfig = {
  eventAt: "",
  venue: "",
  note: "",
  ends: "event_time",
};

export function CreationFlow() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [muted, setMuted] = useState(() => (typeof window !== "undefined" ? loadSfxMuted() : false));
  const [step, setStep] = useState<"prompt" | "review">("prompt");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Draft state
  const [template, setTemplate] = useState<TemplateType>("bill_split");
  const [title, setTitle] = useState("Goa Trip Bill");
  const [destroyStyle, setDestroyStyle] = useState<DestroyStyle>("explosion");
  const [expiresInMinutes, setExpiresInMinutes] = useState<number>(72 * 60);
  const [billSplit, setBillSplit] = useState<BillSplitConfig>(makeDefaultBill);
  const [quickVote, setQuickVote] = useState<QuickVoteConfig>(DEFAULT_VOTE);
  const [eventRsvp, setEventRsvp] = useState<EventRsvpConfig>(DEFAULT_RSVP);
  const [previewStyle, setPreviewStyle] = useState<DestroyStyle | null>(null);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      saveSfxMuted(next);
      return next;
    });
  };

  const applyEqualSplit = (nextTotal: number, nextPeople: BillSplitConfig["people"]) => {
    const shares = splitEqually(Math.max(0, nextTotal), nextPeople.length);
    return nextPeople.map((p, idx) => ({ ...p, amount: shares[idx] ?? 0 }));
  };

  const handleGenerate = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? prompt).trim();
    if (text.length < 3) {
      setError("Type a short sentence first — or pick a sample chip below.");
      return;
    }
    if (overridePrompt) setPrompt(overridePrompt);
    setAiBusy(true);
    setError(null);
    setAiNotice(null);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text }),
      });
      const json = (await res.json()) as GenerateResult & { error?: string };

      if (!res.ok) {
        setError(json.error || "AI couldn't parse that. Switched you to the manual form.");
        setStep("review");
        return;
      }

      if (!json.supported) {
        setAiNotice(
          json.message ||
            "AntiApp v1 supports Bill Split, Quick Vote, and Event RSVP. Pick a template below!"
        );
        if (json.suggestedTemplate) setTemplate(json.suggestedTemplate);
        setStep("review");
        return;
      }

      const d = json.draft;
      if (d?.template) setTemplate(d.template);
      if (d?.title) setTitle(d.title);
      if (d?.expiresInMinutes) setExpiresInMinutes(d.expiresInMinutes);
      if (d?.billSplit) {
        setBillSplit((prev) => ({
          ...prev,
          ...d.billSplit,
          people:
            d.billSplit?.people && d.billSplit.people.length >= 2
              ? d.billSplit.people
              : prev.people,
          upiId: prev.upiId || "",
        }));
      }
      if (d?.quickVote) {
        setQuickVote((prev) => ({
          ...prev,
          ...d.quickVote,
          options:
            d.quickVote?.options && d.quickVote.options.length >= 2
              ? d.quickVote.options
              : prev.options,
        }));
      }
      if (d?.eventRsvp) {
        setEventRsvp((prev) => ({ ...prev, ...d.eventRsvp }));
      }
      setAiNotice("Parsed by Gemini — double-check details, pick your wipe style, and launch!");
      setStep("review");
    } catch {
      setError("Network issue calling AI. Opened the manual form so you're not blocked.");
      setStep("review");
    } finally {
      setAiBusy(false);
    }
  };

  const openManualTemplate = (tpl: TemplateType) => {
    setTemplate(tpl);
    setError(null);
    setAiNotice(null);
    if (tpl === "bill_split") {
      setTitle("Trip Bill Split");
      setExpiresInMinutes(72 * 60);
    } else if (tpl === "quick_vote") {
      setTitle("Dinner Poll");
      setExpiresInMinutes(6 * 60);
    } else {
      setTitle("Weekend Hangout");
      setExpiresInMinutes(48 * 60);
    }
    setStep("review");
  };

  const handleLaunch = async () => {
    setError(null);
    if (!title.trim()) {
      setError("Give your mini-app a short title.");
      return;
    }

    let payload: Record<string, unknown>;
    if (template === "bill_split") {
      const cleanedPeople = billSplit.people
        .map((p) => ({ name: p.name.trim(), amount: Number(p.amount) }))
        .filter((p) => p.name.length > 0 && p.amount > 0);
      if (cleanedPeople.length < 2) {
        setError("Add at least 2 people with positive amounts.");
        return;
      }
      const total = Number(cleanedPeople.reduce((s, p) => s + p.amount, 0).toFixed(2));
      payload = {
        template: "bill_split",
        title: title.trim(),
        destroyStyle,
        expiresInMinutes,
        config: {
          ...billSplit,
          total,
          people: cleanedPeople,
          upiId: billSplit.upiId?.trim() || "",
          note: billSplit.note?.trim() || "",
        },
      };
    } else if (template === "quick_vote") {
      const cleanedOptions = quickVote.options.map((o) => o.trim()).filter(Boolean);
      if (cleanedOptions.length < 2) {
        setError("Add at least 2 vote options.");
        return;
      }
      payload = {
        template: "quick_vote",
        title: title.trim(),
        destroyStyle,
        expiresInMinutes,
        config: {
          options: cleanedOptions,
          note: quickVote.note?.trim() || "",
          ends: "deadline",
        },
      };
    } else {
      payload = {
        template: "event_rsvp",
        title: title.trim(),
        destroyStyle,
        expiresInMinutes,
        config: {
          eventAt: eventRsvp.eventAt?.trim() || "",
          venue: eventRsvp.venue?.trim() || "",
          note: eventRsvp.note?.trim() || "",
          ends: eventRsvp.ends,
        },
      };
    }

    setCreateBusy(true);
    try {
      const res = await fetch("/api/apps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not create app.");
        return;
      }
      if (json.id && json.creatorKey) {
        saveCreatorKey(json.id, json.creatorKey);
      }
      router.push(`/a/${json.id}?created=1`);
    } catch {
      setError("Network error while creating app.");
    } finally {
      setCreateBusy(false);
    }
  };

  const billSum = Number(billSplit.people.reduce((s, p) => s + (Number(p.amount) || 0), 0).toFixed(2));

  return (
    <div className="min-h-screen flex flex-col">
      {previewStyle && (
        <AnnihilationOverlay
          style={previewStyle}
          muted={muted}
          onDone={() => setPreviewStyle(null)}
        />
      )}

      <NeoHeader muted={muted} onToggleMute={toggleMute} />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-6 pb-16">
        {/* Hero */}
        <section className="text-center mb-7">
          <div className="inline-flex items-center gap-1.5 neo-pill bg-[#A3FF12] px-3 py-1 font-mono text-[11px] uppercase tracking-wider mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            Ephemeral micro-apps · Zero login
          </div>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.03]">
            One job.{" "}
            <span className="inline-block bg-[#FFE600] border-[3px] border-[#111] shadow-[5px_5px_0_#111] px-3 py-0.5 rounded-xl -rotate-1 mt-1 sm:mt-0">
              Then boom.
            </span>
          </h1>
          <p className="mt-4 text-base sm:text-lg font-medium text-[#2c2c2c] max-w-xl mx-auto leading-snug">
            Type a sentence in <strong>English or Hinglish</strong>. Get a live shared
            link &amp; QR code. When everyone&apos;s done, it{" "}
            <span className="underline decoration-[3px] decoration-[#FF4D8D]">
              annihilates itself
            </span>
            .
          </p>
        </section>

        {/* Step 1: AI Sentence Input */}
        <section className="neo-card bg-white p-5 sm:p-6">
          <label
            htmlFor="antiapp-prompt"
            className="font-mono text-xs font-bold uppercase tracking-wider text-[#555] flex items-center gap-1.5"
          >
            <Wand2 className="w-4 h-4 text-[#FF4D8D]" />
            Describe what your group needs
          </label>
          <textarea
            id="antiapp-prompt"
            rows={2}
            maxLength={400}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                void handleGenerate();
              }
            }}
            placeholder='e.g. "Split Rs 6000 for Goa between Aman, Riya, Sam, Neha and You"'
            className="neo-input w-full mt-2 px-4 py-3 text-base font-semibold resize-none placeholder:text-[#888]"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                disabled={aiBusy}
                onClick={() => void handleGenerate(sample.prompt)}
                className={`neo-pill ${sample.accent} px-3 py-1.5 text-xs hover:-translate-y-0.5 transition-transform inline-flex items-center gap-1.5 cursor-pointer`}
              >
                <span className="font-mono text-[9px] bg-white border border-[#111] rounded px-1">
                  {sample.tag}
                </span>
                {sample.label}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void handleGenerate()}
              className="neo-btn bg-[#FFE600] flex-1 py-3 px-5 text-base inline-flex items-center justify-center gap-2"
            >
              <Sparkles className="w-5 h-5 stroke-[2.5]" />
              {aiBusy ? "AI reading your sentence..." : "Build my AntiApp"}
              {!aiBusy && <ArrowRight className="w-4 h-4 stroke-[3]" />}
            </button>
            <button
              type="button"
              onClick={() => setStep(step === "review" ? "prompt" : "review")}
              className="neo-btn bg-white py-3 px-4 text-sm"
            >
              {step === "review" ? "Hide editor" : "Manual form"}
            </button>
          </div>
        </section>

        {/* Quick template cards when still on prompt step */}
        {step === "prompt" && (
          <section className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {(
              [
                { id: "bill_split", Icon: IndianRupee },
                { id: "quick_vote", Icon: Vote },
                { id: "event_rsvp", Icon: Calendar },
              ] as const
            ).map(({ id, Icon }) => {
              const meta = TEMPLATE_META[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => openManualTemplate(id)}
                  className={`neo-card-sm ${meta.color} p-4 text-left hover:-translate-y-1 transition-transform cursor-pointer`}
                >
                  <span className="w-9 h-9 bg-white border-2 border-[#111] rounded-lg flex items-center justify-center shadow-[2px_2px_0_#111]">
                    <Icon className="w-5 h-5 stroke-[2.5]" />
                  </span>
                  <h2 className="mt-3 font-black text-lg leading-tight">{meta.label}</h2>
                  <p className="mt-1 text-xs font-semibold text-[#111]/85 leading-snug">
                    {meta.shortDesc}
                  </p>
                  <p className="mt-2 font-mono text-[10px] font-bold uppercase text-[#111]/70">
                    Ends: {meta.endRule}
                  </p>
                </button>
              );
            })}
          </section>
        )}

        {/* Alerts */}
        {aiNotice && (
          <div className="mt-5 neo-card-sm bg-[#A3FF12] px-4 py-3 text-sm font-bold flex items-start gap-2">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{aiNotice}</span>
          </div>
        )}
        {error && (
          <div className="mt-5 neo-card-sm bg-[#FF4D8D] text-white px-4 py-3 text-sm font-bold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 2: Review & Launch Form */}
        {step === "review" && (
          <section className="mt-6 neo-card bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-2xl font-black tracking-tight">Check &amp; arm it</h2>
              <div className="flex flex-wrap gap-1.5">
                {(["bill_split", "quick_vote", "event_rsvp"] as TemplateType[]).map((tpl) => {
                  const active = template === tpl;
                  return (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setTemplate(tpl)}
                      className={`neo-pill px-3 py-1 text-xs cursor-pointer ${
                        active ? `${TEMPLATE_META[tpl].color} ring-2 ring-[#111]` : "bg-white"
                      }`}
                    >
                      {TEMPLATE_META[tpl].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#555]">
                Mini-app Title
              </label>
              <input
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="neo-input w-full mt-1.5 px-3.5 py-2.5 font-black text-lg"
                placeholder="e.g. Goa trip split"
              />
            </div>

            {/* Template-specific editor */}
            {template === "bill_split" && (
              <div className="space-y-4 bg-[#FFF8E7] border-[2.5px] border-[#111] rounded-xl p-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="font-mono text-[10px] font-bold uppercase text-[#555]">
                      Currency
                    </label>
                    <select
                      value={billSplit.currency}
                      onChange={(e) =>
                        setBillSplit((prev) => ({ ...prev, currency: e.target.value }))
                      }
                      className="neo-input w-full mt-1 px-2.5 py-2 font-mono font-bold text-sm"
                    >
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                    </select>
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <label className="font-mono text-[10px] font-bold uppercase text-[#555]">
                      Total ({billSplit.currency})
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={billSplit.splitMode === "equal" ? billSplit.total : billSum}
                      disabled={billSplit.splitMode === "custom"}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setBillSplit((prev) => ({
                          ...prev,
                          total: val,
                          people: applyEqualSplit(val, prev.people),
                        }));
                      }}
                      className="neo-input w-full mt-1 px-3 py-2 font-mono font-black text-sm disabled:bg-[#EFEFEF]"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="font-mono text-[10px] font-bold uppercase text-[#555]">
                      Split Mode
                    </label>
                    <div className="mt-1 grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setBillSplit((prev) => ({
                            ...prev,
                            splitMode: "equal",
                            people: applyEqualSplit(billSum || prev.total, prev.people),
                            total: billSum || prev.total,
                          }))
                        }
                        className={`border-2 border-[#111] rounded-lg py-2 font-mono text-[11px] font-bold cursor-pointer ${
                          billSplit.splitMode === "equal" ? "bg-[#FFE600]" : "bg-white"
                        }`}
                      >
                        Equal
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBillSplit((prev) => ({ ...prev, splitMode: "custom" }))
                        }
                        className={`border-2 border-[#111] rounded-lg py-2 font-mono text-[11px] font-bold cursor-pointer ${
                          billSplit.splitMode === "custom" ? "bg-[#FFE600]" : "bg-white"
                        }`}
                      >
                        Custom
                      </button>
                    </div>
                  </div>
                </div>

                {/* People list */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase text-[#555]">
                      People ({billSplit.people.length}) — first names only
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBillSplit((prev) => {
                          const nextPeople = [
                            ...prev.people,
                            { name: `Friend ${prev.people.length + 1}`, amount: 0 },
                          ];
                          return {
                            ...prev,
                            people:
                              prev.splitMode === "equal"
                                ? applyEqualSplit(prev.total, nextPeople)
                                : nextPeople,
                          };
                        })
                      }
                      className="neo-pill bg-[#A3FF12] px-2.5 py-0.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 stroke-[3]" /> Add person
                    </button>
                  </div>

                  {billSplit.people.map((person, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={40}
                        value={person.name}
                        onChange={(e) => {
                          const nextPeople = billSplit.people.map((p, i) =>
                            i === idx ? { ...p, name: e.target.value } : p
                          );
                          setBillSplit((prev) => ({ ...prev, people: nextPeople }));
                        }}
                        placeholder="First name"
                        className="neo-input flex-1 px-3 py-1.5 font-bold text-sm min-w-0"
                      />
                      <input
                        type="number"
                        min={0}
                        step="any"
                        disabled={billSplit.splitMode === "equal"}
                        value={person.amount}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          const nextPeople = billSplit.people.map((p, i) =>
                            i === idx ? { ...p, amount: val } : p
                          );
                          const sum = Number(
                            nextPeople.reduce((s, p) => s + p.amount, 0).toFixed(2)
                          );
                          setBillSplit((prev) => ({ ...prev, people: nextPeople, total: sum }));
                        }}
                        className="neo-input w-28 px-2.5 py-1.5 font-mono font-bold text-sm text-right disabled:bg-[#EFEFEF]"
                      />
                      {billSplit.people.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setBillSplit((prev) => {
                              const nextPeople = prev.people.filter((_, i) => i !== idx);
                              return {
                                ...prev,
                                people:
                                  prev.splitMode === "equal"
                                    ? applyEqualSplit(prev.total, nextPeople)
                                    : nextPeople,
                              };
                            })
                          }
                          className="w-8 h-8 rounded-lg border-2 border-[#111] bg-white hover:bg-[#FF4D8D] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                          aria-label="Remove person"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <p className="font-mono text-[11px] font-bold text-right text-[#444]">
                    Sum: {formatMoney(billSum, billSplit.currency)}
                  </p>
                </div>

                {/* Optional UPI ID */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t-2 border-dashed border-[#111]/20">
                  <div>
                    <label className="font-mono text-[10px] font-bold uppercase text-[#555]">
                      Your UPI ID (optional — makes QR)
                    </label>
                    <input
                      type="text"
                      value={billSplit.upiId || ""}
                      onChange={(e) =>
                        setBillSplit((prev) => ({ ...prev, upiId: e.target.value }))
                      }
                      placeholder="e.g. aman@okaxis"
                      className="neo-input w-full mt-1 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono text-[10px] font-bold uppercase text-[#555]">
                      Auto-annihilate rule
                    </label>
                    <select
                      value={billSplit.ends}
                      onChange={(e) =>
                        setBillSplit((prev) => ({
                          ...prev,
                          ends: e.target.value as "all_paid" | "deadline",
                        }))
                      }
                      className="neo-input w-full mt-1 px-3 py-2 font-bold text-sm"
                    >
                      <option value="all_paid">When all confirmed (or timer)</option>
                      <option value="deadline">Only when timer expires / Destroy</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {template === "quick_vote" && (
              <div className="space-y-3 bg-[#FFF0F6] border-[2.5px] border-[#111] rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#555]">
                    Options ({quickVote.options.length}/10)
                  </span>
                  {quickVote.options.length < 10 && (
                    <button
                      type="button"
                      onClick={() =>
                        setQuickVote((prev) => ({
                          ...prev,
                          options: [...prev.options, ""],
                        }))
                      }
                      className="neo-pill bg-[#A3FF12] px-2.5 py-0.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 stroke-[3]" /> Add option
                    </button>
                  )}
                </div>
                {quickVote.options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-7 h-7 bg-[#FFE600] border-2 border-[#111] rounded-md font-mono font-black text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      maxLength={100}
                      value={opt}
                      onChange={(e) =>
                        setQuickVote((prev) => ({
                          ...prev,
                          options: prev.options.map((o, i) => (i === idx ? e.target.value : o)),
                        }))
                      }
                      placeholder={`Option ${idx + 1}`}
                      className="neo-input flex-1 px-3 py-1.5 font-bold text-sm"
                    />
                    {quickVote.options.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuickVote((prev) => ({
                            ...prev,
                            options: prev.options.filter((_, i) => i !== idx),
                          }))
                        }
                        className="w-8 h-8 rounded-lg border-2 border-[#111] bg-white hover:bg-[#FF4D8D] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Remove option"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <input
                  type="text"
                  maxLength={200}
                  value={quickVote.note || ""}
                  onChange={(e) => setQuickVote((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="Optional note (e.g. Ordering at 9 PM sharp!)"
                  className="neo-input w-full px-3 py-2 text-sm font-semibold"
                />
              </div>
            )}

            {template === "event_rsvp" && (
              <div className="space-y-3 bg-[#E9FCFF] border-[2.5px] border-[#111] rounded-xl p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-mono text-[10px] font-bold uppercase text-[#555]">
                      Date &amp; Time (optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={eventRsvp.eventAt || ""}
                      onChange={(e) =>
                        setEventRsvp((prev) => ({ ...prev, eventAt: e.target.value }))
                      }
                      className="neo-input w-full mt-1 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono text-[10px] font-bold uppercase text-[#555]">
                      Venue / Place (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={eventRsvp.venue || ""}
                      onChange={(e) =>
                        setEventRsvp((prev) => ({ ...prev, venue: e.target.value }))
                      }
                      placeholder="e.g. Terrace Cafe, Koramangala"
                      className="neo-input w-full mt-1 px-3 py-2 font-bold text-sm"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={240}
                  value={eventRsvp.note || ""}
                  onChange={(e) => setEventRsvp((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="Optional details (e.g. Bring jackets!)"
                  className="neo-input w-full px-3 py-2 text-sm font-semibold"
                />
              </div>
            )}

            {/* Self-destruct timer presets */}
            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#555]">
                Self-destruct timer
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {DURATION_PRESETS.map((preset) => {
                  const selected = expiresInMinutes === preset.minutes;
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      onClick={() => setExpiresInMinutes(preset.minutes)}
                      className={`neo-pill px-3 py-1.5 font-mono text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                        selected ? "bg-[#111] text-[#FFE600]" : "bg-white text-[#111]"
                      }`}
                    >
                      {preset.badge && (
                        <span className="bg-[#FF4D8D] text-white rounded px-1 text-[9px]">
                          {preset.badge}
                        </span>
                      )}
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Destruction style picker */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#555]">
                  Pick destruction animation
                </label>
                <button
                  type="button"
                  onClick={() => setPreviewStyle(destroyStyle)}
                  className="neo-pill bg-white px-2.5 py-0.5 font-mono text-[11px] inline-flex items-center gap-1 hover:bg-[#FFE600] cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" /> Preview
                </button>
              </div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {DESTROY_STYLES.map((s) => {
                  const active = destroyStyle === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setDestroyStyle(s.id)}
                      className={`neo-card-sm p-3 text-left cursor-pointer transition-transform ${
                        active
                          ? `${s.color} ring-4 ring-[#111] -translate-y-0.5`
                          : "bg-white hover:bg-[#FFF8E7]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{s.emoji}</span>
                        <span className="font-black text-sm">{s.label}</span>
                      </div>
                      <p className="mt-1 text-[11px] font-semibold text-[#111]/80 leading-snug">
                        {s.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Launch */}
            <button
              type="button"
              disabled={createBusy}
              onClick={() => void handleLaunch()}
              className="neo-btn bg-[#A3FF12] w-full py-4 px-6 text-lg inline-flex items-center justify-center gap-2.5"
            >
              <Bomb className="w-5 h-5 stroke-[2.8]" />
              {createBusy ? "Launching & arming link..." : "Launch AntiApp & Get Link"}
            </button>
          </section>
        )}

        {/* Privacy note */}
        <footer className="mt-8 neo-card-sm bg-white/85 px-4 py-3 text-[11px] font-medium text-[#444] flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#111]" />
          <p className="leading-relaxed">
            <strong>Privacy honesty:</strong> First names only — no phone numbers or
            passwords. Anyone with the link can open the mini-app. Your typed prompt is
            sent to Google Gemini to turn it into JSON. On annihilation, entries, title,
            settings &amp; UPI ID are deleted, though screenshots or provider backups may
            outlive the app.
          </p>
        </footer>
      </main>
    </div>
  );
}
