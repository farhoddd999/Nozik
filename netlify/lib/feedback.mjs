// Feedback messages are saved first and then sent to Telegram in order, so
// nothing is lost while Telegram is not set up: pending messages are sent the
// next time feedback arrives or when the owner opens /api/telegram.
import { getStore } from "@netlify/blobs";
import { notify } from "./telegram.mjs";
import { lines } from "./visitor.mjs";

// Answers Nozik can give at the end of the letter (kind: "javob").
export const CHOICES = ["Kechirdim", "Gaplashaylik", "Menga vaqt kerak", "Hali bilmayman"];

export const when = (ts) => new Date(ts).toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" });
const format = (f) =>
  f.kind === "javob"
    ? `💌 Kechirim xatiga javob\nJavob: ${f.choice}\nVaqt: ${when(f.ts)}${lines(f.who)}${f.message ? `\n\n${f.message}` : ""}`
    : `💌 Nozik uchun sayti: yangi fikr\nKimdan: ${f.name || "ismsiz"}\nVaqt: ${when(f.ts)}${lines(f.who)}\n\n${f.message}`;

export const feedbackStore = () => getStore({ name: "feedback", consistency: "strong" });

// Waiting messages live under "f/"; once delivered they move to "s/", so each new
// message only reads the ones still waiting.
async function moveToSent(store, key, item) {
  await store.setJSON("s/" + key.slice(2), item);
  await store.delete(key);
}

// Sends every message not yet delivered, oldest first; stops at the first failure.
export async function deliverPending() {
  const store = feedbackStore();
  const { blobs } = await store.list({ prefix: "f/" });
  const done = new Set();
  let left = 0;
  let error = null;
  for (const key of blobs.map((b) => b.key).sort()) {
    const item = await store.get(key, { type: "json" });
    if (!item) continue;
    if (item.sent) { await moveToSent(store, key, item); continue; } // delivered before this change
    if (error) { left++; continue; }
    const result = await notify(format(item));
    if (!result.ok) { error = result.reason; left++; continue; }
    await store.setJSON(key, { ...item, sent: true }); // marked first, so a hiccup never sends it twice
    await moveToSent(store, key, { ...item, sent: true });
    done.add(key);
  }
  return { done, left, error };
}
