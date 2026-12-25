/* ---------- 32-bit look: window frames, sprites, the turntable stage, and the island behind it ---------- */
const REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ---- Skin: every window / button / chip is one bevelled 9-slice picture drawn here (smooth corners, high-colour edges) ---- */
const Skin = (() => {
  const rgb = h => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255, h.length > 7 ? parseInt(h.slice(7), 16) : 255]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // m = slice, r = corner, ol = outline, hi/lo = bevel light/dark, a/b = face top/bottom, gloss = light upper half, sh = shadow depth (all in 2px units)
  function nine(o){
    const m = o.m, r = o.r, sh = o.sh || 0, W = 2 * m + 2, H = 2 * m + 16, Z = 3, c = document.createElement('canvas'); c.width = W * Z; c.height = H * Z;
    const g = c.getContext('2d'), bot = H - sh, P = [o.ol, o.hi, o.lo, o.a, o.b, o.sc || '#1B2A6338'].map(rgb);
    const cover = (x, y, inset, y1) => { let n = 0; const rr = Math.max(0, r - inset);
      if (x + 1 <= inset || y + 1 <= inset || x >= W - inset || y >= y1 - inset) return 0;                      // plainly outside / plainly inside: no need to sample
      if (y >= inset + rr && y + 1 <= y1 - inset - rr && x >= inset && x + 1 <= W - inset || x >= inset + rr && x + 1 <= W - inset - rr && y >= inset && y + 1 <= y1 - inset) return 1;
      for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++){ const px = x + (u + .5) / 4, py = y + (v + .5) / 4;
        if (px < inset || py < inset || px > W - inset || py > y1 - inset) continue;
        const dx = Math.max(inset + rr - px, px - (W - inset - rr), 0), dy = Math.max(inset + rr - py, py - (y1 - inset - rr), 0); if (dx * dx + dy * dy <= rr * rr + .01) n++; }
      return n / 16; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
      let col = [0, 0, 0, 0]; const over = (c2, a) => { const al = c2[3] / 255 * a; if (al <= 0) return; const A = al + col[3] * (1 - al); col = [0, 1, 2].map(i => (c2[i] * al + col[i] * col[3] * (1 - al)) / A).concat(A); };
      if (sh) over(P[5], y >= sh ? cover(x, y - sh, 0, bot) : 0);
      over(P[0], cover(x, y, 0, bot));
      const t = Math.max(0, Math.min(1, (y - m) / 15)), face = mix(P[3], P[4], t);
      if (o.gloss && t < .5) for (let i = 0; i < 3; i++) face[i] = face[i] + (255 - face[i]) * o.gloss;
      const top = y < m, edge = mix(P[1], P[2], y >= bot - m ? 1 : top ? 0 : t);
      over(edge, cover(x, y, 1, bot)); over(face, cover(x, y, 2, bot - (o.lip || 0)));
      if (col[3] > 0){ g.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${col[3]})`; g.fillRect(x * Z, y * Z, Z, Z); } }
    return `url(${c.toDataURL()}) ${m * Z} fill / ${m * 2}px / 0 0 ${sh * 2}px`; }
  function apply(theme){
    const X = theme === 'xmas', T = X
      ? { ol: '#16402F', line: '#1F5B43', cta: ['#FF7A78', '#F2464B', '#C81F31', '#7C0F20', '#A3142A'], on: ['#FFF3EF', '#FFDAD4', '#C81F31'], hud: ['#1F6B4C', '#0C2E25', '#0B241C', '#D9F5E8', '#74B79B', '#0B241C60'], shade: '#C9DDD6', soft: ['#FFFFFF', '#DDEDE6', '#A9CBBD', '#93B8AA', '#D9E9E3'] }
      : { ol: '#24366F', line: '#3A5AA8', cta: ['#FF9CC6', '#F4568F', '#D32368', '#6E0F3C', '#A81450'], on: ['#FFF4F9', '#FFD9E8', '#D32368'], hud: ['#3560C8', '#142560', '#0C1640', '#DCE9FF', '#8FB0EA', '#0C164060'], shade: '#C4D3EE', soft: ['#FFFFFF', '#DAE6FA', '#A9BFE6', '#9DB2DA', '#DCE6F7'] };
    const F = {
      panel: { m: 7, r: 5, ol: T.ol, hi: '#FFFFFF', lo: T.shade, a: '#FFFFFF', b: '#F3F7FE', sh: 3 },
      need: { m: 7, r: 5, ol: T.on[2], hi: '#FFFFFF', lo: '#FFC3DA', a: '#FFFFFF', b: '#FFF5F9', sh: 3, sc: T.on[2] + '40' },
      warm: { m: 7, r: 5, ol: '#8A5A12', hi: '#FFFFFF', lo: '#F0C766', a: '#FFF9E4', b: '#FFEDB8', sh: 3 },
      armed: { m: 7, r: 5, ol: '#9A5F06', hi: '#FFD452', lo: '#FFB92E', a: '#FFFCEF', b: '#FFF0C2', sh: 3, sc: '#9A5F0660' },
      rose: { m: 7, r: 5, ol: T.on[2], hi: '#FFFFFF', lo: '#FFB1CE', a: '#FFF6FA', b: '#FFE2EE', sh: 3 },
      hud: { m: 7, r: 5, ol: T.hud[2], hi: T.hud[3], lo: T.hud[4], a: T.hud[0], b: T.hud[1], sh: 3, sc: T.hud[5] },
      cta: { m: 8, r: 6, ol: T.cta[3], hi: T.cta[0], lo: T.cta[4], a: T.cta[1], b: T.cta[2], gloss: .13, lip: 2, sh: 3, sc: T.cta[3] + '55' },
      ctaD: { m: 8, r: 6, ol: T.cta[3], hi: T.cta[4], lo: T.cta[4], a: T.cta[2], b: T.cta[2], sh: 1, sc: T.cta[3] + '55' },
      gold: { m: 8, r: 6, ol: '#7A4A08', hi: '#FFF6CF', lo: '#C98412', a: '#FFDF7A', b: '#FFB92E', gloss: .22, lip: 2, sh: 3 },
      soft: { m: 8, r: 6, ol: T.ol, hi: '#FFFFFF', lo: T.soft[2], a: T.soft[0], b: T.soft[1], lip: 2, sh: 3 },
      softD: { m: 8, r: 6, ol: T.ol, hi: '#C3D3EE', lo: '#C3D3EE', a: T.soft[1], b: T.soft[1], sh: 1 },
      off: { m: 8, r: 6, ol: '#8A97B8', hi: '#F2F5FB', lo: '#B7C2DA', a: '#DFE5F1', b: '#CBD4E6', lip: 2, sh: 2, sc: '#1B2A6322' },
      opt: { m: 6, r: 4, ol: T.soft[3], hi: '#FFFFFF', lo: T.soft[4], a: '#FFFFFF', b: '#F4F8FE', sh: 1, sc: '#1B2A6320' },
      optOn: { m: 6, r: 4, ol: T.on[2], hi: '#FFFFFF', lo: '#FFA9C9', a: T.on[0], b: T.on[1], sh: 1, sc: T.on[2] + '40' },
      optX: { m: 6, r: 4, ol: '#C9D3E6', hi: '#F6F8FC', lo: '#E4EAF4', a: '#F1F4FA', b: '#EBEFF7' },
      field: { m: 6, r: 4, ol: '#7F97C9', hi: '#D3DFF3', lo: '#FFFFFF', a: '#F8FBFF', b: '#FFFFFF' },
      fieldOn: { m: 6, r: 4, ol: T.on[2], hi: '#FFD0E2', lo: '#FFFFFF', a: '#FFFFFF', b: '#FFFFFF' },
      tag: { m: 4, r: 3, ol: T.ol, hi: '#FFFFFF', lo: '#DDE7F8', a: '#FFFFFF', b: '#EEF4FD' },
      tagGold: { m: 4, r: 3, ol: '#7A4A08', hi: '#FFF6CF', lo: '#E5A92C', a: '#FFE48A', b: '#FFC53D' },
      tagRed: { m: 4, r: 3, ol: '#6E0F24', hi: '#FF9DA8', lo: '#A8182F', a: '#EE4256', b: '#CC2140' },
      tagPink: { m: 4, r: 3, ol: T.cta[3], hi: T.cta[0], lo: T.cta[4], a: T.cta[1], b: T.cta[2] },
      tagMint: { m: 4, r: 3, ol: '#1C6B45', hi: '#FFFFFF', lo: '#A6E0BF', a: '#E6F9EE', b: '#C9F0D9' },
      tagSky: { m: 4, r: 3, ol: '#2B66A8', hi: '#FFFFFF', lo: '#B5D6F6', a: '#EDF6FF', b: '#D4E8FC' },
      slot: { m: 6, r: 5, ol: '#A9BBDD', hi: '#C3D1EA', lo: '#FFFFFF', a: '#DFE8F6', b: '#EDF3FC' },
      slotOn: { m: 6, r: 5, ol: '#A66C10', hi: '#FFFFFF', lo: '#FFD978', a: '#FFFBE8', b: '#FFEFBE' },
      track: { m: 7, r: 7, ol: '#7F93BD', hi: '#A9BADB', lo: '#EEF3FB', a: '#C3D0E8', b: '#D6E0F2' },
      trackOn: { m: 7, r: 7, ol: T.cta[3], hi: T.cta[4], lo: T.cta[0], a: T.cta[2], b: T.cta[1] },
      gauge: { m: 4, r: 4, ol: T.hud[2], hi: T.hud[2], lo: X ? '#4C8A70' : '#4F6FB8', a: X ? '#0D2A21' : '#101C4C', b: X ? '#1B4A3A' : '#22357A' } };
    const st = document.documentElement.style; Object.keys(F).forEach(k => st.setProperty('--f-' + k, nine(F[k])));
    st.setProperty('--tile1', 'url(' + tile(X ? ['#1F7F5B', '#0F4C37', '#EAF7F1'] : ['#2F6FD0', '#1B4594', '#EAF2FF'], 1) + ')'); st.setProperty('--tile2', 'url(' + tile(X ? ['#F4FAF7', '#BFD8CE', '#D3303F'] : ['#F7FAFF', '#BFD0EC', '#2F6FD0'], 0) + ')');
    if (X) st.setProperty('--snowcap', 'url(' + snowcap() + ')');
  }
  // one glazed wall tile, 28 px: bevelled edge, soft shine, an eight-point flower
  function tile(col, flip){ const N = 28, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), [A, B, D] = col.map(rgb);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const dx = x - 13.5, dy = y - 13.5, q = Math.hypot(dx, dy), a = Math.atan2(dy, dx), e = Math.min(x, y, N - 1 - x, N - 1 - y);
      let v = mix(A, B, Math.max(0, (x + y) / 54 - .25)); const pet = 5.6 + 4.2 * Math.cos(a * 4), corner = Math.hypot(Math.min(x, N - 1 - x), Math.min(y, N - 1 - y));
      if (q < pet && q > 2.2 || corner < 5.4 && corner > 3.2 || corner < 1.6) v = mix(D, A, flip ? .05 : .12);
      if (e === 0) v = mix(v, rgb('#1B2A63'), .5); else if (e === 1) v = mix(v, x + y < N ? [255, 255, 255, 255] : [20, 30, 80, 255], .3); else if (Math.abs(x - y * .6 - 3) < 2.4 && y < 17) v = mix(v, [255, 255, 255, 255], .2);
      g.fillStyle = `rgb(${v[0] | 0},${v[1] | 0},${v[2] | 0})`; g.fillRect(x, y, 1, 1); }
    return c.toDataURL(); }
  function snowcap(){ const W = 36, H = 10, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), w = x => Math.sin(x / W * 6.2832), top = x => 3 - 1.7 * w(x) - 1.1 * w(x * 3 + 5), bot = x => 6.4 + 1.5 * w(x * 2 + 3) + 1.2 * w(x * 3);
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++){ const t = top(x), b = bot(x); if (y < t - 1 || y > b + 1) continue; g.fillStyle = y < t ? '#6F92AE' : y > b ? '#6F92AEAA' : y > b - 1.4 ? '#C4DDEE' : y > b - 2.6 ? '#E6F3FB' : '#FFFFFF'; g.fillRect(x, y, 1, 1); }
    return c.toDataURL(); }
  return { apply };
})();

/* ---- a background renderer: same code as the page, running beside it so taps never wait for a picture ---- */
function makeRenderer(build){
  const jobs = {}; let w = null, id = 0;
  const here = j => setTimeout(() => j.ok(build(R32, Bowls, j.spec)), 30);
  try {
    w = new Worker(URL.createObjectURL(new Blob([`const R32=(${R32_SRC})(),Bowls=(${BOWLS_SRC})(),build=${build};onmessage=e=>{const r=build(R32,Bowls,e.data.spec);postMessage({id:e.data.id,w:r.w,h:r.h,data:r.data},[r.data.buffer])}`], { type: 'text/javascript' })));
    w.onmessage = e => { const j = jobs[e.data.id]; delete jobs[e.data.id]; if (j) j.ok(e.data); };
    w.onerror = () => { w = null; Object.keys(jobs).forEach(k => { const j = jobs[k]; delete jobs[k]; here(j); }); };
  } catch (e) { w = null; }
  return spec => new Promise(ok => { const j = { spec, ok }; if (!w) return here(j); jobs[++id] = j; w.postMessage({ id, spec }); });
}

/* ---- Art: sprites.  Small ones are drawn at once; bowls are rendered in a background worker and remembered on the phone ---- */
const Art = (() => {
  const VER = 'r32-5', urls = {}, waiting = {}, BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const toCanvas = im => { const c = document.createElement('canvas'); c.width = im.w; c.height = im.h; c.getContext('2d').putImageData(new ImageData(im.data, im.w, im.h), 0, 0); return c; };
  // spec → picture; runs in the worker (or here if workers are blocked)
  const build = (R32, Bowls, s) => { const b = Bowls.full(s.id, s.looks || []); return R32.render(Object.assign({ bowl: s.bowl || 'base', ss: 2, pitch: 27 }, b, s.syrup ? { syrup: { t: 1, c: b.syrup ? b.syrup.c : undefined } } : {}, s.o)); };
  const job = makeRenderer(build);
  // pictures survive a reload, so the second visit shows the menu at once
  const PRE = 'art:' + VER + ':';
  try { Object.keys(localStorage).forEach(k => { if (k.indexOf('art:') === 0 && k.indexOf(PRE) !== 0) localStorage.removeItem(k); }); } catch (e) {}
  const remember = (k, u) => { try { localStorage.setItem(PRE + k, u); } catch (e) { try { Object.keys(localStorage).forEach(x => { if (x.indexOf('art:') === 0) localStorage.removeItem(x); }); } catch (e2) {} } };
  const recall = k => { try { return localStorage.getItem(PRE + k); } catch (e) { return null; } };
  function want(key, spec){
    if (urls[key]) return urls[key]; const old = recall(key); if (old) return urls[key] = old;
    if (!waiting[key]){ waiting[key] = 1; job(spec).then(im => { const u = urls[key] = toCanvas(im).toDataURL(); delete waiting[key]; remember(key, u);
      document.querySelectorAll('img[data-art]').forEach(x => { if (x.dataset.art === key){ x.src = u; x.classList.add('art-in'); } }); }); }
    return BLANK; }
  const looksOf = names => (names || []).map(n => fruitLook((typeof C !== 'undefined' && C && C.fruits || []).find(f => f.name === n) || { name: n })).map(L => ({ shape: L.shape, color: L.color, skin: L.skin, inner: L.inner, seeds: L.seeds }));
  const lk = looks => looks.map(L => L.shape + L.color).join(',');
  const style = () => xmas() ? 'xmas' : 'base';
  const FRAME = { w: 144, h: 126, k: 1.95, cx: 72, cy: 59 };
  // a full bowl <img>, w css px wide (picture is 144 x 126)
  function bowlImg(id, names, w, cls, extra){ const looks = looksOf(names), o = extra || {}, key = ['b', id, lk(looks), o.syrup ? 's' : '', style()].join('|');
    return `<img class="pxi ${cls || ''}" data-art="${esc(key)}" src="${want(key, { id, looks, syrup: !!o.syrup, bowl: style(), o: FRAME })}" width="${w}" height="${Math.round(w * 126 / 144)}" alt="" aria-hidden="true" draggable="false">`; }
  // small single things, drawn on the spot
  const one = (key, w, h, make) => urls[key] || (urls[key] = toCanvas(R32.render(Object.assign({ w, h, ss: 2, pitch: 30 }, make()))).toDataURL());
  const TILT = { apple: [-.35, -.62, .16], berry: [-.3, .1, .3], banana: [-.3, .5, .2], coin: [-.32, -.12, .08], bauble: [0, -.1, .12] };
  const solo = (kind, color, L, w, h) => { const s = R32.shape(kind, color, L), t = TILT[kind] || [-.35, .38, .16], fit = { apple: 1.12, berry: 1.12, biscuit: 1.25 }[kind] || 1; return { k: (Math.min(w, h || w) / 2 - 1.5) / s.r * fit, cy: (h || w) / 2 + (kind === 'berry' ? 1 : 0), items: [{ s, p: [0, 0, 0], r: R32.rot(t[0], t[1], t[2]), own: true }] }; };
  const fruitURL = L => one('f|' + L.shape + L.color, 44, 44, () => solo(Bowls.kindOf(L), L.color, L, 44));
  const coinURL = () => one('coin', 30, 30, () => solo('coin', '#FFC53D', null, 30));
  const baubleURL = c => one('bau|' + c, 26, 34, () => { const o = solo('bauble', c, null, 34); o.cy = 19; o.k = 11; return o; });
  const pearlURL = () => one('pearl', 24, 24, () => ({ k: 10.6, pitch: 20, ink: [.05, .08, .2], items: [{ s: R32.shape('ball', '#F7FAFF'), p: [0, 0, 0], r: R32.rot(0, 0, 0), own: true }] }));
  const boxMat = (face, rib, glyph) => (x, y, z, mat) => { const F = R32.hex(face), B = R32.hex(rib);
    if (glyph){ const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), top = ay > .97, side = ax > .97, u = side ? -z * Math.sign(x) : x * (az > .97 ? Math.sign(z) : 1), v = top ? 9 : -y, G = ['.####.', '##..##', '....##', '...##.', '..##..', '......', '..##..'];
      if (Math.max(top ? ax : Math.abs(u), top ? az : ay) > .84) return mat(B, .3, 16, 0); const c = Math.floor((u + .54) / .18), r = Math.floor((v + .63) / .18); if (!top && G[r] && G[r][c] === '#') return mat([1, 1, 1], .4, 20, 0); return mat(F, .35, 18, .1); }
    mat(Math.abs(x) < .2 || Math.abs(z) < .2 ? B : F, .25, 16, .05); };
  const BOX = { q: ['#FFB627', '#C97A0A', 1], gift: ['#E33B46', '#FFD75A', 0] };
  const boxShape = (n, dim) => R32.shape('box', '#FFFFFF', { key: 'box' + n + dim, dim, r: .08, mat: boxMat(...BOX[n]) });
  const qURL = () => one('q', 96, 96, () => ({ k: 29, pitch: 24, items: [{ s: boxShape('q', [1, 1, 1]), p: [0, 0, 0], r: R32.rot(-.55, 0, 0), own: true }] }));
  const giftURL = () => one('gift', 88, 76, () => ({ k: 25, cy: 42, pitch: 24, items: [{ s: boxShape('gift', [1.1, .85, 1.1]), p: [0, 0, 0], r: R32.rot(-.5, 0, 0), own: true }] }));
  const lidURL = () => one('lid', 96, 52, () => ({ k: 25, cy: 33, pitch: 24, items: [{ s: boxShape('gift', [1.2, .24, 1.2]), p: [0, 0, 0], r: R32.rot(-.5, 0, 0), own: true },
    ...[-1, 1].map(d => ({ s: R32.shape('ball', '#FFD75A'), z: .34, p: [d * .3, .5, 0], r: R32.rot(0, 0, 0), own: true })), { s: R32.shape('ball', '#F2B52E'), z: .2, p: [0, .42, .2], r: R32.rot(0, 0, 0), own: true }] }));
  const star3 = on => one('star' + on, 40, 40, () => { const s = R32.shape('star', on ? '#FFCF4A' : '#C3CCE0'); return { k: 17, pitch: 12, items: [{ s, p: [0, 0, 0], r: R32.rot(-.25, 0, 0), own: true }] }; });
  return { bowlImg, fruitURL, coinURL, baubleURL, pearlURL, qURL, giftURL, lidURL, starURL: star3, job, toCanvas, looksOf, style, lk, FRAME, BLANK };
})();
R32.SHAPES.star = c => ({ r: 1.15, f: (x, y, z) => { const a = Math.atan2(x, y), q = Math.hypot(x, y), n = Math.PI / 5, b = Math.abs(((a % (2 * n)) + 3 * n) % (2 * n) - n), px = q * Math.cos(n - b), py = q * Math.sin(n - b);
  const ax = 1, ix = .5; const cx = ix * Math.cos(n), cy = ix * Math.sin(n), ex = cx - ax, ey = cy, d = ((px - ax) * ey - py * ex) / Math.hypot(ex, ey); return Math.max(d, Math.abs(z) - .34 * (1 - q * .72)) * .7; }, m: () => R32.mat(c, 1, 30, .15) });

/* ---- the island: day, sunset or night by the clock in Bangkok (Christmas has its own night) ---- */
function sceneTime(){
  if (xmas()) return 'xmas';
  const q = (IS_GAS || API_URL) ? '' : (new URLSearchParams(location.search).get('time') || load('uat_time') || ''); if (/^(day|sunset|night)$/.test(q)) return q;
  const h = nowMinBKK() / 60; return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 19 ? 'sunset' : 'night'; }
const sceneLight = () => ({ xmas: 'night' })[sceneTime()] || sceneTime();
const IMG = window.IMG_BASE || 'img/';
const sceneHTML = () => { const t = sceneTime(); return `<div class="sc-in" data-t="${t}" aria-hidden="true">${['back', 'cloud', 'mid', 'front'].map(k => `<i class="sc-l sc-${k}" style="background-image:url(${IMG}${t}-${k}.webp)"></i>`).join('')}</div>`; };

/* ---- Show: the featured bowl on the home page, turning slowly.  36 pictures are rendered in the background once, then just played ---- */
const Show = (() => {
  const N = 36, FPS = 7, O = { w: 116, h: 102, k: 1.5, cx: 58, cy: 50, ss: 2 }, sets = {}; let cv = null, set = null, i = 0, timer = 0;
  const draw = () => { if (!cv || !set || !set[i]) return; const g = cv.getContext('2d'); g.clearRect(0, 0, O.w, O.h); g.drawImage(set[i], 0, 0); };
  function tick(){ clearTimeout(timer); if (!cv || !cv.isConnected) return; timer = setTimeout(tick, 1000 / FPS);
    if (REDUCE || document.hidden || sheetOpen || scrollY > 320 || !set.full) return; i = (i + 1) % N; draw(); }
  function start(canvas, id, names){ cv = canvas; if (!cv) return; cv.width = O.w; cv.height = O.h;
    const looks = Art.looksOf(names), key = [id, Art.lk(looks), Art.style(), sceneLight()].join('|');
    if (!sets[key]){ const s = sets[key] = []; let k = 0; const next = () => { if (sheetOpen || document.hidden && k){ setTimeout(next, 500); return; } if (k >= N || REDUCE && k > 0){ s.full = !REDUCE; return; } const n = k++;
        Art.job({ id, looks, bowl: Art.style(), o: Object.assign({ turn: n / N * Math.PI * 2, light: sceneLight() }, O) }).then(im => { s[n] = Art.toCanvas(im); if (n === 0 && set === s) draw(); setTimeout(next, n ? 0 : 900); }); }; next(); }
    if (set !== sets[key]) i = 0; set = sets[key]; draw(); tick(); }
  return { start };
})();

/* ---- Stage: the big bowl on the item page.  A real little 3-D scene: toppings drop in, slide over, hop out; drag to spin it ---- */
const Stage = (() => {
  const TAU = Math.PI * 2, FR = Math.PI / 2, O = { w: 150, h: 138, k: 2, cx: 75, cy: 66 };
  let cv = null, g = null, pieces = [], parts = [], turn = 0, vel = 0, homing = false, syT = 0, syOn = false, syC = '', raf = 0, last = 0, cost = 16, hq = 0, inflight = 0, again = null, gen = 0, drag = null, light = 'day', menuId = '';
  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  const now = () => performance.now();
  // one frame of the bowl from a plain description (so it can be sent to the background renderer)
  const real = (Bowls, d) => { const it = Bowls[d.f](...d.a); it.p = [it.p[0], it.p[1] + d.y, it.p[2]]; it.z = (it.z || 1) * d.z; if (d.hot) it.hot = d.hot; return it; };
  const job = makeRenderer(new Function('R32', 'Bowls', 's', `const real=${real},b=Bowls.base(s.id,true);return R32.render(Object.assign({},s.o,{dish:b.dish,items:b.items.concat(s.pieces.map(d=>real(Bowls,d))),syrup:b.syrup||s.syrup}))`));
  /* what should be in the bowl for this order: key, look, spot (angle, distance, height) */
  function wanted(){
    const m = menuOf(draft.menuId), on = kind => addonsFor(m).some(a => addonKind(a) === kind && draft.addons[a.id]), out = [], id = m.id;
    const pcs = m.sizes && m.sizes.length ? piecesOf(m) : 0;
    for (let k = 0; k < (pcs >= 4 ? 4 : pcs ? 2 : 0); k++) out.push({ key: 'san' + k, kind: 'san', k, order: [2, 3, 0, 1].indexOf(k) });
    const sc = Math.min(5, scoopCount()); for (let k = 0; k < sc; k++) out.push({ key: 'sc' + k, kind: 'scoop', k, order: 0 });
    const names = draft.fruits.slice(), groups = names.map(n => ({ n, L: Art.looksOf([n])[0] }));
    if (on('banana')) groups.push({ n: '~bn', L: { shape: 'banana', color: '#FCEDB8' } });
    const extra = on('xfruit') ? (names.length ? names : availFruits().slice(0, 3).map(f => f.name)) : [];
    if (extra.length && !names.length) extra.forEach(n => groups.push({ n: 'x' + n, L: Art.looksOf([n])[0], only: 1 }));
    const wide = !(id === 'BIS' || id === 'ORE'), from = pcs ? 0 : wide ? -.55 : .1, to = pcs ? 0 : wide ? Math.PI + .55 : Math.PI + .5, step = (to - from) / Math.max(1, groups.length);
    groups.forEach((gr, i) => { const add = (j, a, r, o) => out.push(Object.assign({ key: gr.n + ':' + j, kind: 'fruit', L: gr.L, a, r, order: j }, o));
      if (pcs || (m.sizes && m.sizes.length)){ const A = [Math.PI, 0, FR - .2, FR + .35][i % 4]; add(0, A, 27.5, {}); if (pcs < 4) add(1, A + (i % 2 ? -.62 : .62), 24, { spin: .5 }); else add(1, i % 2 ? FR - .28 : FR + .22, 28.5, { spin: .5 }); return; }
      const c = from + step * (i + .5), w = Math.min(.42, step * .3);
      add(0, c - w, 21.5, {}); add(1, c + w, 22.5, { side: -1, spin: .5 }); add(2, c, 14.8, { up: 3, tilt: -.15, spin: 1 });
      if (groups.length === 1){ add(3, c - w * 2.2, 22, { spin: .3 }); add(4, c + w * 2.2, 22.5, { spin: .9 }); }
      if (extra.indexOf(gr.n) >= 0) [[-.5, 28.2, 0], [.5, 27.6, .6], [0, 25.5, 1.2]].forEach((e, j) => add('x' + j, c + e[0] * w * 1.6, e[1] - (j === 2 ? 4.5 : 0), { spin: e[2], up: j === 2 ? 5.2 : 1.4, z: .92, x: 1 })); });
    return out; }
  const SC = [[-12.5, -5, 5], [12.5, -4, 5], [-6, -5, 15.5], [6.5, -5, 15.5], [0, -6, 24]];
  function solid(p, t){           // piece → its description at this moment
    const d = { y: 0, z: 1 }; if (p.kind === 'san'){ d.f = 'sandwich'; d.a = [p.k]; } else if (p.kind === 'scoop'){ const s = SC[p.k]; d.f = 'scoop'; d.a = [s[0], s[1], s[2], 9, p.k * 1.7]; }
    else { d.f = 'lie'; d.a = [p.L, p.ca, p.cr, { side: p.side, spin: p.spin, up: p.cup, tilt: p.tilt, z: p.z }]; }
    if (p.out){ const u = (t - p.out) / 300; d.y = 12 * Math.sin(Math.min(1, u) * 1.9); d.z = Math.max(0, 1 - Math.pow(Math.max(0, u), 1.8)); d.hot = Math.min(.8, u); }
    else if (p.t0){ const u = (t - p.t0) / 400; if (u < 0) return null; if (u < 1) d.y = 58 * (1 - u * u); else { const b = (u - 1) / .55; if (b < 1){ d.y = 3.2 * Math.sin(b * Math.PI) * (1 - b); d.z = 1 + .1 * Math.sin(b * Math.PI * 2) * (1 - b); } else p.t0 = 0; }
      if (u >= 1 && !p.hit){ p.hit = 1; splash(real(Bowls, d), p); } }
    return d; }
  const world = it => { const c = Math.cos(turn), s = Math.sin(turn), x = it.p[0] * c + it.p[2] * s, z = -it.p[0] * s + it.p[2] * c; return [x, it.p[1], z]; };
  function burst(at, cols, n, v){ if (REDUCE) return; for (let k = 0; k < n; k++){ const a = k / n * TAU + Math.random(), s = v * (.6 + Math.random() * .7); parts.push({ x: at[0], y: at[1], z: at[2], vx: Math.cos(a) * s, vy: v * (.7 + Math.random()), vz: Math.sin(a) * s, t: now(), life: 420 + Math.random() * 260, c: cols[k % cols.length], s: Math.random() < .4 ? 3 : 2 }); } }
  function splash(it, p){ burst(world({ p: [it.p[0], it.p[1] - 3, it.p[2]] }), ['#FFFFFF', '#E9F0FF'], 4, 14); if (!p.quiet) wobble(); }
  function wobble(){ if (!cv || REDUCE) return; cv.classList.remove('wob3'); void cv.offsetWidth; cv.classList.add('wob3'); }
  function hearts(){ if (REDUCE) return; for (let k = 0; k < 3; k++) parts.push({ heart: 1, x: -8 + k * 8, y: 24, z: 0, vx: (k - 1) * 5, vy: 17 + k * 3, vz: 0, g: 0, t: now() + k * 90, life: 900, c: '#FF5C98', s: 1 }); }
  // compare the bowl with the order and animate the difference
  function sync(quiet){
    if (!cv) return; const t = now(), want = wanted(), keys = {}; let d = 0, added = '';
    want.forEach(w => keys[w.key] = w);
    pieces.forEach(p => { if (!p.out && !keys[p.key]){ p.out = t; const d2 = solid(p, t); if (d2 && !quiet){ const it = real(Bowls, d2); const col = p.kind === 'fruit' ? p.L.color : p.kind === 'san' ? '#E2A661' : '#FFFFFF'; burst(world(it), [col, '#FFFFFF', col], p.kind === 'fruit' ? 6 : 9, 20); } } });
    const have = {}; pieces.forEach(p => { if (!p.out) have[p.key] = p; });
    want.sort((a, b) => (a.order || 0) - (b.order || 0)).forEach(w => { const p = have[w.key];
      if (p){ Object.assign(p, w); return; }
      const n = Object.assign({}, w, { ca: w.a, cr: w.r, cup: w.up || 0 }); if (!quiet && !REDUCE){ n.t0 = t + d++ * 75; if (!added) added = w.kind; } pieces.push(n); });
    syOn = addonsFor(menuOf(draft.menuId)).some(a => addonKind(a) === 'syrup' && draft.addons[a.id]); if (quiet) syT = syOn ? 1 : 0;
    if (added === 'fruit') setTimeout(hearts, 380); go(); return added; }
  function settle(dt){ let busy = false; const k = 1 - Math.pow(.0008, dt);
    pieces.forEach(p => { if (p.kind !== 'fruit' || p.out) return; const da = p.a - p.ca, dr = p.r - p.cr, du = (p.up || 0) - p.cup; if (Math.abs(da) + Math.abs(dr) * .05 + Math.abs(du) * .05 > .004){ p.ca += da * k; p.cr += dr * k; p.cup += du * k; busy = true; } else { p.ca = p.a; p.cr = p.r; p.cup = p.up || 0; } });
    return busy; }
  function frame(t){
    raf = 0; if (!cv || !cv.isConnected) return stop();
    if (inflight || t - last < 26){ raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(.14, (t - last) / 1000 || .03); last = t; let busy = settle(dt);
    if (homing){ const d = -turn; turn += d * (1 - Math.pow(.035, dt)); if (Math.abs(d) < .01){ turn = 0; homing = false; } busy = true; }
    else if (!drag && Math.abs(vel) > .02){ turn += vel * dt; vel *= Math.pow(.12, dt); busy = true; }
    if (drag) busy = true;
    if (syOn && syT < 1){ syT = Math.min(1, syT + dt / .75); busy = true; } else if (!syOn && syT > 0){ syT = Math.max(0, syT - dt / .25); busy = true; }
    const T = now(); pieces = pieces.filter(p => !(p.out && T - p.out > 300)); if (pieces.some(p => p.out || p.t0)) busy = true;
    parts = parts.filter(p => T - p.t < p.life); if (parts.length) busy = true;
    paint(T, busy);
    if (busy){ hq = 0; raf = requestAnimationFrame(frame); } else if (!hq){ hq = 1; const g0 = gen; setTimeout(() => { if (hq && cv && !raf && g0 === gen) paint(now(), false); }, cost > 45 ? 1200 : 220); } }
  // ask for a frame; it is drawn when the renderer hands it back.  Never more than one on its way.
  function paint(T, fast){
    if (inflight){ again = fast; return; }
    const mine = ++inflight && gen, t0 = now(), spec = { id: menuId, pieces: pieces.map(p => solid(p, T)).filter(Boolean), syrup: syT > 0 ? { t: syT, c: syC } : null, o: Object.assign({}, O, { bowl: Art.style(), turn, light, pitch: 27, ss: fast ? 1 : 2, fast }) };
    job(spec).then(im => { inflight = 0; if (fast) cost = cost * .7 + (now() - t0) * .3; if (mine !== gen || !cv){ if (cv) go(); return; }
      g.putImageData(new ImageData(im.data, O.w, O.h), 0, 0); sparkle(now()); if (again !== null){ const f = again; again = null; if (!raf) paint(now(), f); } }); }
  function sparkle(T){
    const P = 27 * Math.PI / 180, sP = Math.sin(P), cP = Math.cos(P);
    parts.forEach(p => { const u = (T - p.t) / 1000; if (u < 0) return; const y = p.y + p.vy * u - (p.g === undefined ? 34 : p.g) * u * u, x = p.x + p.vx * u, z = p.z + p.vz * u, sx = Math.round(O.cx + x * O.k), sy2 = Math.round(O.cy + (z * sP - y * cP) * O.k), f = 1 - (T - p.t) / p.life;
      g.globalAlpha = Math.min(1, f * 2); g.fillStyle = p.c;
      if (p.heart) HEART.forEach((r, j) => [...r].forEach((c, i) => { if (c === '#'){ g.fillStyle = i < 3 && j < 2 ? '#FFC2DA' : p.c; g.fillRect(sx + i - 3, sy2 + j - 3, 1, 1); } }));
      else g.fillRect(sx, sy2, f > .5 ? p.s : p.s - 1, f > .5 ? p.s : p.s - 1); });
    g.globalAlpha = 1; }
  const go = () => { hq = 0; if (!raf && cv){ last = now() - 32; raf = requestAnimationFrame(frame); } };
  function stop(){ if (raf) cancelAnimationFrame(raf); raf = 0; cv = null; }
  function open(canvas, m){
    stop(); cv = canvas; g = cv.getContext('2d'); cv.width = O.w; cv.height = O.h; pieces = []; parts = []; drag = null; vel = 0; light = sceneLight(); menuId = m.id; syC = undefined; cost = 16;
    gen++; again = null; turn = REDUCE ? 0 : -2.6; homing = !REDUCE; sync(true); paint(now(), true);
    const box = cv.parentElement; let px = 0, pt = 0;
    box.onpointerdown = e => { if (e.target.closest('button')) return; drag = { id: e.pointerId }; homing = false; vel = 0; px = e.clientX; pt = now(); try { box.setPointerCapture(e.pointerId); } catch (x) {} go(); };
    box.onpointermove = e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - px, t = now(), dt = Math.max(8, t - pt) / 1000; if (!dx) return; px = e.clientX; pt = t; turn += dx * .013; vel = vel * .5 + dx * .013 / dt * .5; box.classList.add('spun'); go(); };
    box.onpointerup = box.onpointercancel = () => { if (!drag) return; drag = null; vel = now() - pt > 90 ? 0 : Math.max(-9, Math.min(9, vel)); go(); };
  }
  function pop(txt){ if (!cv) return; const e = document.createElement('div'); e.className = 'pop3'; e.textContent = txt; cv.parentElement.appendChild(e); setTimeout(() => e.remove(), 1000); }
  return { open, sync, stop, pop, wobble, hearts, state: () => ({ pieces: pieces.length, turn, cost, busy: !!raf, syT }) };
})();
