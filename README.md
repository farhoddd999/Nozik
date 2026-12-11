# Nozik uchun

A small, private website made by Farkhod for Nozik. It is hidden from search
engines, and the whole site is locked behind a 4-digit code (see **The lock** below).

## How it is built

| Path | What it is |
|---|---|
| `site/` | Everything visitors get. This folder is what Netlify publishes. |
| `site/index.html` | The whole site in one file: pages, styles and scripts. Pages in order: Bosh, Sevimlilaring, Xotiralar, Tanqid, Kechirim (the letter), Vaʼdalarim, Oʻyinlar (four puzzle games, optional), and Aloqa. |
| `site/games.js` | The four games on the Oʻyinlar page (Gulzor, Yoʻlak, Toʻrtlik, Yashirin rasm). Loaded only when that page opens. Progress is kept in the browser. |
| `site/song.m4a` | Background song (Ravyn Lenae — Love Me Not), loaded only when music starts. |
| `site/og.jpg`, icons, `manifest.webmanifest` | Link preview picture, browser/home-screen icons. |
| `site/lock.html` | The lock screen with the number keypad, shown until the right code is entered. |
| `site/404.html` | "Page not found" page. |
| `netlify/edge-functions/lock.js` | Runs before every request and keeps the site locked until the code is entered. |
| `netlify/functions/` | Small backend: unlocking (`unlock.mjs`), shared Tanqid posts (`tanqid.mjs`), feedback to Telegram (`feedback.mjs`), the visit counter (`visit.mjs`) and the Telegram check page (`telegram-check.mjs`). Data is stored in Netlify Blobs. |
| `netlify/lib/` | Shared code for the backend (lock cookie, Telegram, saved feedback, request helpers). |
| `netlify.toml` | Netlify settings: publish `site/`, fill the site address into the link preview, headers, functions. |
| `site/photos/` | Photos on the memories timeline (metadata removed, two sizes each). |
| `site/photos/icons/` | Small round photos in the private panel (eye = visit, open lock = right code, X sign = wrong code), from Wikimedia Commons; the panel shows their authors and licenses. |

The 3D flower uses three.js, loaded in the background from cdnjs, so the page works
even before (or without) it. Photos of the favourites come from Wikimedia Commons.

## Deploying on Netlify

The repository is connected to Netlify. Every push to `main` deploys the site.
Pushes to other branches and pull-request previews are skipped to save credits.

Build settings come from `netlify.toml`; nothing needs to be set by hand except:

| Environment variable | Needed? | What it does |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | Yes, for Telegram | Token of the Telegram bot made with @BotFather. The name must be exactly this, in capital letters. See **Telegram** below. |
| `TANQID_ADMIN_KEY` | Optional | Any secret of 12+ characters. Open the site once as `https://<site>/?admin=<key>` and that browser can delete any Tanqid post. |
| `TELEGRAM_CHAT_ID` | Optional | Skips the automatic chat lookup. |
| `TELEGRAM_USERNAME` | Optional | Defaults to `ffarxod`. |
| `SITE_PIN` | Optional | The code for the lock screen. Defaults to `5255`. Changing it locks every phone out again until the new code is entered. |
| `AUTH_SECRET` | Optional | Any long random text. Makes the unlock cookie impossible to work out even for someone who knows the code and this code base. Changing it also locks everyone out again. |

After changing environment variables, run **Deploys → Trigger deploy → Deploy site** once.

## Changing the texts

All texts are in `site/index.html`:

| What | Search for |
|---|---|
| Favourites (names, facts, links, personal notes `p:`) | `const FV=[` |
| Farkhod's lines on the bear's postcards | `const Q=[` (the bear only shows them when she taps it; on 24 July it greets her by itself) |
| Wishes in "Orzu mashinasi" | `const WS=[` |
| Toʻrtlik word groups (4 puzzles × 4 groups × 4 words) | `const GROUPS` in `site/games.js` |
| Yashirin rasm pictures, names and captions | `const PICS` in `site/games.js` (`#` = filled; a new picture must be solvable by line logic alone) |
| Starting Tanqid entries | `const SEED=[` |
| Memories timeline (and its photo) | `id="p-xotira"` |
| The letter | `id="p-kechirim"` |
| Promises and contact | `id="p-vada"`, `id="p-contact"` |
| "Together since" counter (home page) | `class="since"` for the label; the start date is `Date.UTC(2022,8,19)` (months count from 0, Tashkent time) |
| Birthday (24 July) greeting and note | `const BDAY=` and `Yaxshiyamki borsan!` |
| Bear chatbot replies | `function local(s)` |
| Reply to the letter: thank-you texts | `const MSG=` (the answer buttons are in `id="reply"`; the same answers are listed in `CHOICES` in `netlify/functions/feedback.mjs`) |
| Photos for favourites | `const PH=` (Wikimedia Commons file names) |

## Telegram

Replies to the letter, new Tanqid posts and "someone entered the code"
messages are sent to Farkhod's Telegram through a bot.

1. In Telegram, open @BotFather → `/mybots` → your bot → **API Token** (or `/newbot`
   for a new bot) and copy the token, e.g. `1234567890:AAH…`.
