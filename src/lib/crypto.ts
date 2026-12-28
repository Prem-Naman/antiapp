import crypto from "node:crypto";

const HASH_SALT = process.env.APP_HASH_SALT || "antiapp-default-dev-salt";

/** Generates a 16-character URL-safe random app ID (>= 12 chars per blueprint). */
export function generateAppId(): string {
  return crypto.randomBytes(12).toString("base64url");
}

/** Generates a high-entropy secret key for creator admin actions or entry edits. */
export function generateSecretKey(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/** Generates a unique entry ID. */
export function generateEntryId(): string {
  return crypto.randomBytes(9).toString("base64url");
}

/** One-way HMAC-SHA256 hash so raw keys/IPs are never stored in Postgres. */
export function hashSecret(value: string): string {
  return crypto.createHmac("sha256", HASH_SALT).update(value).digest("hex");
}

/** Constant-time string equality check for secret hashes and cron tokens. */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Derives a privacy-preserving hashed client bucket from request headers. */
export function getClientIpHash(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const rawIp = forwarded ? forwarded.split(",")[0]?.trim() : realIp?.trim() || "unknown";
  return hashSecret(`ip:${rawIp}`).slice(0, 24);
}
