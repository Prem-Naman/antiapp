"use client";

import { AlertTriangle, Bomb, X } from "lucide-react";
import { DESTROY_STYLES } from "@/lib/constants";
import type { DestroyStyle } from "@/lib/types";

export function ConfirmDestroyModal({
  title,
  destroyStyle,
  busy,
  onCancel,
  onConfirm,
}: {
  title: string;
  destroyStyle: DestroyStyle;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const styleMeta = DESTROY_STYLES.find((s) => s.id === destroyStyle) || DESTROY_STYLES[0];

  return (
    <div
      className="fixed inset-0 z-40 bg-[#111]/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="destroy-title"
    >
      <div className="neo-card bg-white max-w-md w-full p-6 relative">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="absolute top-3 right-3 w-8 h-8 rounded-lg border-2 border-[#111] bg-[#FFF8E7] flex items-center justify-center hover:bg-[#FFE600]"
          aria-label="Close modal"
        >
          <X className="w-4 h-4 stroke-[2.5]" />
        </button>

        <div className="inline-flex items-center gap-2 bg-[#FF4D8D] text-white neo-pill px-3 py-1 text-xs font-mono">
          <AlertTriangle className="w-3.5 h-3.5" />
          IRREVERSIBLE ACTION
        </div>

        <h2 id="destroy-title" className="mt-4 text-2xl font-black tracking-tight">
          Annihilate &ldquo;{title}&rdquo;?
        </h2>
        <p className="mt-2 text-sm text-[#333] font-medium leading-relaxed">
          This instantly deletes all entries, wipes the title, settings, and UPI ID,
          and triggers the{" "}
          <span className="font-bold">
            {styleMeta.emoji} {styleMeta.label}
          </span>{" "}
          animation on every open phone.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="neo-btn bg-white flex-1 py-3 px-4 text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="neo-btn bg-[#FF4D8D] text-white flex-1 py-3 px-4 text-sm inline-flex items-center justify-center gap-2"
          >
            <Bomb className="w-4 h-4 stroke-[2.5]" />
            {busy ? "Detonating..." : "Destroy now"}
          </button>
        </div>
      </div>
    </div>
  );
}
