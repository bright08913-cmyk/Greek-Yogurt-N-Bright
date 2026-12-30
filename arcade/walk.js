/* ---- Walk: the stamp card on the first page ----
   The little chef walks along stepping stones to the bowl with the free scoop: one stone for every cup the shop has confirmed.
   Walk.html(st, full, text)  the card          Walk.mount()  after the page is drawn: paints it, he breathes, and hops on when there are new cups since the last look
   Everything is drawn on the same 2 px grid as the rest of the app. */
const Walk = (() => {
  const BEAR = ['......#####.......', '....##wwwww##.....', '...#wwwwwwwww#....', '..#wwwwwwwwwwl#...', '..#wwwwwwwwwll#...', '...#wwlwwwlwl#....', '...#pppyypppP#....', '.###pppppppPP###..', '#cee#ccccccd#eed#.', '#ce#cccccccccd#d#.', '.##cckccccckcd##..', '.#cbckccccckcbd#..', '.#ccccckkkccccd#..', '..#ccccckccccd#...', '...##cccccccd##...', '....#rrrrrrR#.....', '...#WWWrRWWWS#....', '..#cWWWWWWWSSd#...', '..#cWWyWWyWSSd#...', '...#WWWWWWWSS#....'], FEET = ['...#cccd#cccd#....', '...####...####....'], AIR = ['..#cccd#.#cccd#...', '..####....####....'];
  const PAL = { '#': '#3A1F4E', w: '#FFFFFF', l: '#CFD3F5', p: '#FF4F93', P: '#D8206A', y: '#FFD23F', c: '#FFF3E0', d: '#EFC9AE', e: '#FF9DB0', k: '#3A1F4E', b: '#FFB3C1', r: '#F5357F', R: '#B0145A', W: '#FFFFFF', S: '#CFD3F5' };
  const H = 38, GY = 22, SY = 30, X0 = 12, px = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }, spr = (g, rows, x, y, pal) => rows.forEach((r, j) => [...r].forEach((k, i) => { const c = (pal || PAL)[k]; if (c) px(g, c, x + i, y + j); }));
  const ell = (g, cx, cy, rx, ry, c) => { for (let y = -ry; y <= ry; y++){ const w = Math.floor((rx + .3) * Math.sqrt(Math.max(0, 1 - (y / (ry + .3)) ** 2))); px(g, c, cx - w, cy + y, 2 * w + 1); } };
  function stone(g, cx, cy, on){ ell(g, cx, cy + 1, 4, 2, INK); ell(g, cx, cy, 4, 2, INK); const [a, b] = on === 2 ? ['#FF4F93', '#C21D66'] : on === 1 ? ['#FFD3E5', '#F08DB8'] : ['#FFFFFF', '#CDB6E0'];
    ell(g, cx, cy + 1, 3, 1, b); px(g, b, cx - 2, cy + 2, 5); ell(g, cx, cy, 3, 1, a); px(g, a, cx - 1, cy - 1, 3); if (on === 2){ px(g, '#FFB9D5', cx - 2, cy - 1, 2); px(g, '#FFFFFF', cx - 1, cy, 3); } if (on === 1) px(g, '#FF7FB4', cx - 1, cy, 3); }
  // the prize: a bowl with one big round scoop
  let gift = null; const giftPic = () => gift || (gift = (() => { const W = 30, h0 = 26, c = document.createElement('canvas'); c.width = W; c.height = h0; const g = c.getContext('2d'), put = (x, y, k) => { if (x >= 0 && y >= 0 && x < W && y < h0) px(g, k, x, y); };
    const ball = (cx, cy, r, f) => { for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++){ const q = Math.hypot(x, y); if (q <= r + .3) put(cx + x, cy + y, f(x, y)); else if (q <= r + 1.2) put(cx + x, cy + y, INK); } };
    ball(6, 12, 4, (x, y) => x + y < -3 ? '#9DB1FF' : x + y > 3 ? '#2F47B8' : '#4C6BEB'); ball(23, 12, 4, (x, y) => x + y < -3 ? '#DCFFA3' : x + y > 3 ? '#6FA821' : '#A8E04A'); ball(14, 9, 8, (x, y) => x * .7 + y > 7 ? '#B9C1F2' : x * .7 + y > 4.4 ? '#DDE1FB' : '#FFFFFF');
    for (let y = 14; y < 25; y++){ const u = (y - 14) / 10, w = 13 - Math.round(u * u * 5.5); for (let x = -w; x <= w; x++) put(14 + x, y, y === 14 || Math.abs(x) === w || y === 24 ? INK : y >= 18 && y <= 20 && (((14 + x) >> 1) + (y === 19 ? 1 : 0)) % 2 ? '#FF5C98' : x > w - 4 ? '#D3D8F7' : '#FFFFFF'); }
    return c; })());
  // where everything stands on a picture W wide; more places than fit = fewer stones, filled in proportion
  function plan(W, st){ const xp = W - 22, a = X0 + 14, z = xp - 23, n = Math.max(0, st.g - 1), m = Math.min(n, Math.max(1, Math.floor((z - a) / 10) + 1)) * (n ? 1 : 0), at = i => m < 2 ? (a + z) / 2 : a + (z - a) * i / (m - 1), part = k => k >= n ? m : Math.floor(k * m / n);
    return { xp, m, stone: i => Math.round(at(i)), lit: part(st.k), wait: part(Math.min(n, st.k + st.pend)), bear: k => Math.round(k <= 0 ? X0 : k >= st.g ? xp - 24 : m === n ? at(k - 1) : a + (z - a) * (n < 2 ? .5 : (k - 1) / (n - 1))) }; }
  function backdrop(W, st, p){ const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), X = xmas(), sky = X ? ['#8AD6EF', '#A4E2F6'] : ['#7FD9FF', '#97E1FF'], hill = X ? ['#FFFFFF', '#D8EFF9'] : ['#D9FFE9', '#8FE8BE'], floor = X ? ['#FFFFFF', '#E3F2F7', '#F2FAFC'] : ['#FFE9F3', '#FFB4D2', '#FFC9DF'];
    for (let y = 0; y < GY; y++) for (let x = 0; x < W; x++) px(g, sky[((Math.atan2(y - 18, x - p.xp) / 6.2832 + 1) * 18) % 1 < .5 ? 0 : 1], x, y);
    for (let x = 0; x < W; x++){ const h = Math.round(3 + 2.2 * Math.sin(x * .09 + 1) + 1.6 * Math.sin(x * .037)); px(g, hill[1], x, GY - h, 1, h); px(g, hill[0], x, GY - h, 1, 1); }
    [[.24, 6], [.5, 3], [.7, 8]].forEach(([u, y]) => { const x = Math.round(W * u); px(g, '#FFFFFF', x, y + 2, 13, 3); px(g, '#FFFFFF', x + 3, y, 6, 3); px(g, '#DDF5FF', x, y + 4, 13); });
    for (let y = GY; y < H; y++) for (let x = 0; x < W; x += y < GY + 2 ? W : 1) px(g, y === GY ? INK : y === GY + 1 ? floor[0] : floor[((x >> 2) + ((y - GY) >> 2)) & 1 ? 1 : 2], x, y, y < GY + 2 ? W : 1);
    for (let i = 0; i < p.m; i++) stone(g, p.stone(i), SY, i < p.lit ? 2 : i < p.wait ? 1 : 0); return c; }
  function prize(g, x, full, turn){ const y = 19, R = 17; for (let j = -R; j <= 2; j++) for (let i = -R; i <= R; i++){ const q = Math.hypot(i, j); if (q > R + .3) continue; if (q < 13) px(g, '#FFF6C2', x + i, y + j); else if (((Math.atan2(j, i) / 6.2832 + 1) * 14 + turn) % 1 < .5) px(g, full ? '#FFD23F' : '#FFE480', x + i, y + j); }
    ell(g, x, y + 13, 15, 3, INK); ell(g, x, y + 12, 14, 3, '#E8860C'); ell(g, x, y + 11, 14, 3, '#FFD23F'); const c = giftPic(); g.drawImage(c, x - 15, y + 13 - c.height); }

  let cur = null, gen = 0;
  const html = (st, full, text) => { cur = Object.assign({ full }, st); return `<button class="stamp walk${full ? ' full' : ''}" onclick="openStamps()" aria-label="บัตรสะสม ${st.k} จาก ${st.g}"><canvas class="walk-cv" aria-hidden="true"></canvas><span class="walk-t"><span>${text}</span><em class="walk-n">${full && st.k < st.g ? '<small>ใบใหม่</small>' : ''}<b>${st.k}</b>/${st.g}</em></span></button>`; };
  function mount(){
    const cv = document.querySelector('.walk-cv'), st = cur, me = ++gen; if (!cv || !st) return; const W = Math.round((cv.parentElement.clientWidth + 6) / 2); if (W < 90) return; cv.width = W; cv.height = H; cv.style.width = W * 2 + 'px';
    const g = cv.getContext('2d'), p = plan(W, st), bg = backdrop(W, st, p), seen = load('greek_walk'), from = seen !== null && seen < st.n && !REDUCE ? Math.max(0, st.k - (st.n - seen)) : st.k; if (from === st.k) save('greek_walk', st.n);
    let k = from, hop = -1, wait = from < st.k ? .7 : 0, t = 0, last = performance.now();
    const draw = () => { g.drawImage(bg, 0, 0); prize(g, p.xp, st.full, REDUCE ? 0 : Math.floor(t * 2.5) * .25); let x = p.bear(k), up = 0, air = false; if (hop >= 0){ const v = Math.min(1, hop / .34); x += (p.bear(k + 1) - x) * v; up = Math.sin(v * Math.PI) * 8; air = v > .08 && v < .92; } else { const b = t % 1.1; up = REDUCE ? 0 : st.k >= st.g ? Math.max(0, Math.sin(b / 1.1 * Math.PI * 2)) * 3 : 0; air = up > 1; }
      x = Math.round(x); up = Math.round(up); if (!k || air) ell(g, x, SY + 1, air ? 4 : 6, air ? 1 : 2, 'rgba(58,31,78,.24)'); const low = !air && !REDUCE && t % 1.1 > .55 ? 1 : 0, blink = t % 3.7 > 3.55; spr(g, BEAR, x - 8, SY - 20 - up + low, blink ? Object.assign({}, PAL, { k: '#C9A48E' }) : null); spr(g, air ? AIR : FEET, x - 8, SY - up); };
    draw(); if (REDUCE) return;
    (function loop(){ if (me !== gen || !cv.isConnected) return; const n = performance.now(), dt = Math.min(.15, (n - last) / 1000); last = n; const r = cv.getBoundingClientRect(), on = !document.hidden && !sheetOpen && !document.getElementById('gate') && r.bottom > 0 && r.top < innerHeight;
      if (on){ t += dt; if (k < st.k){ if (wait > 0) wait -= dt; else { if (hop < 0) hop = 0; hop += dt; if (hop >= .34){ k++; hop = k < st.k ? 0 : -1; if (k >= st.k) save('greek_walk', st.n); } } } draw(); } setTimeout(loop, on ? hop >= 0 ? 33 : 110 : 400); })(); }
  let rs = 0; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { const cv = document.querySelector('.walk-cv'); if (cv && Math.abs(cv.parentElement.clientWidth + 6 - cv.width * 2) > 2) mount(); }, 160); });
  return { html, mount };
})();
