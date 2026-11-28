// Rough, honest description of where a request comes from, for the owner's
// Telegram messages and private panel (the site's footer and lock screen say so):
//   - city and country, as Netlify estimates them from the connection
//   - device type, phone model when the browser shares it, and the app/browser
// The IP address itself is never kept or sent.
const clip = (s, n) => String(s || "").replace(/[\u0000-\u001F]/g, "").trim().slice(0, n);

export function place(context) {
  const g = context?.geo || {};
  const parts = [clip(g.city, 60), clip(g.country?.name || g.country?.code, 60)].filter(Boolean);
  return parts.length ? parts.join(", ") : "nomaʼlum";
}

function app(ua) {
  if (/Telegram/i.test(ua)) return "Telegram ichida";
  if (/Instagram/i.test(ua)) return "Instagram ichida";
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return "Facebook ichida";
  if (/; wv\)/.test(ua)) return "ilova ichida";
  if (/SamsungBrowser/.test(ua)) return "Samsung Internet";
  if (/YaBrowser/.test(ua)) return "Yandex Browser";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/Edg\//.test(ua)) return "Edge";
  if (/CriOS|Chrome\//.test(ua)) return "Chrome";
  if (/FxiOS|Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua)) return "Safari";
  return "";
}

function kind(ua) {
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "Android telefon" : "Android planshet";
  if (/Macintosh|Mac OS X/.test(ua)) return "Mac kompyuter";
  if (/Windows/.test(ua)) return "Windows kompyuter";
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Linux/.test(ua)) return "Linux kompyuter";
  return "nomaʼlum qurilma";
}

// Android browsers often hide the model in the user agent; the page then sends
// it (navigator.userAgentData). Android WebViews still put it in the user agent.
function model(ua, given) {
  const m = clip(given, 40) || (ua.match(/Android [\d.]+; (?:[a-z]{2}[-_][a-z]{2}; )?([^;)]+?)(?: Build\/[^;)]*)?[;)]/i) || [])[1] || "";
  return /^(K|Mobile|wv)$/i.test(m.trim()) ? "" : m.trim();
}

export function device(req, givenModel) {
  const ua = req.headers.get("user-agent") || "";
  const k = kind(ua);
  const m = model(ua, givenModel);
  return [m ? `${k} (${m})` : k, app(ua)].filter(Boolean).join(" · ");
}

// One object with everything, stored with feedback, visits and code attempts.
export const who = (req, context, givenModel) => ({ place: place(context), device: device(req, givenModel) });

// The lines added under every Telegram message.
export const lines = (w) => (w ? `\nQayerdan: ${w.place} (taxminan)\nQurilma: ${w.device}` : "");
