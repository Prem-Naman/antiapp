"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, KeyRound, MessageCircle, QrCode, Share2, X } from "lucide-react";

export function SharePanel({
  title,
  shareUrl,
  adminUrl,
  isCreator,
  open,
  onClose,
}: {
  title: string;
  shareUrl: string;
  adminUrl?: string | null;
  isCreator: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedPublic, setCopiedPublic] = useState(false);
  const [copiedAdmin, setCopiedAdmin] = useState(false);

  useEffect(() => {
    if (!open || !shareUrl) return;
    let active = true;
    QRCode.toDataURL(shareUrl, {
      width: 280,
      margin: 2,
      color: { dark: "#111111", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, shareUrl]);

  if (!open) return null;

  const copyText = async (text: string, which: "public" | "admin") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "public") {
        setCopiedPublic(true);
        window.setTimeout(() => setCopiedPublic(false), 1800);
      } else {
        setCopiedAdmin(true);
        window.setTimeout(() => setCopiedAdmin(false), 1800);
      }
    } catch {
      // ignore clipboard denial
    }
  };

  const whatsappText = encodeURIComponent(
    `${title}\nOpen this temporary AntiApp link (no login, self-destructs when done):\n${shareUrl}`
  );
  const whatsappUrl = `https://wa.me/?text=${whatsappText}`;

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: `Open "${title}" on AntiApp`,
          url: shareUrl,
        });
      } catch {
        // cancelled
      }
    } else {
      void copyText(shareUrl, "public");
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[#111]/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share AntiApp"
    >
      <div className="neo-card bg-white max-w-md w-full p-5 sm:p-6 relative max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 w-8 h-8 rounded-lg border-2 border-[#111] bg-[#FFF8E7] flex items-center justify-center hover:bg-[#FFE600]"
          aria-label="Close share dialog"
        >
          <X className="w-4 h-4 stroke-[2.5]" />
        </button>

        <div className="inline-flex items-center gap-1.5 neo-pill bg-[#00E5FF] px-3 py-1 font-mono text-xs">
          <QrCode className="w-3.5 h-3.5" />
          SHARE LINK &amp; QR
        </div>

        <h2 className="mt-3 text-2xl font-black tracking-tight pr-8">{title}</h2>
        <p className="text-xs font-semibold text-[#555] mt-1">
          Anyone with this link can open the app. No login required.
        </p>

        {/* QR Code */}
        <div className="mt-4 flex flex-col items-center">
          <div className="bg-white border-[3px] border-[#111] shadow-[5px_5px_0_#111] rounded-2xl p-3">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR code to open this AntiApp"
                className="w-48 h-48 sm:w-52 sm:h-52 block"
              />
            ) : (
              <div className="w-48 h-48 flex items-center justify-center font-mono text-xs">
                Generating QR...
              </div>
            )}
          </div>
          <p className="mt-2 font-mono text-[11px] text-[#555]">
            Scan with phone camera to join live
          </p>
        </div>

        {/* Public share link */}
        <div className="mt-4 space-y-2">
          <label className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#555]">
            Public Friend Link
          </label>
          <div className="flex gap-2">
            <input
              readOnly
              value={shareUrl}
              className="neo-input flex-1 px-3 py-2 font-mono text-xs bg-[#FFF8E7] min-w-0"
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              onClick={() => void copyText(shareUrl, "public")}
              className="neo-btn bg-[#FFE600] px-3.5 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
            >
              {copiedPublic ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedPublic ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        {/* Action buttons */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="neo-btn bg-[#A3FF12] py-2.5 px-3 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4 stroke-[2.5]" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="neo-btn bg-[#00E5FF] py-2.5 px-3 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
          >
            <Share2 className="w-4 h-4 stroke-[2.5]" />
            Share
          </button>
        </div>

        {/* Secret Creator Link */}
        {isCreator && adminUrl && (
          <div className="mt-5 pt-4 border-t-[2.5px] border-dashed border-[#111]/30 space-y-2">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-[#111]">
              <KeyRound className="w-3.5 h-3.5 text-[#FF4D8D]" />
              Secret Creator Link (do not share!)
            </div>
            <p className="text-[11px] text-[#555] leading-snug">
              Stored in a <code>#hash</code> fragment so it never hits server logs. Use it
              to regain Destroy/Confirm power on another phone.
            </p>
            <div className="flex gap-2">
              <input
                readOnly
                value={adminUrl}
                className="neo-input flex-1 px-3 py-2 font-mono text-[11px] bg-[#F5EEFF] min-w-0"
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                onClick={() => void copyText(adminUrl, "admin")}
                className="neo-btn bg-[#C4A1FF] px-3 py-2 text-xs inline-flex items-center gap-1 shrink-0"
              >
                {copiedAdmin ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedAdmin ? "Saved" : "Copy"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
