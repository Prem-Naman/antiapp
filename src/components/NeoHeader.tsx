"use client";

import Link from "next/link";
import { Bomb, Volume2, VolumeX } from "lucide-react";

export function NeoHeader({
  muted,
  onToggleMute,
  rightSlot,
}: {
  muted?: boolean;
  onToggleMute?: () => void;
  rightSlot?: React.ReactNode;
}) {
  return (
    <header className="w-full max-w-4xl mx-auto px-4 pt-5 pb-3 flex items-center justify-between gap-3">
      <Link href="/" className="group inline-flex items-center gap-2.5">
        <span className="w-10 h-10 bg-[#FFE600] border-[3px] border-[#111] shadow-[3px_3px_0_#111] rounded-xl flex items-center justify-center group-hover:-rotate-6 transition-transform">
          <Bomb className="w-5 h-5 stroke-[2.6]" />
        </span>
        <span className="font-black text-2xl tracking-tight leading-none">
          Anti<span className="bg-[#FF4D8D] text-white px-1.5 py-0.5 ml-0.5 border-2 border-[#111] rounded-md shadow-[2px_2px_0_#111]">App</span>
        </span>
      </Link>

      <div className="flex items-center gap-2">
        {rightSlot}
        {typeof onToggleMute === "function" && (
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            title={muted ? "Sound effects muted" : "Sound effects on"}
            className="neo-btn bg-white px-2.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden sm:inline font-mono">{muted ? "SFX OFF" : "SFX ON"}</span>
          </button>
        )}
      </div>
    </header>
  );
}
