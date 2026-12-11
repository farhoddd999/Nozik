// Sends messages to the site owner's Telegram through a bot.
//
// Setup (once):
//   1. Create a bot with @BotFather and put its token in the Netlify environment
//      variable TELEGRAM_BOT_TOKEN (exactly this name, capital letters), then deploy.
//   2. From the owner's Telegram account, open the bot and press Start.
//   3. Open https://<site>/api/telegram and type the admin key: it checks every
//      step, connects the owner's chat and sends a test message.
// The owner's chat is found by username (TELEGRAM_USERNAME, default ffarxod) and
// remembered in Netlify Blobs. TELEGRAM_CHAT_ID can be set instead.
import { getStore } from "@netlify/blobs";

export const owner = () => (process.env.TELEGRAM_USERNAME || "ffarxod").trim().replace(/^@/, "").toLowerCase();
// Forgive the usual copy-paste slips: spaces, quotes, a leading "bot".
export const botToken = () => (process.env.TELEGRAM_BOT_TOKEN || "").trim().replace(/^["']|["']$/g, "").replace(/^bot(?=\d)/i, "");
const store = () => getStore({ name: "telegram", consistency: "strong" });

export async function tg(method, body) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken()}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    return await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  } catch (err) {
    return { ok: false, description: String(err?.message || err) };
  }
}

// Telegram keeps a bot's incoming messages for 24 hours. Looks there for the owner.
export async function lookupChat() {
  const data = await tg("getUpdates", { allowed_updates: ["message", "my_chat_member"] });
  const seen = [];
  if (!data.ok) return { id: null, seen, error: data.description || "getUpdates failed" };
  for (const update of [...(data.result || [])].reverse()) {
    const m = update.message || update.edited_message || update.my_chat_member;
    const from = m?.from;
    if (!from || from.is_bot) continue;
    const name = from.username ? `@${from.username}` : from.first_name || "?";
    if (!seen.includes(name)) seen.push(name);
    if (from.username?.toLowerCase() === owner() && m.chat?.id) return { id: String(m.chat.id), seen };
  }
  return { id: null, seen };
}

export const savedChat = async () => (await store().get("chat_id")) || null;
export const saveChat = (id) => store().set("chat_id", String(id));
export const forgetChat = () => store().delete("chat_id");

export async function chatId() {
  if (process.env.TELEGRAM_CHAT_ID) return process.env.TELEGRAM_CHAT_ID.trim();
  const saved = await savedChat();
  if (saved) return saved;
  const { id } = await lookupChat();
  if (id) await saveChat(id);
  return id;
}

export async function send(id, text) {
  const data = await tg("sendMessage", { chat_id: id, text: String(text).slice(0, 4000), disable_web_page_preview: true });
  return data.ok ? { ok: true } : { ok: false, reason: data.description || "send_failed" };
}

export async function notify(text) {
  if (!botToken()) return { ok: false, reason: "no_token" };
  try {
    const id = await chatId();
    if (!id) return { ok: false, reason: "no_chat" };
    return await send(id, text);
  } catch (err) {
    return { ok: false, reason: String(err?.message || err) };
  }
}
