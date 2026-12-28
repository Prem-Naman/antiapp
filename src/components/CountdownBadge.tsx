"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { formatTimeLeft } from "@/lib/upi";

export function CountdownBadge({
  expiresAt,
  onExpire,
}: {
  expiresAt: string;
  onExpire?: () => void;
}) {
  const [label, setLabel] = useState(() => formatTimeLeft(expiresAt));
  const [urgent, setUrgent] = useState(false);

  useEffect(() => {
    const update = () => {
      const diff = new Date(expiresAt).getTime() - Date.now();
      setLabel(formatTimeLeft(expiresAt));
      setUrgent(diff > 0 && diff < 5 * 60_000);
      if (diff <= 0 && onExpire) {
        onExpire();
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, onExpire]);

  return (
    <span
      className={`neo-pill inline-flex items-center gap-1.5 px-3 py-1 font-mono text-xs uppercase tracking-wide ${
        urgent ? "bg-[#FF4D8D] text-white animate-pulse" : "bg-[#FFE600] text-[#111]"
      }`}
    >
      <Timer className="w-3.5 h-3.5 stroke-[2.5]" />
      <span>{label === "Expired" ? "WIPING..." : `${label} LEFT`}</span>
    </span>
  );
}
