"use client";

import { useEffect, useMemo } from "react";
import { playDestructionSound } from "@/lib/sound";
import type { DestroyStyle } from "@/lib/types";

const SHARD_COLORS = ["#FFE600", "#FF4D8D", "#00E5FF", "#A3FF12", "#C4A1FF", "#FFFFFF", "#FF7A00"];

export function AnnihilationOverlay({
  style,
  muted,
  onDone,
}: {
  style: DestroyStyle;
  muted: boolean;
  onDone: () => void;
}) {
  const shards = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => {
        const angle = (Math.PI * 2 * i) / 28 + (i % 3) * 0.08;
        const dist = 160 + ((i * 67) % 290);
        return {
          id: i,
          dx: `${Math.round(Math.cos(angle) * dist)}px`,
          dy: `${Math.round(Math.sin(angle) * dist)}px`,
          rot: `${(i % 2 === 0 ? 1 : -1) * (180 + ((i * 43) % 360))}deg`,
          size: 16 + ((i * 11) % 26),
          color: SHARD_COLORS[i % SHARD_COLORS.length],
          round: i % 4 === 0,
        };
      }),
    []
  );

  useEffect(() => {
    playDestructionSound(style, muted);
    const timeoutMs = style === "black_hole" ? 1750 : style === "glitch" ? 1450 : 1450;
    const timer = window.setTimeout(onDone, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [style, muted, onDone]);

  if (style === "black_hole") {
    return (
      <div className="fixed inset-0 z-50 overflow-hidden bg-[#111]/85 flex items-center justify-center pointer-events-auto">
        <div
          className="absolute left-1/2 top-1/2 w-56 h-56 rounded-full border-[10px] border-dashed border-[#C4A1FF] animate-vortex"
          aria-hidden
        />
        <div
          className="absolute left-1/2 top-1/2 w-40 h-40 rounded-full border-[8px] border-[#00E5FF] animate-vortex"
          style={{ animationDelay: "0.08s" }}
          aria-hidden
        />
        <div
          className="absolute left-1/2 top-1/2 w-28 h-28 rounded-full bg-[#111] border-[6px] border-[#FF4D8D] shadow-[0_0_60px_#C4A1FF] animate-black-hole-pull"
          aria-hidden
        />
        <div className="relative z-10 text-center px-6">
          <div className="inline-block bg-[#C4A1FF] border-[4px] border-[#111] shadow-[6px_6px_0_#111] px-6 py-3 rounded-2xl -rotate-3 font-black text-3xl sm:text-5xl tracking-tight text-[#111]">
            CONSUMED!
          </div>
          <p className="mt-3 font-mono text-xs sm:text-sm font-bold text-[#FFE600] uppercase tracking-widest">
            Collapsing data into the void...
          </p>
        </div>
      </div>
    );
  }

  if (style === "glitch") {
    const bars = Array.from({ length: 12 }, (_, i) => i);
    return (
      <div className="fixed inset-0 z-50 overflow-hidden bg-[#111] pointer-events-auto flex items-center justify-center">
        {bars.map((i) => (
          <div
            key={i}
            className="absolute left-0 right-0 animate-glitch-tear"
            style={{
              top: `${i * 8.5}%`,
              height: "9%",
              backgroundColor:
                i % 3 === 0 ? "#00E5FF" : i % 3 === 1 ? "#FF4D8D" : "#FFE600",
              animationDelay: `${(i % 4) * 0.06}s`,
              borderTop: "2px solid #111",
              borderBottom: "2px solid #111",
            }}
          />
        ))}
        <div className="relative z-10 bg-white border-[4px] border-[#111] shadow-[8px_8px_0_#FF4D8D] px-6 py-4 rounded-xl text-center">
          <p className="font-mono text-xs font-bold text-[#FF4D8D] tracking-widest uppercase">
            ERR_410 // SIGNAL LOST
          </p>
          <p className="font-black text-3xl sm:text-5xl tracking-tight text-[#111] mt-1">
            GLITCH WIPED
          </p>
        </div>
      </div>
    );
  }

  // Default: comic neo-brutalist explosion
  return (
    <div className="fixed inset-0 z-50 overflow-hidden pointer-events-auto animate-neo-shake">
      <div className="absolute inset-0 bg-[#FFE600] animate-flash-fade" />
      <div className="absolute left-1/2 top-1/2 w-36 h-36 rounded-full border-[#111] animate-shockwave" />
      <div
        className="absolute left-1/2 top-1/2 w-28 h-28 rounded-full border-[#FF4D8D] animate-shockwave"
        style={{ animationDelay: "0.12s" }}
      />
      {shards.map((s) => (
        <div
          key={s.id}
          className={`absolute left-1/2 top-1/2 border-[3px] border-[#111] animate-shard ${
            s.round ? "rounded-full" : "rounded-sm"
          }`}
          style={
            {
              width: s.size,
              height: s.size,
              backgroundColor: s.color,
              "--dx": s.dx,
              "--dy": s.dy,
              "--rot": s.rot,
            } as React.CSSProperties
          }
        />
      ))}
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="animate-boom-pop bg-[#FF4D8D] border-[5px] border-[#111] shadow-[10px_10px_0_#111] px-8 py-4 rounded-2xl">
          <span className="font-black text-5xl sm:text-7xl tracking-tight text-[#FFE600] drop-shadow-[3px_3px_0_#111]">
            BOOM!
          </span>
        </div>
      </div>
    </div>
  );
}
