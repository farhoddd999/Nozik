// POST /api/unlock  {pin, quiet}  -> sets the unlock cookie when the code is right.
//
// Each wrong and each right code is recorded (time, rough city, device) for the
// owner's private panel and sent to the owner's Telegram (the site footer tells
// visitors this). The owner's own browser sends quiet:true and is never counted.
//
// Guessing is made slow: every wrong code is answered after a short pause, and
// after MAX_WRONG wrong codes in WINDOW the same connection has to wait until
// the window ends. Only a keyed hash of the connection address is kept for
// that (never the address itself), and it is removed once the right code is
// entered.
//
// Counting and limits are best effort: if storage is slow or unavailable, each
// storage step gives up after LIMIT ms, so the right code still opens the site.
import { getStore } from "@netlify/blobs";
import { createHmac, randomUUID } from "node:crypto";
import { json, clean, readJson, day } from "../lib/http.mjs";
import { COOKIE, pin, token, secret, sameText } from "../lib/auth.mjs";
import { notify } from "../lib/telegram.mjs";
import { when } from "../lib/feedback.mjs";
import { who as whoIs, lines } from "../lib/visitor.mjs";

const MAX_WRONG = 10;
const WINDOW = 15 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mark = (store, kind, now, w) => store.setJSON(`${kind}/${day(now)}/${now}-${randomUUID().slice(0, 8)}`, w);
const LIMIT = 2000; // the storage client retries for up to 25 s; never wait that long
const later = (context, p) => (context?.waitUntil ? context.waitUntil(p) : p);
// Resolves with the result, or with the fallback on an error or after LIMIT ms.
const safe = (fn, fallback, onSlow) =>
  new Promise((resolve) => {
    const t = setTimeout(() => { onSlow?.(); resolve(fallback); }, LIMIT);
    const done = (v) => { clearTimeout(t); resolve(v); };
    Promise.resolve().then(fn).then(done, () => done(fallback));
  });

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let store = await safe(() => getStore({ name: "unlock", consistency: "strong" }), null);
  // once storage is slow, skip it for the rest of this request
  const db = (fn, fallback) => (store ? safe(() => fn(store), fallback, () => { store = null; }) : Promise.resolve(fallback));
  const who = `a/${createHmac("sha256", secret()).update(String(context?.ip || "unknown")).digest("hex").slice(0, 32)}`;
  const now = Date.now();
  let tries = await db((s) => s.get(who, { type: "json" }), null);
  if (tries && now - tries.since > WINDOW) tries = null;
  if (tries && tries.n >= MAX_WRONG) {
    return json({ ok: false, wait: Math.ceil((tries.since + WINDOW - now) / 1000) }, 429);
  }

  const body = await readJson(req);
  const quiet = body?.quiet === true;
  const w = whoIs(req, context, body?.model);
  const given = clean(body?.pin, 12).replace(/\D/g, "");
  if (!given || !sameText(given, pin())) {
    const n = (tries?.n || 0) + 1;
    const since = tries?.since || now;
    await Promise.all([db((s) => s.setJSON(who, { n, since })), quiet ? null : db((s) => mark(s, "w", now, w)), sleep(500)]);
    if (!quiet) await later(context, notify(`❌ Kimdir notoʻgʻri kod terdi (oxirgi 15 daqiqada ${n}-urinish).\nVaqt: ${when(now)}${lines(w)}`));
    return n >= MAX_WRONG ? json({ ok: false, wait: Math.ceil((since + WINDOW - now) / 1000) }, 429) : json({ ok: false }, 401);
  }

  // Clear the guess counter and record the visit together (each capped at LIMIT);
  // the Telegram ping goes in the background.
  await Promise.all([tries ? db((s) => s.delete(who)) : null, quiet ? null : db((s) => mark(s, "r", now, w))]);
  if (!quiet) {
    const before = tries?.n ? `\nUndan oldin ${tries.n} marta notoʻgʻri kod terildi.` : "";
    await later(context, notify(`🔓 Kimdir kodni toʻgʻri terib, saytga kirdi.\nVaqt: ${when(now)}${lines(w)}${before}`));
  }
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      // No Max-Age: a session cookie, gone when the browser or home-screen app closes.
      "set-cookie": `${COOKIE}=${token()}; Path=/; HttpOnly; SameSite=Lax${secure}`,
    },
  });
};

export const config = { path: "/api/unlock" };
