// Details are kept for KEEP_DAYS days only. After that a visit or a lock-code try
// keeps just its date (so the counts stay right) and a reply keeps its text but
// loses the rough city and device. Guess counters older than a day are removed.
// Runs at most once a day, started by a visit (see netlify/functions/visit.mjs).
import { getStore } from "@netlify/blobs";
import { day } from "./http.mjs";

export const KEEP_DAYS = 90;
const MARK = "meta/pruned"; // {d: last run day, cut: cutoff day already handled}

export async function prune(now = Date.now()) {
  const visits = getStore({ name: "visits", consistency: "strong" });
  const today = day(now);
  const last = (await visits.get(MARK, { type: "json" })) || { d: "", cut: "" };
  if (last.d === today) return { skipped: true };
  const cut = day(now - KEEP_DAYS * 864e5);
  await visits.setJSON(MARK, { d: today, cut: last.cut }); // claim today's run first
  const due = (d) => d && d < cut && d >= last.cut; // only days not handled before
  let changed = 0;

  // visits and lock-code tries: keys "<x>/<day>/<ts>-<id>"; the value becomes "1"
  const unlock = getStore({ name: "unlock", consistency: "strong" });
  for (const [store, prefix] of [[visits, "v/"], [unlock, "r/"], [unlock, "w/"]]) {
    const { blobs } = await store.list({ prefix });
    for (const { key } of blobs) if (due(key.split("/")[1])) { await store.set(key, "1"); changed++; }
  }
  // delivered replies: keys "s/<ts>-<id>"; drop the city/device part
  const feedback = getStore({ name: "feedback", consistency: "strong" });
  const { blobs: sent } = await feedback.list({ prefix: "s/" });
  for (const { key } of sent) {
    if (!due(day(Number(key.slice(2).split("-")[0]) || 0))) continue;
    const item = await feedback.get(key, { type: "json" });
    if (item && item.who) { const { who, ...rest } = item; await feedback.setJSON(key, rest); changed++; }
  }
  // guess counters ("a/<hash>") are only needed for 15 minutes
  const { blobs: tries } = await unlock.list({ prefix: "a/" });
  for (const { key } of tries) {
    const t = await unlock.get(key, { type: "json" });
    if (!t || now - t.since > 864e5) { await unlock.delete(key); changed++; }
  }
  await visits.setJSON(MARK, { d: today, cut });
  return { changed, cut };
}
