/* Nozik uchun — Oʻyinlar.
   Loaded on demand from the Oʻyinlar page. Four puzzles:
     Gulzor        one flower in every row, column and flower bed; flowers never touch
     Yoʻlak        one line through every cell, passing the numbers in order
     Toʻrtlik      sixteen words, four hidden groups
     Yashirin rasm fill cells from the number clues; a picture appears
   Every Gulzor and Yoʻlak puzzle has exactly one solution (checked by the solvers
   below), and every picture can be solved by line logic alone (checked when the
   pictures were drawn). The logic part runs in Node too, for the tests. */
(function () {
  'use strict';

  // ================= logic =================
  function rng(seed) {
    let h = 1779033703 ^ String(seed).length;
    for (const c of String(seed)) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const nbrs = (n, i) => { const x = i % n, y = (i / n) | 0, o = []; if (x) o.push(i - 1); if (x < n - 1) o.push(i + 1); if (y) o.push(i - n); if (y < n - 1) o.push(i + n); return o; };

  // --- Gulzor: count solutions (stops at limit) ---
  function bedSolutions(n, reg, limit) {
    let count = 0; const col = new Array(n).fill(false), used = new Array(n).fill(false), pos = [];
    (function rec(r) {
      if (count >= limit) return;
      if (r === n) { count++; return; }
      for (let c = 0; c < n; c++) {
        const g = reg[r * n + c];
        if (col[c] || used[g] || (r && Math.abs(pos[r - 1] - c) <= 1)) continue;
        col[c] = used[g] = true; pos[r] = c;
        let ok = true;
        for (let q = 0; q < n && ok; q++) {
          if (used[q]) continue; let has = false;
          for (let i = (r + 1) * n; i < n * n && !has; i++) if (reg[i] === q && !col[i % n]) has = true;
          ok = has;
        }
        if (ok) rec(r + 1);
        col[c] = used[g] = false;
        if (count >= limit) return;
      }
    })(0);
    return count;
  }
  function makeBeds(n, seed) {
    const r = rng('beds:' + n + ':' + seed);
    for (let t = 0; t < 40000; t++) {
      const sol = [], usedC = new Array(n).fill(false); let ok = true;
      for (let i = 0; i < n && ok; i++) {
        const opts = []; for (let c = 0; c < n; c++) if (!usedC[c] && (!i || Math.abs(sol[i - 1] - c) > 1)) opts.push(c);
        if (!opts.length) ok = false; else { const c = opts[(r() * opts.length) | 0]; sol.push(c); usedC[c] = true; }
      }
      if (!ok) continue;
      const reg = new Array(n * n).fill(-1); sol.forEach((c, i) => (reg[i * n + c] = i));
      const w = Array.from({ length: n }, () => 0.3 + r() * 1.7); let left = n * n - n;
      while (left) {
        const cand = []; let tot = 0;
        for (let i = 0; i < n * n; i++) if (reg[i] >= 0) for (const j of nbrs(n, i)) if (reg[j] < 0) { cand.push([i, j]); tot += w[reg[i]]; }
        let x = r() * tot, p = cand[0];
        for (const c of cand) { x -= w[reg[c[0]]]; if (x <= 0) { p = c; break; } }
        reg[p[1]] = reg[p[0]]; left--;
      }
      if (bedSolutions(n, reg, 2) === 1) return { n, reg, sol };
    }
    return null;
  }

  // --- Yoʻlak: random Hamiltonian path, solution counter, generator ---
  function hamPath(n, r, steps) {
    let path = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) path.push(y * n + (y % 2 ? n - 1 - x : x));
    const idx = new Array(n * n); const reindex = () => path.forEach((c, k) => (idx[c] = k)); reindex();
    for (let s = 0; s < steps; s++) {
      if (r() < 0.5) { path.reverse(); reindex(); }
      const ns = nbrs(n, path[path.length - 1]); const k = idx[ns[(r() * ns.length) | 0]];
      if (k === path.length - 2) continue;
      path = path.concat(path.splice(k + 1).reverse()); reindex();
    }
    return path;
  }
  const wkey = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
  function countPaths(n, stops, walls, limit, avoid) {
    const N = n * n, vis = new Uint8Array(N), cur = []; let count = 0, found = null;
    const stopAt = new Int16Array(N); let K = 0, s0 = -1;
    for (const [c, k] of stops) { stopAt[c] = k; if (k > K) K = k; if (k === 1) s0 = c; }
    const adj = Array.from({ length: N }, (_, i) => nbrs(n, i).filter((j) => !walls.has(wkey(i, j))));
    function okRest(head) {
      const seen = new Uint8Array(N), st = [head]; seen[head] = 1; let cnt = 0;
      while (st.length) { const c = st.pop(); for (const d of adj[c]) if (!vis[d] && !seen[d]) { seen[d] = 1; cnt++; st.push(d); } }
      if (cnt !== N - cur.length) return false;
      for (let c = 0; c < N; c++) if (!vis[c]) {
        let deg = 0; for (const d of adj[c]) if (!vis[d] || d === head) deg++;
        if (deg === 0 || (deg < 2 && stopAt[c] !== K)) return false;
      }
      return true;
    }
    (function rec(c, next) {
      if (count >= limit) return;
      if (cur.length === N) { if (stopAt[c] === K) { count++; if (!found && cur.join() !== avoid) found = cur.slice(); } return; }
      for (const d of adj[c]) {
        if (vis[d]) continue; const k = stopAt[d];
        if (k && (k !== next || (k === K && cur.length !== N - 1))) continue;
        vis[d] = 1; cur.push(d);
        if (okRest(d)) rec(d, k ? k + 1 : next);
        vis[d] = 0; cur.pop();
        if (count >= limit) return;
      }
    })((vis[s0] = 1, cur.push(s0), s0), 2);
    return { count, found };
  }
  function makeLine(n, seed, nStops, maxWalls) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const r = rng('line:' + n + ':' + seed + ':' + attempt);
      const path = hamPath(n, r, n * n * 60), pos = new Map(path.map((c, k) => [c, k]));
      const idxs = new Set([0, path.length - 1]);
      while (idxs.size < nStops) idxs.add(1 + ((r() * (path.length - 2)) | 0));
      const stops = new Map(), walls = new Set();
      const setStops = () => { stops.clear(); [...idxs].sort((a, b) => a - b).forEach((p, j) => stops.set(path[p], j + 1)); };
      setStops();
      for (let it = 0; it < 300; it++) {
        const { count, found } = countPaths(n, stops, walls, 2, path.join());
        if (count === 1) return { n, path, stops: [...stops], walls: [...walls] };
        // rule out the other solution: a wall on an edge only it uses, or a stop it would pass out of order
        const opts = [];
        for (let k = 0; k + 1 < found.length; k++) if (Math.abs(pos.get(found[k]) - pos.get(found[k + 1])) !== 1) opts.push(wkey(found[k], found[k + 1]));
        if (opts.length && walls.size < maxWalls && r() < 0.5) { walls.add(opts[(r() * opts.length) | 0]); continue; }
        const segs = (seq, extra) => { const o = new Array(seq.length); let s = 0; for (const c of seq) o[c] = stops.has(c) || c === extra ? ++s : s; return o.join(); };
        const kill = [];
        for (let j = 1; j < path.length - 1; j++) if (!idxs.has(j) && segs(path, path[j]) !== segs(found, path[j])) kill.push(j);
        if (kill.length) {
          // spread the clues out: take the candidate farthest (along the route) from the existing stops
          const gap = (j) => Math.min(...[...idxs].map((s) => Math.abs(s - j)));
          const best = Math.max(...kill.map(gap)), far = kill.filter((j) => gap(j) === best);
          idxs.add(far[(r() * far.length) | 0]); setStops();
        }
        else if (opts.length) walls.add(opts[(r() * opts.length) | 0]);
      }
    }
    return null;
  }

  // --- Yashirin rasm ---
  const clues = (line) => { const o = []; let k = 0; for (const v of line) { if (v) k++; else if (k) { o.push(k); k = 0; } } if (k) o.push(k); return o.length ? o : [0]; };

  const today = (now = Date.now()) => new Date(now + 5 * 36e5).toISOString().slice(0, 10); // Tashkent date
  const daily = {
    gulzor: (d) => makeBeds(8, 'daily:' + d),
    yolak: (d) => { // best of six, so the daily path never drowns in clues
      let best = null;
      for (let k = 0; k < 6; k++) { const p = makeLine(7, 'daily:' + d + ':' + k, 4, 10); if (p && (!best || p.stops.length + p.walls.length * 0.8 < best.stops.length + best.walls.length * 0.8)) best = p; }
      return best;
    },
  };

  // ================= content =================
  // Curated levels (generated once from fixed seeds with the functions above and stored here).
  const DATA = {"beds":[{"n":5,"reg":"acbbbacbbdccbcdccccdccecc","sol":"03142"},{"n":6,"reg":"bbbbbabbbbbabbbbccfdbbccffbebbffbbbb","sol":"524130"},{"n":6,"reg":"aabbbbaabbbbaacdddcccdddfeeeddfeeddd","sol":"142530"},{"n":7,"reg":"bbccaacbbcccccedccccceddccccedddfccedfffcceeefggc","sol":"4162035"},{"n":7,"reg":"caabbbbccabbbbcccdbbbddddddddddddedfdddeegffdddgg","sol":"2413506"},{"n":8,"reg":"bbbecaaabeeeccaaeeeecddaeeeeedddgeeeeeddgeeeeeefggeeeeefggehhhhf","sol":"50462713"},{"n":8,"reg":"deeeeaabdeeeeabbddeeccceddeeeeeefdeeeeeeffeeeeeegggeeeeegggeehhh","sol":"57413026"},{"n":9,"reg":"bbbaaaaaabbbbbaaaaccbbbbaddceebbbfddeebbbbfddebbbbbfgdebbbhbfgghhhhhbfgihhhhhiiii","sol":"420716835"}],"lines":[{"n":5,"stops":[[6,1],[16,2],[12,3],[19,4],[8,5],[10,6]],"walls":[],"path":[6,11,16,15,20,21,22,17,12,13,18,23,24,19,14,9,4,3,8,7,2,1,0,5,10]},{"n":5,"stops":[[20,1],[2,2],[15,3],[12,4]],"walls":["2,7","6,7"],"path":[20,21,22,23,24,19,14,9,4,3,2,1,0,5,6,11,10,15,16,17,18,13,8,7,12]},{"n":6,"stops":[[20,1],[1,2],[23,3],[12,4],[10,5],[21,6]],"walls":[],"path":[20,14,8,7,6,0,1,2,3,4,5,11,17,23,29,35,34,33,32,31,30,24,18,12,13,19,25,26,27,28,22,16,10,9,15,21]},{"n":6,"stops":[[16,1],[31,2],[22,3],[1,4],[15,5],[10,6]],"walls":["1,2"],"path":[16,17,23,29,35,34,33,32,31,30,24,25,26,27,28,22,21,20,19,18,12,6,0,1,7,13,14,15,9,8,2,3,4,5,11,10]},{"n":7,"stops":[[8,1],[36,2],[28,3],[1,4],[31,5],[5,6],[48,7],[11,8],[46,9]],"walls":["44,45"],"path":[8,15,22,29,36,37,44,43,42,35,28,21,14,7,0,1,2,9,16,23,30,31,24,17,10,3,4,5,6,13,20,27,34,41,48,47,40,33,26,19,12,11,18,25,32,39,38,45,46]},{"n":7,"stops":[[30,1],[48,2],[29,3],[17,4],[15,5],[13,6],[18,7]],"walls":["9,10","10,11","24,25","25,32","2,9"],"path":[30,37,38,39,40,41,48,47,46,45,44,43,42,35,36,29,28,21,14,7,0,1,2,3,10,17,16,9,8,15,22,23,24,31,32,33,34,27,20,13,6,5,4,11,12,19,26,25,18]},{"n":8,"stops":[[16,1],[32,2],[44,3],[40,4],[60,5],[21,6],[2,7],[30,8],[63,9],[23,10],[5,11]],"walls":["10,11","41,42","42,50","27,35"],"path":[16,24,32,33,34,42,43,35,36,44,52,51,50,49,41,40,48,56,57,58,59,60,61,53,45,37,29,21,20,28,27,26,25,17,9,8,0,1,2,10,18,19,11,3,4,12,13,14,22,30,38,46,54,62,63,55,47,39,31,23,15,7,6,5]},{"n":8,"stops":[[61,1],[54,2],[46,3],[29,4],[28,5],[52,6],[26,7],[40,8],[1,9],[21,10],[10,11],[5,12],[14,13]],"walls":["36,37","23,31","45,46","39,47","40,41"],"path":[61,53,54,62,63,55,47,46,38,39,31,30,29,37,45,44,36,28,27,35,43,51,52,60,59,58,50,42,34,26,25,33,41,49,57,56,48,40,32,24,16,8,0,1,9,17,18,19,20,21,13,12,11,10,2,3,4,5,6,7,15,23,22,14]}]};

  const PICS = [
    { id: 'yurak', name: 'Yurak', caption: 'Boshlash uchun eng oddiy rasm.', color: '#e0567f', rows: ['.#.#.', '#####', '#####', '.###.', '..#..'] },
    { id: 'piyola', name: 'Piyola', caption: 'Bir piyola choy. Uzoq suhbatlar shundan boshlanadi.', color: '#3f7fc4', rows: ['..#..#..', '.#..#...', '..#..#..', '........', '########', '#.####.#', '.######.', '..####..'] },
    { id: 'mushuk', name: 'Mushuk', caption: 'Sen yaxshi koʻradigan mushukcha.', color: '#e8913a', rows: ['#........#', '##......##', '###....###', '##########', '#..####..#', '##########', '####..####', '.###..###.', '..######..', '...####...'] },
    { id: 'lola', name: 'Lola', caption: 'Bahorning birinchi guli.', color: '#d9466f', rows: ['.##.##.##.', '.##.##.##.', '.########.', '.########.', '..######..', '...####...', '....##....', '.##.##.##.', '..######..', '....##....'] },
    { id: 'oy', name: 'Oy va yulduz', caption: 'Kechalari uzoq gaplashganimizdek.', color: '#c9a13b', rows: ['...####...', '..###.....', '.###......', '.##.....#.', '###....###', '###.....#.', '.##.......', '.###....#.', '..###.....', '...####...'] },
    { id: 'oqqush', name: 'Oqqush', caption: 'Sening oqqushing.', color: '#8a7fb8', rows: ['...##.....', '..####....', '.##.##....', '#....#....', '.....#....', '....##.##.', '....######', '...#######', '....######', '..#######.'] },
  ];

  // Toʻrtlik: tiers 0 (easiest) .. 3 (trickiest) set the ribbon colour.
  const GROUPS = [
    { name: 'Iliq boshlanish', groups: [
      { t: 'Olivia Rodrigo qoʻshiqlari', w: ['drivers license', 'deja vu', 'traitor', 'vampire'], c: 0 },
      { t: 'BLACKPINK aʼzolari', w: ['Jisoo', 'Jennie', 'Rosé', 'Lisa'], c: 1 },
      { t: 'Oʻzbek taomlari', w: ['Osh', 'Lagʻmon', 'Somsa', 'Manti'], c: 2 },
      { t: 'Gullar', w: ['Lola', 'Pion', 'Lilia', 'Sakura'], c: 3 },
    ] },
    { name: 'Sahna ortida', groups: [
      { t: 'KATSEYE aʼzolari', w: ['Manon', 'Megan', 'Lara', 'Yoonchae'], c: 0 },
      { t: 'KATSEYE qoʻshiqlari', w: ['Debut', 'Touch', 'Gnarly', 'Gabriela'], c: 1 },
      { t: 'Lisa qoʻshiqlari', w: ['Lalisa', 'Money', 'Rockstar', 'New Woman'], c: 2 },
      { t: 'Jennie qoʻshiqlari', w: ['Solo', 'Mantra', 'You & Me', 'Like Jennie'], c: 3 },
    ] },
    { name: 'Yoz va boshqalar', groups: [
      { t: 'Fasllar', w: ['Bahor', 'Yoz', 'Kuz', 'Qish'], c: 0 },
      { t: 'Yalı Çapkını qahramonlari', w: ['Ferit', 'Seyran', 'Halis', 'Kazım'], c: 1 },
      { t: 'Shu saytning sahifalari', w: ['Xotiralar', 'Tanqid', 'Kechirim', 'Vaʼdalarim'], c: 2 },
      { t: 'Sening sevimlilaring', w: ['Kit Kat', 'Fuse Tea', 'Lagʻmon', 'Mushuklar'], c: 3 },
    ] },
    { name: 'Faqat biz', groups: [
      { t: 'Bosh sahifadagi soat', w: ['Yil', 'Oy', 'Soat', 'Daqiqa'], c: 0 },
      { t: 'Saytdagi gullar', w: ['Kungaboqar', 'Moychechak', 'Oq atirgul', 'Qizil atirgul'], c: 1 },
      { t: 'Erkalash soʻzlari', w: ['Qoʻzim', 'Goʻzalim', 'Prinsessam', 'Chichqoqcham'], c: 2 },
      { t: 'Bizning sanalarimiz', w: ['2022', '19-sentabr', '4-sentabr', '24-iyul'], c: 3 },
    ] },
  ];

  const LOGIC = { rng, shuffle, bedSolutions, makeBeds, hamPath, countPaths, makeLine, clues, today, daily, PICS, GROUPS, get DATA() { return DATA; } };
  if (typeof module === 'object' && module.exports) { module.exports = LOGIC; return; }

  // ================= interface =================
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let DB = {}; try { DB = JSON.parse(localStorage.getItem('gx1')) || {}; } catch (e) {}
  DB.g = DB.g || {}; DB.s = DB.s || {};
  const saveDB = () => { try { localStorage.setItem('gx1', JSON.stringify(DB)); } catch (e) {} };
  const recOf = (g) => DB.g[g] || (DB.g[g] = { done: {}, streak: { n: 0, last: '' }, seen: 0 });
  DB.dc = DB.dc || {};
  const dailyReady = (g) => DB.dc[g] && DB.dc[g].d === today();
  function dailyPuzzle(g) {
    if (!dailyReady(g)) { DB.dc[g] = { d: today(), p: daily[g](today()) }; saveDB(); }
    return DB.dc[g].p;
  }

  injectCSS();
  const FLOWER = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><g class="pe"><ellipse rx="4.2" ry="6.4" cy="-5.6"/><ellipse rx="4.2" ry="6.4" cy="-5.6" transform="rotate(72)"/><ellipse rx="4.2" ry="6.4" cy="-5.6" transform="rotate(144)"/><ellipse rx="4.2" ry="6.4" cy="-5.6" transform="rotate(216)"/><ellipse rx="4.2" ry="6.4" cy="-5.6" transform="rotate(288)"/></g><circle r="3.4" class="ce"/></svg>';

  // ---------- the game view ----------
  const V = el('div', 'gx');
  V.id = 'gx'; V.hidden = true; V.setAttribute('role', 'dialog'); V.setAttribute('aria-modal', 'true'); V.setAttribute('aria-labelledby', 'gxt');
  V.innerHTML = `<div class="gx-in">
<div class="gx-top"><button class="gx-ic" id="gxb" type="button" aria-label="Oʻyinlardan chiqish"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
<div class="gx-ttl"><b id="gxt"></b><small id="gxl"></small></div>
<button class="gx-ic" id="gxh" type="button" aria-label="Qoidalar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 17h.01"/></svg></button></div>
<div class="gx-lv" id="gxlv" role="group" aria-label="Bosqichlar"></div>
<div class="gx-st"><span id="gxtm" aria-label="Vaqt">0:00</span><span id="gxin" aria-live="polite"></span><span id="gxbs"></span></div>
<div class="gx-bd" id="gxbd"></div>
<p class="gx-msg" id="gxm" aria-live="polite"></p>
<div class="gx-ct" id="gxc"></div>
</div>
<div class="gx-sh" id="gxhelp" hidden><div class="gx-card" role="document"><h3 id="gxht"></h3><div id="gxhb"></div><button class="gx-btn pri" type="button" id="gxhok">Tushundim</button></div></div>
<div class="gx-sh" id="gxwin" hidden><div class="gx-card gx-wc" role="document"><div class="gx-pt" aria-hidden="true"></div><div id="gxwx"></div><h3 id="gxwt"></h3><p id="gxwp"></p><div class="gx-wb"><button class="gx-btn" type="button" id="gxwc">Yopish</button><button class="gx-btn pri" type="button" id="gxwn">Keyingisi</button></div></div></div>`;
  document.body.append(V);
  const bd = $('#gxbd', V), ct = $('#gxc', V), msgEl = $('#gxm', V), inEl = $('#gxin', V), tmEl = $('#gxtm', V);

  let openTok = 0;
  let G = null, game = null, lvId = null, puzzle = null, t0 = 0, acc = 0, ticking = false, tick = 0, lastFocus = null, finished = false;
  const elapsed = () => acc + (ticking ? performance.now() - t0 : 0);
  function startClock() { if (!ticking && !finished) { ticking = true; t0 = performance.now(); } }
  function stopClock() { if (ticking) { acc += performance.now() - t0; ticking = false; } }
  setInterval(() => { if (!V.hidden) tmEl.textContent = fmt(elapsed()); }, 500);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopClock(); else if (!V.hidden && G && G.started && !finished) startClock(); });

  const msg = (t, kind) => { msgEl.textContent = t || ''; msgEl.className = 'gx-msg' + (kind ? ' ' + kind : ''); };
  const levelName = (g, id) => (id === 'd' ? 'Bugungi jumboq' : (GAMES[g].levelLabel ? GAMES[g].levelLabel(id) : id + '-bosqich'));
  const levels = (g) => GAMES[g].levels().concat(GAMES[g].daily ? ['d'] : []);
  function firstOpen(g) { const r = recOf(g); const ls = GAMES[g].levels(); return ls.find((id) => !r.done[id]) || ls[0]; }

  function chips() {
    const r = recOf(game), lv = $('#gxlv', V); lv.innerHTML = '';
    for (const id of levels(game)) {
      const done = id === 'd' ? !!r.done['d:' + today()] : !!r.done[id];
      const b = el('button', 'gx-chip' + (id === 'd' ? ' dl' : '') + (done ? ' ok' : '') + (id === lvId ? ' cur' : ''), id === 'd' ? 'Bugungi' : id);
      b.type = 'button'; b.setAttribute('aria-label', levelName(game, id) + (done ? ', yechilgan' : ''));
      if (id === lvId) b.setAttribute('aria-current', 'true');
      b.onclick = () => { if (id !== lvId) load(id); };
      lv.append(b);
    }
    const c = lv.querySelector('.cur'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  // fit a board of cols x rows cells into the free space
  function fit(cols, rows) {
    const w = Math.min(bd.clientWidth, 560), h = bd.clientHeight;
    return Math.max(16, Math.floor(Math.min(w / cols, h / rows)));
  }

  function load(id, keepState) {
    if (G && G.destroy) G.destroy(); G = null;
    lvId = id; finished = false; acc = 0; ticking = false; msg('');
    if (id === 'd' && !dailyReady(game)) {
      bd.innerHTML = '<p class="gx-wait">Bugungi jumboq tayyorlanmoqda…</p>'; ct.innerHTML = ''; inEl.textContent = '';
      $('#gxl', V).textContent = levelName(game, id); chips();
      const g0 = game; setTimeout(() => { if (game === g0 && lvId === id && !V.hidden) { dailyPuzzle(game); load(id, keepState); } }, 60);
      return;
    }
    const def = GAMES[game];
    puzzle = def.make(id);
    const saved = keepState && DB.s[game] && DB.s[game].lv === id && (id !== 'd' || DB.s[game].day === today()) ? DB.s[game] : null;
    if (saved) acc = saved.t || 0;
    $('#gxl', V).textContent = levelName(game, id);
    const r = recOf(game), best = id === 'd' ? null : r.done[id];
    $('#gxbs', V).textContent = best ? 'Eng yaxshi: ' + fmt(best) : id === 'd' && r.streak.n ? 'Ketma-ket: ' + r.streak.n + ' kun' : '';
    bd.innerHTML = ''; ct.innerHTML = ''; inEl.textContent = '';
    tmEl.textContent = fmt(acc);
    G = def.mount({
      bd, ct, puzzle, id, fit,
      state: saved ? saved.st : null,
      started() { if (G) G.started = true; startClock(); },
      save(st) { DB.s[game] = { lv: id, day: id === 'd' ? today() : '', st, t: elapsed() }; saveDB(); },
      info(t) { inEl.textContent = t; },
      msg, win, lose,
      btn(label, fn, cls, aria) { const b = el('button', 'gx-btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; if (aria && !label) b.setAttribute('aria-label', aria); b.onclick = fn; ct.append(b); return b; },
    });
    if (saved && G) G.started = true;
    chips();
    requestAnimationFrame(() => G && G.layout && G.layout());
  }

  function win(extra) {
    if (finished) return; finished = true; stopClock();
    const ms = elapsed(), r = recOf(game);
    let best = '';
    if (lvId === 'd') {
      const d = today(); r.done['d:' + d] = ms;
      const y = today(Date.now() - 864e5);
      r.streak = { n: r.streak.last === d ? r.streak.n : r.streak.last === y ? r.streak.n + 1 : 1, last: d };
      best = 'Ketma-ket ' + r.streak.n + ' kun yechding.';
    } else {
      const prev = r.done[lvId]; if (!prev || ms < prev) r.done[lvId] = ms;
      best = prev && ms < prev ? 'Yangi rekord! Oldingisi ' + fmt(prev) + ' edi.' : prev ? 'Eng yaxshi natijang: ' + fmt(prev) + '.' : '';
    }
    delete DB.s[game]; saveDB(); chips(); cards();
    buzz([20, 40, 30]);
    const ls = levels(game).filter((id) => id !== 'd'), i = ls.indexOf(lvId), next = lvId === 'd' ? null : ls[i + 1];
    sheetWin((extra && extra.title) || ['Barakalla!', 'Zoʻr!', 'Ajoyib!', 'Mana bu boshqa gap!'][Math.floor(Math.random() * 4)],
      ((extra && extra.text) ? extra.text + ' ' : '') + 'Vaqt: ' + fmt(ms) + '. ' + best, extra && extra.html, next);
  }
  function lose(text) {
    if (finished) return; finished = true; stopClock(); delete DB.s[game]; saveDB();
    sheetWin('Bu safar chiqmadi', text || '', '', lvId, true);
  }
  function sheetWin(title, text, html, next, retry) {
    const W = $('#gxwin', V);
    $('#gxwt', W).textContent = title; $('#gxwp', W).textContent = text; $('#gxwx', W).innerHTML = html || '';
    const n = $('#gxwn', W);
    n.textContent = retry ? 'Qaytadan' : next ? 'Keyingi bosqich' : 'Bosqichlar';
    n.onclick = () => { W.hidden = true; if (retry) load(next); else if (next) load(next); else { chips(); $('#gxlv', V).querySelector('button').focus(); } };
    $('#gxwc', W).onclick = () => { W.hidden = true; };
    const pt = $('.gx-pt', W); pt.innerHTML = '';
    if (!retry && !RM) for (let k = 0; k < 28; k++) { const p = el('i'); p.style.cssText = `--x:${Math.random() * 100}%;--d:${(Math.random() * 0.6).toFixed(2)}s;--r:${(Math.random() * 720 - 360) | 0}deg;--c:${['#f283a6', '#ffd3df', '#e7c27a', '#c43d6a', '#fff3ef'][k % 5]}`; pt.append(p); }
    W.hidden = false; setTimeout(() => n.focus(), 60);
  }

  function help(force) {
    const def = GAMES[game], r = recOf(game);
    if (!force && r.seen) return;
    r.seen = 1; saveDB();
    $('#gxht', V).textContent = def.name; $('#gxhb', V).innerHTML = def.rules;
    $('#gxhelp', V).hidden = false; setTimeout(() => $('#gxhok', V).focus(), 60);
  }
  $('#gxhok', V).onclick = (e) => { $('#gxhelp', V).hidden = true; const f = bd.querySelector('[tabindex="0"]'); if (f && e.detail === 0) f.focus(); };
  $('#gxh', V).onclick = () => help(true);
  $('#gxb', V).onclick = () => close();

  let pushed = false; // did opening the game add a history entry (so Back can close it)?
  function open(g, level, fromRoute) {
    if (!GAMES[g]) return;
    lastFocus = document.activeElement; game = g;
    $('#gxt', V).textContent = GAMES[g].name;
    const wasOpen = !V.hidden;
    if (wasOpen && G && G.destroy) G.destroy();
    V.hidden = false; document.body.classList.add('gxo');
    openTok = Date.now() + Math.random();
    try {
      if (wasOpen || fromRoute) { history.replaceState({ gx: g, t: openTok }, '', '#oyinlar/' + g); if (!wasOpen) pushed = false; }
      else { history.pushState({ gx: g, t: openTok }, '', '#oyinlar/' + g); pushed = true; }
    } catch (e) {}
    const s = DB.s[g];
    const resume = s && (s.lv !== 'd' || s.day === today()) ? s.lv : null;
    requestAnimationFrame(() => { load(level || resume || firstOpen(g), true); help(); if ($('#gxhelp', V).hidden) $('#gxb', V).focus(); });
  }
  function shut() {
    if (V.hidden) return;
    if (G && !finished && G.started) { stopClock(); DB.s[game] && (DB.s[game].t = elapsed()); saveDB(); }
    if (G && G.destroy) G.destroy(); G = null;
    V.hidden = true; $('#gxhelp', V).hidden = true; $('#gxwin', V).hidden = true; document.body.classList.remove('gxo');
    cards(); if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  const ours = () => history.state && history.state.t === openTok;
  function close() { if (ours() && pushed) { pushed = false; history.back(); } else { pushed = false; shut(); try { history.replaceState(null, '', '#oyinlar'); } catch (e) {} } }
  addEventListener('popstate', () => { if (!V.hidden && !ours()) { pushed = false; shut(); } });
  addEventListener('resize', () => { if (G && G.layout) G.layout(); });
  // While a game is open it owns the keyboard (the site uses arrows to change pages).
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (!$('#gxhelp', V).hidden) $('#gxhok', V).click(); else if (!$('#gxwin', V).hidden) $('#gxwin', V).hidden = true; else close(); return; }
    if (!e.defaultPrevented && G && G.key && $('#gxhelp', V).hidden && $('#gxwin', V).hidden) G.key(e);
  }
  V.addEventListener('keydown', (e) => { e.stopPropagation(); onKey(e); });
  addEventListener('keydown', (e) => { if (!V.hidden && !V.contains(e.target)) { e.stopImmediatePropagation(); onKey(e); } }, true);
  ['pointerdown', 'touchstart', 'wheel'].forEach((t) => V.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));

  // progress lines on the game cards
  function cards() {
    document.querySelectorAll('[data-gp]').forEach((p) => {
      const g = p.dataset.gp, def = GAMES[g]; if (!def) return;
      const r = recOf(g), ls = def.levels(), n = ls.filter((id) => r.done[id]).length;
      p.textContent = (n ? n + '/' + ls.length + ' yechilgan' : ls.length + ' bosqich') + (def.daily ? (r.done['d:' + today()] ? ' · bugungisi ✓' : ' · bugungi jumboq bor') : '');
    });
  }

  // a 2D grid with roving focus; returns helpers shared by the grid games
  function gridFocus(cells, cols, onKey) {
    let f = 0;
    cells.forEach((c, i) => (c.tabIndex = i === 0 ? 0 : -1));
    return {
      get i() { return f; },
      set(i, focus) { cells[f].tabIndex = -1; f = i; cells[f].tabIndex = 0; if (focus) cells[f].focus(); },
      key(e) {
        const rows = cells.length / cols, x = f % cols, y = (f / cols) | 0; let nx = x, ny = y;
        if (e.key === 'ArrowLeft') nx--; else if (e.key === 'ArrowRight') nx++; else if (e.key === 'ArrowUp') ny--; else if (e.key === 'ArrowDown') ny++;
        else return onKey(e, f);
        e.preventDefault();
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) this.set(ny * cols + nx, true);
      },
    };
  }
  function confirmBtn(b, label, fn) { let armed = 0; b.onclick = () => { if (armed) { armed = 0; b.textContent = label; fn(); } else { armed = 1; b.textContent = 'Aniqmi?'; setTimeout(() => { armed = 0; b.textContent = label; }, 2500); } }; }

  // ================= the games =================
  const GAMES = {};

  // ---------- Gulzor ----------
  GAMES.gulzor = {
    name: 'Gulzor', daily: true,
    rules: `<p>Har bir <b>qatorga</b>, har bir <b>ustunga</b> va har bir <b>rangli gulzorga</b> bittadan gul ek.</p><p>Gullar bir-biriga <b>tegmasin</b>: yonma-yon ham, burchakdan ham.</p><p>Bir marta bos — <b>✕</b> (bu yerda gul yoʻq). Yana bos — <b>gul</b>. Barmogʻingni sursang, bir nechta katakka ✕ qoʻyiladi.</p><p class="gx-tip">Har bir jumboqning bitta yechimi bor — taxmin emas, mantiq yetadi.</p>`,
    levels: () => DATA.beds.map((_, i) => String(i + 1)),
    levelLabel: (id) => id + '-bosqich · ' + DATA.beds[id - 1].n + '×' + DATA.beds[id - 1].n,
    make(id) {
      if (id === 'd') return dailyPuzzle('gulzor');
      const p = DATA.beds[id - 1]; return { n: p.n, reg: [...p.reg].map((c) => c.charCodeAt(0) - 97), sol: [...p.sol].map(Number) };
    },
    mount(c) {
      const { n, reg, sol } = c.puzzle;
      let m = c.state && c.state.m && c.state.m.length === n * n ? c.state.m.slice() : new Array(n * n).fill(0);
      let auto = DB.auto !== false; const undo = [];
      const B = el('div', 'gz'); B.style.setProperty('--n', n); B.setAttribute('role', 'group'); B.setAttribute('aria-label', 'Gulzor, ' + n + '×' + n);
      const cells = [];
      for (let i = 0; i < n * n; i++) {
        const x = i % n, y = (i / n) | 0, k = el('button', 'gc');
        k.type = 'button'; k.dataset.i = i; k.style.setProperty('--rc', 'var(--r' + reg[i] + ')');
        if (x < n - 1 && reg[i + 1] !== reg[i]) k.classList.add('R');
        if (y < n - 1 && reg[i + n] !== reg[i]) k.classList.add('B');
        k.innerHTML = FLOWER; cells.push(k); B.append(k);
      }
      c.bd.append(B);
      const F = gridFocus(cells, n, (e, i) => {
        const k = e.key.toLowerCase();
        if (k === ' ' || k === 'enter') { e.preventDefault(); act(i, (m[i] + 1) % 3); }
        else if (k === 'f' || k === 'g') act(i, m[i] === 2 ? 0 : 2);
        else if (k === 'x') act(i, m[i] === 1 ? 0 : 1);
        else if (k === 'backspace' || k === 'delete') act(i, 0);
        else if (k === 'z' || k === 'u') doUndo();
      });
      const name = (v) => ['boʻsh', '✕ belgisi', 'gul'][v];
      function attacked() {
        const a = new Uint8Array(n * n);
        m.forEach((v, i) => {
          if (v !== 2) return; const x = i % n, y = (i / n) | 0;
          for (let j = 0; j < n * n; j++) { const jx = j % n, jy = (j / n) | 0; if (j !== i && (jx === x || jy === y || reg[j] === reg[i] || (Math.abs(jx - x) <= 1 && Math.abs(jy - y) <= 1))) a[j] = 1; }
        });
        return a;
      }
      function paint() {
        const a = auto ? attacked() : null, bad = new Set(), fl = [];
        m.forEach((v, i) => v === 2 && fl.push(i));
        for (const i of fl) for (const j of fl) if (i < j) {
          const ix = i % n, iy = (i / n) | 0, jx = j % n, jy = (j / n) | 0;
          if (ix === jx || iy === jy || reg[i] === reg[j] || (Math.abs(ix - jx) <= 1 && Math.abs(iy - jy) <= 1)) { bad.add(i); bad.add(j); }
        }
        cells.forEach((k, i) => {
          k.classList.toggle('f', m[i] === 2); k.classList.toggle('x', m[i] === 1);
          k.classList.toggle('a', !!(a && m[i] === 0 && a[i])); k.classList.toggle('bad', bad.has(i));
          k.setAttribute('aria-label', ((i / n) | 0) + 1 + '-qator, ' + ((i % n) + 1) + '-ustun: ' + name(m[i]));
        });
        c.info('Gullar: ' + fl.length + '/' + n);
        return { fl, bad };
      }
      function set(i, v, group) { if (m[i] === v) return false; (group || undo).push([i, m[i]]); m[i] = v; return true; }
      function after(changed) {
        if (!changed) return;
        c.started(); const { fl, bad } = paint(); c.save({ m });
        if (bad.size) c.msg('Bu gullar bir-biriga xalaqit beryapti.', 'warn'); else c.msg('');
        if (fl.length === n && !bad.size) { const rows = new Set(fl.map((i) => (i / n) | 0)), cols = new Set(fl.map((i) => i % n)), regs = new Set(fl.map((i) => reg[i])); if (rows.size === n && cols.size === n && regs.size === n) { B.classList.add('won'); c.win({ text: 'Gulzor gullab-yashnadi.' }); } }
      }
      function act(i, v) { const ch = set(i, v); if (ch && v === 2) buzz(8); after(ch); }
      function doUndo() { const u = undo.pop(); if (!u) return; if (Array.isArray(u[0])) u.reverse().forEach(([i, v]) => (m[i] = v)); else m[u[0]] = u[1]; paint(); c.save({ m }); c.msg(''); }
      // pointer: tap cycles the cell, a drag paints ✕ on empty cells
      let down = null;
      const cellAt = (e) => { const r = B.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * n), y = Math.floor(((e.clientY - r.top) / r.height) * n); return x >= 0 && y >= 0 && x < n && y < n ? y * n + x : -1; };
      B.addEventListener('pointerdown', (e) => { const i = cellAt(e); if (i < 0) return; e.preventDefault(); B.setPointerCapture(e.pointerId); down = { i, moved: false, group: [] }; F.set(i); });
      B.addEventListener('pointermove', (e) => {
        if (!down) return; const i = cellAt(e); if (i < 0 || (i === down.i && !down.moved)) return;
        if (!down.moved) { down.moved = true; if (m[down.i] === 0) set(down.i, 1, down.group); }
        if (m[i] === 0) set(i, 1, down.group);
        paint();
      });
      const up = () => {
        if (!down) return; const d = down; down = null;
        if (d.moved) { if (d.group.length) { undo.push(d.group); after(true); } return; }
        act(d.i, (m[d.i] + 1) % 3);
      };
      B.addEventListener('pointerup', up); B.addEventListener('pointercancel', () => { if (down && down.group.length) { undo.push(down.group); after(true); } down = null; });
      B.addEventListener('keydown', (e) => e.target.classList.contains('gc') && F.key(e));
      c.btn('Qaytarish', doUndo, '', 'Oxirgi harakatni qaytarish');
      c.btn('Yordam', () => {
        const wrong = m.findIndex((v, i) => v === 2 && sol[(i / n) | 0] !== i % n);
        if (wrong >= 0) { cells[wrong].classList.add('hint'); setTimeout(() => cells[wrong].classList.remove('hint'), 1600); c.msg('Bu gul notoʻgʻri joyda.', 'warn'); return; }
        const row = sol.findIndex((x, y) => m[y * n + x] !== 2); if (row < 0) return;
        const i = row * n + sol[row]; set(i, 2); cells[i].classList.add('hint'); setTimeout(() => cells[i].classList.remove('hint'), 1600); after(true); c.msg('Bitta gulni ochdim.');
      }, '', 'Bitta gulni ochib berish');
      const ab = c.btn('', () => { auto = !auto; DB.auto = auto; saveDB(); ab.classList.toggle('on', auto); ab.setAttribute('aria-pressed', auto); paint(); }, 'tg', 'Avtomatik ✕ belgilari');
      ab.innerHTML = 'Avto ✕'; ab.setAttribute('aria-label', 'Avto ✕ (avtomatik belgilar)'); ab.classList.toggle('on', auto); ab.setAttribute('aria-pressed', auto);
      confirmBtn(c.btn('Tozalash', null), 'Tozalash', () => { const g = []; m.forEach((v, i) => v && set(i, 0, g)); if (g.length) undo.push(g); paint(); c.save({ m }); c.msg(''); });
      paint();
      return { layout() { B.style.setProperty('--cs', c.fit(n, n) + 'px'); }, key: (e) => { if (!B.contains(document.activeElement) && /^Arrow/.test(e.key)) { e.preventDefault(); F.set(F.i, true); } } };
    },
  };

  // ---------- Yoʻlak ----------
  GAMES.yolak = {
    name: 'Yoʻlak', daily: true,
    rules: `<p><b>1</b> dan boshlab barmogʻingni sur va <b>har bir katakdan bir martadan</b> oʻt.</p><p>Raqamlardan <b>tartib bilan</b> oʻt: 1, 2, 3… va oxirgi raqamda tugat.</p><p>Qalin chiziqlar — <b>devor</b>, ulardan oʻtib boʻlmaydi.</p><p>Orqaga qaytish uchun yoʻl ustida orqaga sur yoki yoʻlning istalgan joyiga bos.</p>`,
    levels: () => DATA.lines.map((_, i) => String(i + 1)),
    levelLabel: (id) => id + '-bosqich · ' + DATA.lines[id - 1].n + '×' + DATA.lines[id - 1].n,
    make(id) {
      if (id === 'd') return dailyPuzzle('yolak');
      return DATA.lines[id - 1];
    },
    mount(c) {
      const { n, stops, walls, path: sol } = c.puzzle, N = n * n;
      const stopAt = new Array(N).fill(0); let K = 0; for (const [cell, k] of stops) { stopAt[cell] = k; K = Math.max(K, k); }
      const W = new Set(walls);
      const start = stops.find((s) => s[1] === 1)[0];
      let P = c.state && Array.isArray(c.state.p) ? c.state.p.slice() : [];
      const B = el('div', 'yl'); B.style.setProperty('--n', n); B.setAttribute('role', 'group'); B.setAttribute('aria-label', 'Yoʻlak, ' + n + '×' + n);
      const cells = [];
      for (let i = 0; i < N; i++) {
        const x = i % n, y = (i / n) | 0, k = el('button', 'yc');
        k.type = 'button';
        if (x < n - 1 && W.has(wkey(i, i + 1))) k.classList.add('wr');
        if (y < n - 1 && W.has(wkey(i, i + n))) k.classList.add('wb');
        if (stopAt[i]) k.innerHTML = '<span class="ys">' + stopAt[i] + '</span>';
        cells.push(k); B.append(k);
      }
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 ' + n + ' ' + n); svg.setAttribute('class', 'ylp'); svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = '<polyline class="yln"/><circle class="hd" r=".2"/>';
      B.append(svg); c.bd.append(B);
      const line = svg.querySelector('.yln'), head = svg.querySelector('.hd');
      const nextStop = () => { let k = 1; for (const p of P) if (stopAt[p] === k) k++; return k; };
      const F = gridFocus(cells, n, (e) => { const k = e.key.toLowerCase(); if (k === 'backspace' || k === 'z' || k === 'u') { e.preventDefault(); back(); } });
      function draw() {
        line.setAttribute('points', P.map((i) => (i % n) + 0.5 + ',' + (((i / n) | 0) + 0.5)).join(' '));
        if (P.length) { const h = P[P.length - 1]; head.setAttribute('cx', (h % n) + 0.5); head.setAttribute('cy', ((h / n) | 0) + 0.5); head.style.display = ''; } else head.style.display = 'none';
        const on = new Set(P);
        cells.forEach((k, i) => { k.classList.toggle('on', on.has(i)); k.classList.toggle('hd', P[P.length - 1] === i); k.setAttribute('aria-label', ((i / n) | 0) + 1 + '-qator, ' + ((i % n) + 1) + '-ustun' + (stopAt[i] ? ', raqam ' + stopAt[i] : '') + (on.has(i) ? ', yoʻlda' : '')); });
        const nx = nextStop();
        c.info(P.length ? (nx <= K ? 'Keyingi raqam: ' + nx : '') + ' · ' + P.length + '/' + N : 'Boshlash: 1');
      }
      function can(d) {
        const h = P[P.length - 1];
        if (P.includes(d) || !nbrs(n, h).includes(d) || W.has(wkey(h, d))) return false;
        const k = stopAt[d]; if (!k) return true;
        if (k !== nextStop()) return false;
        return k !== K || P.length === N - 1;
      }
      function check() {
        c.save({ p: P });
        if (P.length === N && stopAt[P[N - 1]] === K) { B.classList.add('won'); c.win({ text: 'Butun yoʻlni bosib oʻtding.' }); }
        else if (P.length === N) c.msg('Hamma katakdan oʻtding, lekin oxirgi raqamda tugamading.', 'warn');
      }
      function add(d) { if (!can(d)) return false; P.push(d); return true; }
      function toward(t) { // walk from the head to cell t one step at a time (fast swipes skip cells)
        let guard = 0;
        while (P.length && P[P.length - 1] !== t && guard++ < 2 * n) {
          const h = P[P.length - 1], hx = h % n, hy = (h / n) | 0, tx = t % n, ty = (t / n) | 0;
          const steps = [];
          if (tx !== hx) steps.push(h + Math.sign(tx - hx)); if (ty !== hy) steps.push(h + Math.sign(ty - hy) * n);
          if (Math.abs(ty - hy) > Math.abs(tx - hx)) steps.reverse();
          if (P.length > 1 && steps.includes(P[P.length - 2])) { P.pop(); continue; }
          if (!steps.some((s) => add(s))) break;
        }
      }
      function back() { if (P.length) { P.pop(); draw(); c.save({ p: P }); } }
      const cellAt = (e) => { const r = B.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * n), y = Math.floor(((e.clientY - r.top) / r.height) * n); return x >= 0 && y >= 0 && x < n && y < n ? y * n + x : -1; };
      let drag = false;
      B.addEventListener('pointerdown', (e) => {
        const i = cellAt(e); if (i < 0) return; e.preventDefault(); B.setPointerCapture(e.pointerId); F.set(i);
        const at = P.indexOf(i);
        if (at >= 0) { P.length = at + 1; drag = true; }
        else if (!P.length || i === start) { if (i !== start) { c.msg('1 raqamidan boshla.', 'warn'); return; } P = [start]; drag = true; c.started(); }
        else if (can(i)) { P.push(i); drag = true; }
        else { drag = true; toward(i); }
        c.msg(''); draw();
      });
      B.addEventListener('pointermove', (e) => { if (!drag) return; const i = cellAt(e); if (i < 0 || i === P[P.length - 1]) return; const before = P.length; toward(i); if (P.length !== before) { buzz(4); draw(); } });
      const end = () => { if (!drag) return; drag = false; draw(); check(); };
      B.addEventListener('pointerup', end); B.addEventListener('pointercancel', end);
      B.addEventListener('keydown', (e) => {
        if (!e.target.classList.contains('yc')) return;
        const dirs = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n };
        if (e.shiftKey || !(e.key in dirs)) return F.key(e);
        e.preventDefault();
        if (!P.length) { P = [start]; c.started(); }
        const h = P[P.length - 1], d = h + dirs[e.key];
        if (P.length > 1 && P[P.length - 2] === d) P.pop(); else if (d >= 0 && d < N && nbrs(n, h).includes(d)) add(d);
        F.set(P[P.length - 1], true); draw(); check();
      });
      c.btn('Qaytarish', back, '', 'Bir qadam orqaga');
      c.btn('Yordam', () => {
        let k = 0; while (k < P.length && P[k] === sol[k]) k++;
        if (k < P.length) { P.length = Math.max(1, k); c.msg('Shu yergacha toʻgʻri edi.', 'warn'); }
        else { if (!P.length) { P = [start]; c.started(); } for (let s = 0; s < 3 && P.length < N; s++) P.push(sol[P.length]); c.msg('Uch qadam qoʻshdim.'); }
        draw(); check();
      }, '', 'Yoʻlni davom ettirishga yordam');
      confirmBtn(c.btn('Tozalash', null), 'Tozalash', () => { P = []; draw(); c.save({ p: P }); c.msg(''); });
      draw();
      return { layout() { B.style.setProperty('--cs', c.fit(n, n) + 'px'); }, key: (e) => { if (!B.contains(document.activeElement) && /^Arrow/.test(e.key)) { e.preventDefault(); F.set(P.length ? P[P.length - 1] : start, true); } } };
    },
  };

  // ---------- Toʻrtlik ----------
  GAMES.tortlik = {
    name: 'Toʻrtlik',
    rules: `<p>16 ta soʻz ichida <b>toʻrtta yashirin guruh</b> bor, har birida toʻrttadan soʻz.</p><p>Bir-biriga bogʻliq toʻrtta soʻzni tanla va <b>Tekshirish</b>ni bos.</p><p><b>4 marta</b> xato qilish mumkin. Ehtiyot boʻl: baʼzi soʻzlar ikki guruhga ham mos koʻrinadi.</p>`,
    levels: () => GROUPS.map((_, i) => String(i + 1)),
    levelLabel: (id) => id + ' · ' + GROUPS[id - 1].name,
    make: (id) => GROUPS[id - 1],
    mount(c) {
      const pz = c.puzzle, all = pz.groups.flatMap((g) => g.w);
      const st = c.state && c.state.order ? c.state : { order: shuffle(all.slice(), rng('tortlik:' + c.id)), solved: [], miss: 0, tried: [] };
      let sel = new Set();
      const Wrap = el('div', 'tk'), Solved = el('div', 'tk-s'), Grid = el('div', 'tk-g'), Dots = el('div', 'tk-m');
      Grid.setAttribute('role', 'group'); Grid.setAttribute('aria-label', 'Soʻzlar');
      Wrap.append(Solved, Grid, Dots); c.bd.append(Wrap);
      const groupOf = (w) => pz.groups.findIndex((g) => g.w.includes(w));
      function ribbon(gi, late) {
        const g = pz.groups[gi], r = el('div', 'tk-r c' + g.c + (late ? ' late' : ''));
        r.innerHTML = '<b></b><span></span>'; r.querySelector('b').textContent = g.t; r.querySelector('span').textContent = g.w.join(', ');
        Solved.append(r);
      }
      function render() {
        Solved.innerHTML = ''; st.solved.forEach((gi) => ribbon(gi));
        Grid.innerHTML = '';
        st.order.filter((w) => !st.solved.includes(groupOf(w))).forEach((w) => {
          const b = el('button', 'tk-w' + (sel.has(w) ? ' on' : '')); b.type = 'button'; b.textContent = w; b.setAttribute('aria-pressed', sel.has(w));
          if (w.length > 11) b.classList.add('long');
          b.onclick = () => { c.started(); if (sel.has(w)) sel.delete(w); else if (sel.size < 4) sel.add(w); else return; buzz(5); render(); };
          Grid.append(b);
        });
        Dots.innerHTML = 'Xato qilish imkoni: ' + '<i></i>'.repeat(4 - st.miss) + '<i class="u"></i>'.repeat(st.miss);
        Dots.setAttribute('aria-label', 'Qolgan imkoniyat: ' + (4 - st.miss));
        go.disabled = sel.size !== 4;
        c.info(st.solved.length + '/4 guruh');
      }
      function submit() {
        if (sel.size !== 4) return;
        const key = [...sel].sort().join('|');
        if (st.tried.includes(key)) { c.msg('Bu toʻrtlikni allaqachon sinab koʻrding.', 'warn'); return; }
        st.tried.push(key);
        const gi = pz.groups.findIndex((g) => g.w.every((w) => sel.has(w)));
        if (gi >= 0) {
          st.solved.push(gi); sel = new Set(); buzz(15); c.msg('Topding: ' + pz.groups[gi].t + '!');
          render(); c.save(st);
          if (st.solved.length === 4) c.win({ text: st.miss ? st.miss + ' ta xato bilan topding.' : 'Birorta ham xatosiz!' });
          return;
        }
        st.miss++;
        const near = pz.groups.some((g) => g.w.filter((w) => sel.has(w)).length === 3);
        c.msg(near ? 'Bittasi ortiqcha!' : 'Bular bitta guruh emas.', 'warn');
        Grid.querySelectorAll('.on').forEach((b) => { b.classList.remove('shk'); void b.offsetWidth; b.classList.add('shk'); });
        buzz([30, 40, 30]);
        if (st.miss >= 4) {
          pz.groups.forEach((g, i) => { if (!st.solved.includes(i)) st.solved.push(i); });
          sel = new Set(); render();
          c.lose('Hamma guruhlarni yuqorida koʻrsatdim. Yana bir urinib koʻr!');
          return;
        }
        render(); c.save(st);
      }
      c.btn('Aralashtirish', () => { shuffle(st.order, Math.random); render(); c.save(st); }, '', 'Soʻzlarni aralashtirish');
      c.btn('Bekor qilish', () => { sel = new Set(); render(); }, '', 'Tanlovni bekor qilish');
      const go = c.btn('Tekshirish', submit, 'pri');
      render();
      return { layout() {}, key(e) { if (e.key === 'Enter' && sel.size === 4 && !e.target.closest('.tk-w')) submit(); } };
    },
  };

  // ---------- Yashirin rasm ----------
  GAMES.rasm = {
    name: 'Yashirin rasm',
    rules: `<p>Qator chapidagi va ustun tepasidagi raqamlar — oʻsha chiziqda <b>ketma-ket boʻyaladigan kataklar</b> soni, tartibi bilan.</p><p>Guruhlar orasida kamida <b>bitta boʻsh</b> katak boʻladi. Masalan, <b>3 1</b> — avval 3 ta, keyin boʻsh joy, keyin 1 ta.</p><p>Boʻsh ekanini bilgan kataklarga <b>✕</b> qoʻy. Barmogʻingni sursang, butun chiziqni birdan boʻyaysan.</p><p class="gx-tip">Hamma rasmlarni faqat mantiq bilan yechish mumkin. Oxirida rasm chiqadi.</p>`,
    levels: () => PICS.map((_, i) => String(i + 1)),
    levelLabel: (id) => id + '-rasm · ' + PICS[id - 1].rows[0].length + '×' + PICS[id - 1].rows.length,
    make: (id) => PICS[id - 1],
    mount(c) {
      const pic = c.puzzle, h = pic.rows.length, w = pic.rows[0].length;
      const sol = pic.rows.flatMap((r) => [...r].map((ch) => (ch === '#' ? 1 : 0)));
      const rc = pic.rows.map((r) => clues([...r].map((ch) => ch === '#'))), cc = [...Array(w).keys()].map((x) => clues(pic.rows.map((r) => r[x] === '#')));
      let m = c.state && c.state.m && c.state.m.length === w * h ? c.state.m.slice() : new Array(w * h).fill(0); // 0 ?, 1 filled, 2 ✕
      let mode = 1; const undo = [];
      const maxR = Math.max(...rc.map((x) => x.length)), maxC = Math.max(...cc.map((x) => x.length));
      const B = el('div', 'ng'); B.style.setProperty('--w', w); B.style.setProperty('--h', h); B.style.setProperty('--rcn', maxR); B.style.setProperty('--ccn', maxC);
      B.style.setProperty('--pc', pic.color);
      const corner = el('div', 'ng-k'); B.append(corner);
      const colEls = cc.map((cl, x) => { const d = el('div', 'ng-cc' + ((x + 1) % 5 === 0 && x < w - 1 ? ' g5' : ''), cl.map((v) => '<span>' + v + '</span>').join('')); d.setAttribute('aria-label', (x + 1) + '-ustun: ' + cl.join(' ')); B.append(d); return d; });
      const rowEls = [], cells = [];
      for (let y = 0; y < h; y++) {
        const d = el('div', 'ng-rc' + ((y + 1) % 5 === 0 && y < h - 1 ? ' g5' : ''), rc[y].map((v) => '<span>' + v + '</span>').join('')); d.setAttribute('aria-label', (y + 1) + '-qator: ' + rc[y].join(' '));
        rowEls.push(d); B.append(d);
        for (let x = 0; x < w; x++) {
          const k = el('button', 'nc' + ((x + 1) % 5 === 0 && x < w - 1 ? ' v5' : '') + ((y + 1) % 5 === 0 && y < h - 1 ? ' h5' : ''));
          k.type = 'button'; k.dataset.i = y * w + x; cells.push(k); B.append(k);
        }
      }
      c.bd.append(B);
      const F = gridFocus(cells, w, (e, i) => {
        const k = e.key.toLowerCase();
        if (k === ' ' || k === 'enter' || k === 'f') { e.preventDefault(); apply([i], m[i] === 1 ? 0 : 1); }
        else if (k === 'x') apply([i], m[i] === 2 ? 0 : 2);
        else if (k === 'backspace' || k === 'delete') apply([i], 0);
        else if (k === 'z' || k === 'u') doUndo();
      });
      const runs = (vals) => clues(vals.map((v) => v === 1));
      function paint() {
        cells.forEach((k, i) => { k.classList.toggle('f', m[i] === 1); k.classList.toggle('x', m[i] === 2); k.setAttribute('aria-label', ((i / w) | 0) + 1 + '-qator, ' + ((i % w) + 1) + '-ustun: ' + ['noaniq', 'boʻyalgan', '✕'][m[i]]); });
        for (let y = 0; y < h; y++) rowEls[y].classList.toggle('ok', runs(m.slice(y * w, y * w + w)).join() === rc[y].join());
        for (let x = 0; x < w; x++) colEls[x].classList.toggle('ok', runs([...Array(h).keys()].map((y) => m[y * w + x])).join() === cc[x].join());
        const filled = m.filter((v) => v === 1).length;
        c.info('Boʻyalgan: ' + filled);
      }
      function apply(list, v, group) {
        const g = group || []; let ch = false;
        for (const i of list) if (m[i] !== v) { g.push([i, m[i]]); m[i] = v; ch = true; }
        if (!group && g.length) undo.push(g);
        if (ch) { c.started(); paint(); c.save({ m }); done(); }
        return ch;
      }
      function done() {
        if (sol.every((s, i) => (s === 1) === (m[i] === 1))) {
          B.classList.add('won'); buzz(20);
          const mini = '<div class="ng-pic" style="--w:' + w + ';--pc:' + pic.color + '">' + sol.map((s) => '<i' + (s ? ' class="f"' : '') + '></i>').join('') + '</div>';
          c.win({ title: pic.name, text: pic.caption, html: mini });
        }
      }
      function doUndo() { const g = undo.pop(); if (!g) return; g.reverse().forEach(([i, v]) => (m[i] = v)); paint(); c.save({ m }); }
      // pointer: the first cell decides the action; dragging keeps to that row or column
      let d = null;
      const cellAt = (e) => { const a = cells[0].getBoundingClientRect(), z = cells[cells.length - 1].getBoundingClientRect(); const x = Math.floor(((e.clientX - a.left) / (z.right - a.left)) * w), y = Math.floor(((e.clientY - a.top) / (z.bottom - a.top)) * h); return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1; };
      B.addEventListener('pointerdown', (e) => {
        const i = cellAt(e); if (i < 0) return; e.preventDefault(); B.setPointerCapture(e.pointerId); F.set(i);
        const v = m[i] === mode ? 0 : mode; d = { i, v, from: m[i], axis: null, group: [] };
        apply([i], v, d.group); if (v === 1) buzz(5);
      });
      B.addEventListener('pointermove', (e) => {
        if (!d) return; const i = cellAt(e); if (i < 0) return;
        const sx = d.i % w, sy = (d.i / w) | 0, x = i % w, y = (i / w) | 0;
        if (!d.axis) { if (x !== sx) d.axis = 'x'; else if (y !== sy) d.axis = 'y'; else return; }
        const list = [];
        if (d.axis === 'x') for (let k = Math.min(sx, x); k <= Math.max(sx, x); k++) list.push(sy * w + k);
        else for (let k = Math.min(sy, y); k <= Math.max(sy, y); k++) list.push(k * w + sx);
        apply(list.filter((j) => m[j] === d.from || m[j] === d.v), d.v, d.group);
      });
      const up = () => { if (d) { if (d.group.length) undo.push(d.group); d = null; } };
      B.addEventListener('pointerup', up); B.addEventListener('pointercancel', up);
      B.addEventListener('keydown', (e) => e.target.classList.contains('nc') && F.key(e));
      const mb = c.btn('', () => { mode = mode === 1 ? 2 : 1; mb.innerHTML = mode === 1 ? '<i class="sw f"></i> Boʻyash' : '<i class="sw x">✕</i> Belgilash'; mb.setAttribute('aria-label', mode === 1 ? 'Rejim: boʻyash' : 'Rejim: ✕ belgilash'); }, 'tg on');
      mb.innerHTML = '<i class="sw f"></i> Boʻyash'; mb.setAttribute('aria-label', 'Rejim: boʻyash');
      c.btn('Qaytarish', doUndo, '', 'Oxirgi harakatni qaytarish');
      c.btn('Tekshirish', () => {
        const bad = []; m.forEach((v, i) => { if ((v === 1 && !sol[i]) || (v === 2 && sol[i])) bad.push(i); });
        if (!bad.length) { c.msg('Hozircha hammasi toʻgʻri.'); return; }
        bad.forEach((i) => cells[i].classList.add('err')); setTimeout(() => bad.forEach((i) => cells[i].classList.remove('err')), 1800);
        c.msg(bad.length + ' ta katakda xato bor.', 'warn');
      }, '', 'Xatolarni koʻrsatish');
      c.btn('Yordam', () => {
        const opts = []; m.forEach((v, i) => { if ((sol[i] ? 1 : 2) !== v) opts.push(i); });
        const want = opts.filter((i) => sol[i]), pool = want.length ? want : opts, pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick === undefined) return;
        apply([pick], sol[pick] ? 1 : 2); cells[pick].classList.add('hint'); setTimeout(() => cells[pick].classList.remove('hint'), 1500); c.msg('Bitta katakni ochdim.');
      }, '', 'Bitta katakni ochib berish');
      paint();
      return {
        layout() { const s = c.fit(w + maxR * 0.62 + 0.4, h + maxC * 0.66 + 0.4); B.style.setProperty('--cs', s + 'px'); },
        key: (e) => { if (!B.contains(document.activeElement) && /^Arrow/.test(e.key)) { e.preventDefault(); F.set(F.i, true); } },
      };
    },
  };

  cards();
  window.GX = { open, close, cards, LOGIC, games: GAMES, _db: () => DB };

  // ================= styles =================
  function injectCSS() {
    const css = `
body.gxo #bear,body.gxo #nav,body.gxo #np{visibility:hidden}
.gx{position:fixed;inset:0;z-index:90;background:radial-gradient(120% 80% at 50% 0%,var(--bg2),var(--bg1) 70%) var(--bg1);color:var(--ink);overscroll-behavior:contain;
--r0:#f7c3d0;--r1:#fbdcb6;--r2:#f6ebaa;--r3:#cde6c5;--r4:#bfe2dc;--r5:#c6dbf4;--r6:#d8ccf3;--r7:#f0c7e6;--r8:#e6d4c2;--gl:rgba(75,29,51,.16);--gb:rgba(75,29,51,.78);--fl:#d9466f;--fc:#f4c542}
@media(prefers-color-scheme:dark){:root:not([data-theme="light"]) .gx{--r0:#7b2f4d;--r1:#8a5226;--r2:#2f6b5e;--r3:#3f6b33;--r4:#2e5a8a;--r5:#5b3d8a;--r6:#8a3a6e;--r7:#6b5a24;--r8:#4a4f6e;--gl:rgba(255,238,243,.14);--gb:rgba(255,238,243,.75);--fl:#ff9fbc}}
:root[data-theme="dark"] .gx{--r0:#7b2f4d;--r1:#8a5226;--r2:#2f6b5e;--r3:#3f6b33;--r4:#2e5a8a;--r5:#5b3d8a;--r6:#8a3a6e;--r7:#6b5a24;--r8:#4a4f6e;--gl:rgba(255,238,243,.14);--gb:rgba(255,238,243,.75);--fl:#ff9fbc}
.gx[hidden]{display:none}
.gx-in{height:100%;max-width:640px;margin:0 auto;display:flex;flex-direction:column;box-sizing:border-box;padding:calc(env(safe-area-inset-top,0px) + 10px) 16px calc(env(safe-area-inset-bottom,0px) + 12px)}
.gx-top{display:flex;align-items:center;gap:10px}
.gx-ic{flex:none;width:44px;height:44px;border-radius:50%;border:1px solid var(--ln);background:var(--glass);color:var(--hd);display:grid;place-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.gx-ic svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.gx-ttl{flex:1;min-width:0;text-align:center;line-height:1.15}.gx-ttl b{display:block;font:700 26px/1.1 'Cormorant Garamond',Georgia,serif;color:var(--hd)}.gx-ttl small{font:600 12px Manrope,sans-serif;color:var(--mut);letter-spacing:.04em}
.gx-lv{display:flex;gap:5px;overflow-x:auto;padding:10px 2px 4px;scrollbar-width:none;justify-content:safe center}.gx-lv::-webkit-scrollbar{display:none}
.gx-chip{flex:none;min-width:30px;height:32px;padding:0 8px;border-radius:99px;border:1px solid var(--ln);background:var(--glass);color:var(--ink);font:600 13px Manrope,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.gx-chip.ok{background:color-mix(in srgb,var(--gold) 26%,var(--glass));border-color:color-mix(in srgb,var(--gold) 60%,transparent)}
.gx-chip.ok::after{content:' ✓';color:var(--goldt)}
.gx-chip.cur{background:var(--rose);border-color:var(--rose);color:#fff}.gx-chip.cur::after{color:#fff}
.gx-chip.dl{padding:0 12px}
.gx-st{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:28px;font:600 13px Manrope,sans-serif;color:var(--mut);padding:2px 4px}
#gxtm{font-variant-numeric:tabular-nums;color:var(--hd);min-width:42px}#gxbs{text-align:right;min-width:42px}
.gx-bd{flex:1;min-height:0;display:grid;place-items:center;padding:6px 0}
.gx-wait{font:600 15px Manrope,sans-serif;color:var(--mut)}
.gx-msg{min-height:22px;margin:2px 0 6px;text-align:center;font:600 14px/1.4 Manrope,sans-serif;color:var(--hd)}.gx-msg.warn{color:var(--roset)}
.gx-ct{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.gx-btn{min-height:44px;padding:0 16px;border-radius:99px;border:1px solid var(--ln);background:var(--glass);color:var(--hd);font:600 14px Manrope,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:8px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .12s,background .2s}
.gx-btn:active{transform:scale(.95)}.gx-btn.pri{background:linear-gradient(135deg,#f283a6,#c43d6a);border-color:transparent;color:#fff;box-shadow:0 6px 18px rgba(196,61,106,.3)}.gx-btn:disabled{opacity:.45;cursor:default}
.gx-btn.tg.on{border-color:var(--rose);box-shadow:inset 0 0 0 1px var(--rose)}
.gx-btn .sw{display:inline-grid;place-items:center;width:18px;height:18px;border-radius:4px;font-style:normal;font-size:13px}.gx-btn .sw.f{background:var(--hd)}.gx-btn .sw.x{border:1px solid var(--mut);color:var(--mut)}
.gx :focus-visible{outline:3px solid var(--rose);outline-offset:2px}
.gx-sh{position:absolute;inset:0;display:grid;place-items:center;padding:20px;background:rgba(40,10,24,.38);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);z-index:2}
.gx-sh[hidden]{display:none}
.gx-card{position:relative;overflow:hidden;width:min(420px,100%);max-height:calc(100% - 20px);overflow-y:auto;box-sizing:border-box;padding:24px 22px;border-radius:26px;background:var(--bg1);border:1px solid var(--ln);box-shadow:0 24px 60px rgba(60,10,30,.3);text-align:left}
.gx-card h3{margin:0 0 10px;font:700 30px/1.1 'Cormorant Garamond',Georgia,serif;color:var(--hd)}
.gx-card p{margin:0 0 10px;font:16px/1.55 Manrope,sans-serif}.gx-card .gx-btn{margin-top:8px}.gx-tip{color:var(--mut);font-size:14px!important}
.gx-wc{text-align:center}.gx-wb{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.gx-pt{position:absolute;inset:0;pointer-events:none}.gx-pt i{position:absolute;top:-14px;left:var(--x);width:10px;height:14px;border-radius:60% 0 60% 0;background:var(--c);animation:gxp 2.6s var(--d) ease-in forwards;opacity:0}
@keyframes gxp{0%{opacity:0;transform:translateY(0) rotate(0)}10%{opacity:1}100%{opacity:0;transform:translateY(360px) rotate(var(--r))}}
/* Gulzor */
.gz{display:grid;grid-template-columns:repeat(var(--n,8),var(--cs,40px));border:2px solid var(--gb);border-radius:10px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
.gc{position:relative;width:var(--cs);height:var(--cs);padding:0;margin:0;border:0;background:var(--rc);box-shadow:inset 0 0 0 .5px var(--gl);cursor:pointer;-webkit-tap-highlight-color:transparent;display:grid;place-items:center}
.gc.R{border-right:2.5px solid var(--gb)}.gc.B{border-bottom:2.5px solid var(--gb)}
.gc svg{width:72%;height:72%;opacity:0;transform:scale(.4);transition:transform .25s cubic-bezier(.3,1.6,.5,1),opacity .15s}
.gc .pe{fill:var(--fl)}.gc .ce{fill:var(--fc)}
.gc.f svg{opacity:1;transform:none}
.gc.x::after{content:'✕';font:700 calc(var(--cs) * .34) Manrope,sans-serif;color:var(--gb);opacity:.55}
.gc.a::after{content:'';width:18%;height:18%;border-radius:50%;background:var(--gb);opacity:.28}
.gc.bad{background:color-mix(in srgb,#e23a3a 34%,var(--rc))}.gc.bad .pe{fill:#c21f3a}
.gc.hint{animation:gxh 1.6s}
@keyframes gxh{0%,100%{box-shadow:inset 0 0 0 .5px var(--gl)}30%,70%{box-shadow:inset 0 0 0 4px var(--gold)}}
.gz.won .gc.f svg{animation:gxb 1s ease-in-out 2}
@keyframes gxb{50%{transform:scale(1.25) rotate(25deg)}}
/* Yoʻlak */
.yl{position:relative;display:grid;grid-template-columns:repeat(var(--n,6),var(--cs,48px));border:2px solid var(--gb);border-radius:12px;background:var(--glass);touch-action:none;user-select:none;-webkit-user-select:none}
.yc{position:relative;width:var(--cs);height:var(--cs);padding:0;margin:0;border:0;background:transparent;box-shadow:inset 0 0 0 .5px var(--gl);cursor:pointer;-webkit-tap-highlight-color:transparent;display:grid;place-items:center}
.yc.on{background:color-mix(in srgb,var(--rose) 16%,transparent)}
.yc.wr{border-right:5px solid var(--gb)}.yc.wb{border-bottom:5px solid var(--gb)}
.ys{position:relative;z-index:2;display:grid;place-items:center;width:62%;height:62%;border-radius:50%;background:var(--hd);color:var(--bg1);font:700 calc(var(--cs) * .32) Manrope,sans-serif;box-shadow:0 3px 8px rgba(0,0,0,.18)}
.ylp{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
.ylp .yln{fill:none;stroke:var(--rose);stroke-width:.36;stroke-linecap:round;stroke-linejoin:round;opacity:.9}
.ylp .hd{fill:var(--rose);stroke:var(--bg1);stroke-width:.05}
.yl.won .yln{stroke:var(--gold);transition:stroke .6s}
/* Toʻrtlik */
.tk{width:min(100%,560px)}
.tk-s{display:grid;gap:8px;margin-bottom:8px}
.tk-r{border-radius:16px;padding:10px 12px;text-align:center;animation:gxr .45s cubic-bezier(.2,.9,.3,1.2)}.tk-r b{display:block;font:700 15px Manrope,sans-serif;text-transform:uppercase;letter-spacing:.04em}.tk-r span{font:500 14px/1.35 Manrope,sans-serif}
.tk-r.c0{background:#f6e3a6;color:#4b3a10}.tk-r.c1{background:#f8c3d3;color:#5a1730}.tk-r.c2{background:#cfd7f6;color:#232f63}.tk-r.c3{background:#cfe9cf;color:#1f4a28}
.tk-g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.tk-w{min-height:64px;padding:6px 4px;border-radius:14px;border:1px solid var(--ln);background:var(--glass);color:var(--ink);font:700 14px/1.15 Manrope,sans-serif;cursor:pointer;word-break:break-word;hyphens:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .12s,background .15s}
.tk-w.long{font-size:12px}.tk-w:active{transform:scale(.94)}
.tk-w.on{background:var(--hd);color:var(--bg1);border-color:var(--hd)}
.tk-w.shk{animation:gxs .4s}
@keyframes gxs{20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
@keyframes gxr{from{transform:scale(.9);opacity:0}}
.tk-m{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:12px;font:600 13px Manrope,sans-serif;color:var(--mut)}.tk-m i{width:11px;height:11px;border-radius:50%;background:var(--rose)}.tk-m i.u{background:transparent;box-shadow:inset 0 0 0 1.5px var(--ln)}
/* Yashirin rasm */
.ng{display:grid;grid-template-columns:calc(var(--cs) * var(--rcn) * .62 + 6px) repeat(var(--w),var(--cs));grid-template-rows:calc(var(--cs) * var(--ccn) * .66 + 6px) repeat(var(--h),var(--cs));touch-action:none;user-select:none;-webkit-user-select:none}
.ng-cc{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding-bottom:4px;font:700 calc(var(--cs) * .44)/1.18 Manrope,sans-serif;color:var(--hd);border-radius:8px 8px 0 0}
.ng-rc{display:flex;justify-content:flex-end;align-items:center;gap:calc(var(--cs) * .2);padding-right:6px;font:700 calc(var(--cs) * .44)/1 Manrope,sans-serif;color:var(--hd);border-radius:8px 0 0 8px}
.ng-cc,.ng-rc{background:color-mix(in srgb,var(--rose) 8%,transparent)}
.ng-cc.ok,.ng-rc.ok{color:var(--mut);opacity:.45}
.nc{width:var(--cs);height:var(--cs);padding:0;margin:0;border:0;background:var(--glass);box-shadow:inset 0 0 0 .5px var(--gl);cursor:pointer;-webkit-tap-highlight-color:transparent;display:grid;place-items:center}
.nc.v5{box-shadow:inset 0 0 0 .5px var(--gl),inset -2px 0 0 var(--gb)}.nc.h5{box-shadow:inset 0 0 0 .5px var(--gl),inset 0 -2px 0 var(--gb)}.nc.v5.h5{box-shadow:inset 0 0 0 .5px var(--gl),inset -2px 0 0 var(--gb),inset 0 -2px 0 var(--gb)}
.nc.f{background:var(--hd)}
.nc.x::after{content:'✕';font:700 calc(var(--cs) * .42) Manrope,sans-serif;color:var(--mut);opacity:.75}
.nc.err{box-shadow:inset 0 0 0 3px #e23a3a!important}
.nc.hint{animation:gxh 1.5s}
.ng.won .nc.f{background:var(--pc);transition:background .8s}.ng.won .nc.x::after{opacity:0}
.ng-pic{display:grid;grid-template-columns:repeat(var(--w),1fr);width:120px;margin:0 auto 10px;gap:1px}.ng-pic i{aspect-ratio:1;background:color-mix(in srgb,var(--ink) 6%,transparent);border-radius:2px}.ng-pic i.f{background:var(--pc)}
@media(orientation:landscape) and (max-height:520px){
.gx-in{max-width:none;display:grid;grid-template-columns:minmax(230px,320px) 1fr;grid-template-rows:auto auto auto 1fr auto;column-gap:18px;padding-top:calc(env(safe-area-inset-top,0px) + 8px)}
.gx-top,.gx-lv,.gx-st,.gx-msg,.gx-ct{grid-column:1}.gx-lv{flex-wrap:wrap;justify-content:flex-start}.gx-msg{align-self:end}
.gx-bd{grid-column:2;grid-row:1/-1}.tk-w{min-height:46px}.tk-r{padding:6px 10px}.tk-m{margin-top:6px}}
@media(prefers-reduced-motion:reduce){.gx *{animation:none!important;transition:none!important}}
`;
    const s = document.createElement('style'); s.id = 'gx-css'; s.textContent = css; document.head.append(s);
  }
})();