2. In Netlify → Environment variables, add `TELEGRAM_BOT_TOKEN` with the token as
   the value (nothing before or after it), then deploy.
3. From your own Telegram account (@ffarxod), open the bot and press **Start**.
4. Open `https://<site>/api/telegram` and type the admin key (`TANQID_ADMIN_KEY`) in
   the box. The key goes in the form, not the link, so it stays out of your browser
   history. The page checks every step and says in plain words what to fix. When
   everything is right it remembers your chat, sends a test message and delivers any
   feedback that was waiting.

Telegram keeps a bot's messages for only 24 hours, so open the check page within a
day of pressing Start. If you change bots or accounts, press **Find my chat again** on
that page. Feedback is always saved first, so nothing is lost while Telegram is not set
up; delivered messages are kept apart from waiting ones, so sending stays quick.

## The lock

Every page, photo, the song and the backend are locked. Opening any link shows
`site/lock.html` instead: the sentence above the code line is
"Bilaman, hali ham kirib turasan" and, after the first wrong try,
"Yarashganimizda kodini bila olasan" (both are in `site/lock.html`).

- The code is checked on the server (`netlify/functions/unlock.mjs`), never in the
  page, so it cannot be read from the page source.
- The code is asked on every fresh open: from the home-screen icon, from a link or
  in a new tab, and again after 10 minutes away from the site. Moving between pages
  or reloading in the same open tab does not ask again.
- The right code gives that browser a session cookie: it disappears when the browser
  or home-screen app closes, and the server refuses it after 12 hours anyway.
  The link someone opened (for example `#dunyo/3`) is kept after unlocking.
- Guessing is slowed down: every wrong code waits half a second, the keypad rests
  for 30 seconds after 5 wrong tries, and after 10 wrong codes in 15 minutes the
  server refuses that connection until the 15 minutes are over. For this it keeps
  only a keyed hash of the connection, never the address, and removes it when the
  right code is entered.
- Public on purpose: the link preview picture (`og.jpg`), icons, `manifest.webmanifest`
  and `robots.txt`, so the link still shows its picture in Telegram.
- A 4-digit code is a gentle lock, not a vault: someone patient enough can still
  guess it over days. For a stronger lock, set `SITE_PIN` to a longer number (the
  keypad accepts only 4 digits, so also change `N=4` in `site/lock.html`).

## Games

The Oʻyinlar page has four puzzles (`site/games.js`):

| Game | Idea | Levels |
|---|---|---|
| Gulzor | One flower in every row, column and coloured bed; flowers never touch | 8 (5×5 to 9×9) + a new one every day |
| Yoʻlak | One line through every cell, passing the numbers in order; walls block | 8 (5×5 to 8×8) + a new one every day |
| Toʻrtlik | 16 words, find the 4 hidden groups; 4 mistakes allowed | 4 |
| Yashirin rasm | Fill cells from the number clues; a picture appears | 6 (heart, piyola, cat, tulip, moon, swan) |

Every Gulzor and Yoʻlak puzzle, including each day's, has exactly one solution: the
generator checks it with a solver. The daily puzzle is the same for everyone on a given
day (Tashkent date). Undo, hints, checks, a timer, best times, a daily streak and
"continue where you left off" are kept in the browser. Each game has its own link,
for example `#oyinlar/gulzor`.

## Visit counter and where visitors come from

The site counts visits (`netlify/functions/visit.mjs`): one per browser visit. With
each visit, each lock-code try and each message, it records the time, the rough city
and country (Netlify estimates them from the connection, so they can be wrong) and the
device type, phone model when the browser shares it, and the app it was opened in
(`netlify/lib/visitor.mjs`). The IP address is never kept or sent. The city and device
details are kept for 90 days; after that only the count remains (`netlify/lib/retention.mjs`,
run once a day by a visit). The site footer tells visitors this. Records from before this was added have no city or
device; that information was never collected, so it cannot be recovered.

Your own browser is never counted once you have opened the admin link. With `TANQID_ADMIN_KEY` set, open `/?admin=<key>#tanqid` to see
today, the last 7 days, the total and a 14-day chart at the top of the Tanqid page,
plus how many times the lock code was entered right and wrong, and the 20 latest
events (visits, right and wrong codes) with time, city and device. Every wrong and
right code also sends you a Telegram message with the time, city and device, and all
other Telegram messages (feedback, the reply to the letter, Tanqid posts) carry the
same lines. Your own tries are never counted.

## Netlify notes

- The live site is **noziyc.netlify.app**. An older copy, **nozik.netlify.app** (another Netlify
  account), is connected to the same repository; `netlify.toml` makes it skip every build
  (`ignore` checks the project name), so it stays on its last version and uses no build
  credits. Delete that project in its Netlify account if it is no longer needed.
- Photos are cached on phones for a week (`/photos/*` header), so they are not asked for
  again on every open.
- The right lock code always opens the site, even if storage has a hiccup: counting and
  guess limits are best effort.

## Moderating Tanqid

Anyone with the link can write on Tanqid. To remove a post: set `TANQID_ADMIN_KEY`
(see above) and use the delete button that then appears under every post, or delete
it in Netlify under **Blobs → tanqid**.
