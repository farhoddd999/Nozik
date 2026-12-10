// Shared with netlify/edge-functions/lock.js: the cookie a browser gets after
// entering the right code. Must compute the same value as the edge function.
//
// The cookie is "<issued-at ms>.<HMAC of that time>": it lives only for the
// browser session and is refused by the server after TOKEN_HOURS anyway. The
// page itself also asks for the code on every fresh open (see site/index.html).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "nz_auth";
export const TOKEN_HOURS = 12;
export const pin = () => process.env.SITE_PIN || "5255";
export const secret = () => process.env.AUTH_SECRET || `nozik-uchun:${pin()}`;

const sign = (ts) => createHmac("sha256", secret()).update(`unlocked-v2:${ts}`).digest("hex");
export const token = (ts = Date.now()) => `${ts}.${sign(ts)}`;

const h = (s) => createHash("sha256").update(String(s)).digest();
export const sameText = (a, b) => timingSafeEqual(h(a), h(b));

export function cookie(req, name) {
  for (const part of (req.headers.get("cookie") || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return null;
}

export function validToken(value, now = Date.now()) {
  const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(value || "");
  if (!m) return false;
  const ts = Number(m[1]);
  if (ts > now + 60_000 || now - ts > TOKEN_HOURS * 3600_000) return false;
  return sameText(m[2], sign(ts));
}

export const unlocked = (req) => validToken(cookie(req, COOKIE));
