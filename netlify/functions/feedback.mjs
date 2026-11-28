// Receives feedback from the site and forwards it to the owner's Telegram.
// Every message is saved first (see netlify/lib/feedback.mjs).
import { randomUUID } from "node:crypto";
import { json, clean, readJson } from "../lib/http.mjs";
import { unlocked } from "../lib/auth.mjs";
import { CHOICES, feedbackStore, deliverPending } from "../lib/feedback.mjs";
import { who } from "../lib/visitor.mjs";

export default async (req, context) => {
  if (!unlocked(req)) return json({ error: "locked" }, 401);
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(req);
  const message = clean(body?.message, 2000);
  const isReply = body?.kind === "javob";
  const choice = isReply && CHOICES.includes(body.choice) ? body.choice : null;
  if (isReply ? !choice : !message) return json({ error: "empty" }, 400);

  const entry = { name: clean(body.name, 40), message, ts: Date.now(), sent: false, who: who(req, context, body.model), ...(isReply ? { kind: "javob", choice } : {}) };
  const key = `f/${entry.ts}-${randomUUID()}`;
  await feedbackStore().setJSON(key, entry);
  const { done } = await deliverPending();
  return json({ ok: true, delivered: done.has(key) });
};

export const config = { path: "/api/feedback" };
