"use client";

import Link from "next/link";
import { Bomb, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import { DESTROY_STYLES } from "@/lib/constants";
import type { DestroyStyle } from "@/lib/types";

export function AnnihilatedScreen({
  id,
  destroyStyle,
  annihilatedAt,
  onReplay,
}: {
  id: string;
  destroyStyle: DestroyStyle;
  annihilatedAt: string;
  onReplay?: () => void;
}) {
  const styleMeta = DESTROY_STYLES.find((s) => s.id === destroyStyle) || DESTROY_STYLES[0];
  const destroyedTime = new Date(annihilatedAt).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="max-w-lg mx-auto px-4 py-12 text-center">
      <div className="neo-card bg-white p-7 sm:p-9 relative overflow-hidden">
        <div className="absolute -top-3 -right-3 bg-[#111] text-[#FFE600] font-mono text-[11px] font-bold px-4 py-1.5 rotate-6 border-2 border-[#111]">
          HTTP 410 // GONE
        </div>

        <div
          className={`w-20 h-20 mx-auto ${styleMeta.color} border-[3px] border-[#111] shadow-[5px_5px_0_#111] rounded-2xl flex items-center justify-center rotate-[-4deg]`}
        >
          <Bomb className="w-10 h-10 stroke-[2.5]" />
        </div>

        <h1 className="mt-6 text-4xl sm:text-5xl font-black tracking-tight uppercase">
          Annihilated.
        </h1>

        <p className="mt-3 text-base font-medium text-[#333] leading-relaxed">
          This mini-app finished its job and destroyed itself. All entries, title,
          settings, and UPI details were wiped from the database.
        </p>

        <div className="mt-5 neo-card-sm bg-[#FFF8E7] p-3.5 font-mono text-xs text-left space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#555]">APP ID</span>
            <span className="font-bold truncate">{id}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#555]">EXIT STYLE</span>
            <span className="font-bold">
              {styleMeta.emoji} {styleMeta.label}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#555]">WIPED AT</span>
            <span className="font-bold">{destroyedTime}</span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#555]">
          <ShieldCheck className="w-4 h-4 text-[#111]" />
          <span>Only ID, status &amp; wipe timestamp remain.</span>
        </div>

        <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/"
            className="neo-btn bg-[#FFE600] text-[#111] px-5 py-3 inline-flex items-center justify-center gap-2 text-sm"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            Create a new AntiApp
          </Link>
          {onReplay && (
            <button
              type="button"
              onClick={onReplay}
              className="neo-btn bg-white text-[#111] px-4 py-3 inline-flex items-center justify-center gap-2 text-sm"
            >
              <RotateCcw className="w-4 h-4 stroke-[2.5]" />
              Replay wipe
            </button>
          )}
        </div>
      </div>

      <p className="mt-5 text-[11px] font-medium text-[#555] max-w-sm mx-auto">
        Honest note: screenshots, browser caches, or database provider backups taken
        before destruction may outlive the app.
      </p>
    </div>
  );
}
