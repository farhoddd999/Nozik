// Private setup and check page for the Telegram connection: open
//   https://<site>/api/telegram
// and type the admin key (TANQID_ADMIN_KEY) in the box. The key is sent in the
// form, never in the link, so it stays out of browser history and logs.
// The page checks each step, says in plain words what is wrong, connects the
// owner's chat, sends a test message and then delivers any saved feedback.
import { isAdmin, adminKey } from "../lib/admin.mjs";
import { tg, botToken, owner, lookupChat, savedChat, saveChat, forgetChat, send } from "../lib/telegram.mjs";
import { deliverPending } from "../lib/feedback.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function page(rows, key) {
  const icon = { ok: "✅", bad: "❌", info: "ℹ️" };
  const allGood = rows.length > 0 && rows.every((r) => r[0] !== "bad");
  const body = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Telegram check</title>
<style>:root{color-scheme:light dark}body{margin:0;padding:24px 16px;font:16px/1.55 system-ui,sans-serif;background:#fff7f4;color:#4b1d33}
@media(prefers-color-scheme:dark){body{background:#1c0a14;color:#ffeef3}li{background:#2a0f1e!important}a,button.g{color:#ff9cbc!important}button.g{border-color:#ff9cbc!important}input[type=password]{background:#2a0f1e;color:#ffeef3;border-color:#7a3a52!important}}
main{max-width:640px;margin:0 auto}h1{font-size:22px;margin:0 0 16px}ul{list-style:none;padding:0;margin:0}
li{display:flex;gap:10px;padding:12px 14px;margin:0 0 10px;border-radius:12px;background:#fff}li span{flex:none}
p.end{font-weight:600}a{color:#c43d6a}form{margin:18px 0 0;display:flex;flex-wrap:wrap;gap:10px;align-items:center}input[type=password]{flex:1;min-width:200px;font:16px system-ui,sans-serif;padding:12px 14px;border-radius:12px;border:1px solid #d9a3b6}button{font:600 16px system-ui,sans-serif;padding:12px 18px;border-radius:99px;border:0;background:#c43d6a;color:#fff;cursor:pointer}button.g{background:transparent;color:#c43d6a;border:1px solid #c43d6a}label{width:100%;font-size:14px}</style></head><body><main>
<h1>Telegram connection</h1>${rows.length ? `<ul>${rows.map(([k, t]) => `<li><span>${icon[k]}</span><div>${t}</div></li>`).join("")}</ul>
<p class="end">${allGood ? "All set: messages from the site will come to your Telegram." : "Fix the step marked ❌, then check again."}</p>` : ""}
${key
  ? `<form method="post"><input type="hidden" name="key" value="${esc(key)}"><button type="submit">Check again</button><button class="g" type="submit" name="reset" value="1">Find my chat again</button></form>`
  : `<form method="post"><label for="k">Admin key (the value of TANQID_ADMIN_KEY)</label><input id="k" type="password" name="key" autocomplete="current-password" required autofocus><button type="submit">Check</button></form>`}
</main></body></html>`;
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
}

export default async (req) => {
  const url = new URL(req.url);
  let key = "", reset = false;
  if (req.method === "POST") {
    const form = await req.formData().catch(() => null);
    key = String((form && form.get("key")) || "").trim();
    reset = !!(form && form.get("reset"));
  }
  if (!key) {
    return page(url.searchParams.has("key")
      ? [["info", "For safety the key is no longer read from the link. Type it in the box below."]]
      : []);
  }
  if (!isAdmin(key)) {
    if (adminKey().length < 12) {
      return page([["bad", "The site has no admin key yet: <b>TANQID_ADMIN_KEY</b> is missing in Netlify or shorter than 12 characters. Set it (12+ letters, numbers or hyphens), then deploy."]]);
    }
    return page([["bad", `The key you typed (${key.length} characters) does not match <b>TANQID_ADMIN_KEY</b>. Check capital and small letters, and that nothing is missing or added.`]]);
  }
  const rows = [];
  const ok = (t) => rows.push(["ok", t]);
  const bad = (t) => rows.push(["bad", t]);
  const info = (t) => rows.push(["info", t]);

  // 1. The token
  if (!botToken()) {
    const near = Object.keys(process.env).filter((k) => /telegram|bot_?token/i.test(k) && k !== "TELEGRAM_BOT_TOKEN");
    bad(near.length
      ? `There is a variable named <b>${near.map(esc).join(", ")}</b>, but the site needs the name <b>TELEGRAM_BOT_TOKEN</b> exactly (capital letters, underscores). Delete it, add it again with this name, then deploy.`
      : "<b>TELEGRAM_BOT_TOKEN</b> is not set. Add it in Netlify → Environment variables, then deploy.");
    return page(rows, key);
  }
  if (!/^\d{6,}:[\w-]{30,}$/.test(botToken())) {
    info("The token does not look like a bot token. It should look like <code>1234567890:AAH…</code>, with nothing before or after it.");
  }
  const me = await tg("getMe");
  if (!me.ok) {
    bad(`Telegram does not accept the token (${esc(me.description || "unknown error")}). In Telegram open @BotFather → /mybots → your bot → API Token, copy it again, put it in TELEGRAM_BOT_TOKEN and deploy.`);
    return page(rows, key);
  }
  const bot = me.result.username;
  ok(`The token works. Your bot is <a href="https://t.me/${esc(bot)}">@${esc(bot)}</a>.`);

  // 2. A webhook would hide the bot's messages from us
  const hook = await tg("getWebhookInfo");
  if (hook.ok && hook.result?.url) {
    const del = await tg("deleteWebhook");
    if (del.ok) info("The bot was sending its messages to another address (a webhook). That is switched off now so the site can read them.");
    else bad(`The bot sends its messages elsewhere (webhook) and it could not be switched off: ${esc(del.description || "")}`);
  }

  // 3. Find the owner's chat
  let id = null;
  let from = "";
  if (process.env.TELEGRAM_CHAT_ID) {
    id = process.env.TELEGRAM_CHAT_ID.trim();
    from = "env";
    info(`Using TELEGRAM_CHAT_ID from Netlify (${esc(id)}).`);
  } else {
    if (reset) { await forgetChat(); info("Forgot the remembered chat; looking it up again."); }
    id = await savedChat();
    if (id) from = "saved";
    else {
      const found = await lookupChat();
      if (found.id) {
        id = found.id;
        from = "new";
        await saveChat(id);
        ok(`Found your chat with @${esc(owner())} and remembered it.`);
      } else if (found.error) {
        bad(`Could not read the bot's messages: ${esc(found.error)}`);
      } else if (found.seen.length) {
        bad(`In the last 24 hours the bot got messages from ${found.seen.map(esc).join(", ")}, but not from <b>@${esc(owner())}</b>. Send the message from the @${esc(owner())} account. If your username is different, add <b>TELEGRAM_USERNAME</b> with your username in Netlify and deploy.`);
      } else {
        bad(`The bot has no messages from you in the last 24 hours. Open <a href="https://t.me/${esc(bot)}">@${esc(bot)}</a> in Telegram from your @${esc(owner())} account, press <b>Start</b> (or send “salom”), then come back and press “Check again” below.`);
      }
    }
  }
  if (!id) return page(rows, key);

  // 4. Test message (if a remembered chat fails, look it up once more)
  const test = "✅ Nozik uchun sayti Telegramga ulandi. Saytdan keladigan xabarlar shu yerga tushadi.";
  let sent = await send(id, test);
  if (!sent.ok && from === "saved") {
    await forgetChat();
    const found = await lookupChat();
    if (found.id) { id = found.id; await saveChat(id); sent = await send(id, test); }
  }
  if (!sent.ok) {
    bad(`Telegram could not deliver the test message (${esc(sent.reason)}). Open <a href="https://t.me/${esc(bot)}">@${esc(bot)}</a>, press Start (unblock it if you blocked it), then press “Check again” below.`);
    return page(rows, key);
  }
  ok("Test message sent. Look in your Telegram chat with the bot.");

  // 5. Feedback that was saved while Telegram was not working
  const backlog = await deliverPending();
  if (backlog.done.size) ok(`Delivered ${backlog.done.size} earlier message${backlog.done.size > 1 ? "s" : ""} from the site that had been waiting.`);
  if (backlog.left) bad(`${backlog.left} saved message${backlog.left > 1 ? "s" : ""} could not be sent yet (${esc(backlog.error || "")}).`);
  return page(rows, key);
};

export const config = { path: "/api/telegram" };
