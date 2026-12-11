// Visit counter and the owner's private panel.
// POST: the page reports one visit per browser session. Stored: the time, the
//       rough city (as Netlify estimates it) and the device type. No IP address.
//       Details are kept 90 days (netlify/lib/retention.mjs); the count stays.
//       The site's footer tells visitors this.
// GET:  the owner (with the admin key) sees today, the last 7 days, the total,
//       the last 14 days, right/wrong lock codes and the 20 latest events.
import { getStore } from "@netlify/blobs";
import { randomUUID } from "node:crypto";
import { json, readJson, day } from "../lib/http.mjs";
import { unlocked } from "../lib/auth.mjs";
import { isAdmin } from "../lib/admin.mjs";
import { who } from "../lib/visitor.mjs";
import { prune } from "../lib/retention.mjs";

const RECENT = 20;
const tsOf = (key) => Number(key.split("/")[2]?.split("-")[0]) || 0;

export default async (req, context) => {
  if (!unlocked(req)) return json({ error: "locked" }, 401);
  const store = getStore({ name: "visits", consistency: "strong" });

  if (req.method === "POST") {
    const body = await readJson(req);
    const now = Date.now();
    await store.setJSON(`v/${day(now)}/${now}-${randomUUID().slice(0, 8)}`, who(req, context, body?.model));
    const clean = prune(now).catch(() => {});
    if (context?.waitUntil) context.waitUntil(clean); else await clean;
    return json({ ok: true });
  }

  if (req.method === "GET") {
    if (!isAdmin(req.headers.get("x-admin"))) return json({ error: "forbidden" }, 403);
    const codes = getStore({ name: "unlock", consistency: "strong" });
    const [visits, right, wrong] = await Promise.all([
      store.list({ prefix: "v/" }),
      codes.list({ prefix: "r/" }),
      codes.list({ prefix: "w/" }),
    ]).then((r) => r.map((x) => x.blobs.map((b) => b.key)));

    const now = Date.now();
    const today = day(now);
    const week = new Set(Array.from({ length: 7 }, (_, i) => day(now - i * 864e5)));
    const dayOf = (key) => key.split("/")[1];
    const sum = (keys) => ({
      today: keys.filter((k) => dayOf(k) === today).length,
      last7: keys.filter((k) => week.has(dayOf(k))).length,
      total: keys.length,
    });
    const perDay = {};
    for (const k of visits) perDay[dayOf(k)] = (perDay[dayOf(k)] || 0) + 1;
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = day(now - i * 864e5);
      days.push({ d, n: perDay[d] || 0 });
    }

    // The latest events of all three kinds, newest first, with place and device.
    const events = [
      ...visits.map((k) => ({ k, type: "visit", s: store })),
      ...right.map((k) => ({ k, type: "right", s: codes })),
      ...wrong.map((k) => ({ k, type: "wrong", s: codes })),
    ]
      .sort((a, b) => tsOf(b.k) - tsOf(a.k))
      .slice(0, RECENT);
    const recent = await Promise.all(
      events.map(async (e) => {
        let w = null;
        try { w = JSON.parse(await e.s.get(e.k)); } catch {}
        return { type: e.type, ts: tsOf(e.k), place: w?.place || null, device: w?.device || null };
      }),
    );

    return json({ ...sum(visits), days, right: sum(right), wrong: sum(wrong), recent });
  }

  return json({ error: "method_not_allowed" }, 405);
};

export const config = { path: "/api/visit" };
