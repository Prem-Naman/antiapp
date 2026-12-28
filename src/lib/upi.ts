/** Validates a UPI VPA handle like "aman@okaxis" or "9876543210@ybl". */
export function isValidUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]+@[a-zA-Z][a-zA-Z0-9.-]*$/.test(upiId.trim());
}

/** Builds a standards-compliant upi://pay deep link for INR payments. */
export function buildUpiLink(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
  currency?: string;
}): string {
  const qs = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim().slice(0, 40) || "AntiApp Split",
    am: params.amount.toFixed(2),
    cu: params.currency || "INR",
    tn: (params.note?.trim() || "AntiApp bill split").slice(0, 50),
  });
  return `upi://pay?${qs.toString()}`;
}

/** Formats amounts with India-first locale formatting for INR. */
export function formatMoney(amount: number, currency = "INR"): string {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : "INR";
  const locale = safeCurrency === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: safeCurrency,
      maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  } catch {
    return `${safeCurrency} ${amount.toFixed(Number.isInteger(amount) ? 0 : 2)}`;
  }
}

/**
 * Splits a total evenly into N rounded amounts whose sum matches total to the paisa.
 */
export function splitEqually(total: number, count: number): number[] {
  if (count <= 0) return [];
  const totalPaise = Math.round(total * 100);
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;
  return Array.from({ length: count }, (_, idx) => {
    const paise = base + (idx < remainder ? 1 : 0);
    return Number((paise / 100).toFixed(2));
  });
}

/** Returns remaining countdown label like "2h 14m", "04:19", or "Expired". */
export function formatTimeLeft(expiresAt: string, nowMs = Date.now()): string {
  const diff = new Date(expiresAt).getTime() - nowMs;
  if (diff <= 0) return "Expired";

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
