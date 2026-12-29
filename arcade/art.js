/* ---------- arcade look: pixel frames, sprites, the attract-mode backdrop, the title lettering and the item stage ---------- */
const REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const INK = '#3A1F4E';
const mixHex = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

/* ---- Skin: every window / button / chip is one flat pixel frame (9-slice), drawn here ---- */
const Skin = (() => {
  // u = pixel size in css px, m = slice, r = corner steps, ol = outline, hi = top light line, a = face, lo = lip, lip = its rows, gl = white glint, sh/sc = drop under it
  function nine(o){
    const u = o.u || 3, m = o.m || 5, r = o.r === undefined ? 2 : o.r, sh = o.sh || 0, W = 2 * m + 2, H = 2 * m + 2, Z = u * 2, bot = H - sh, c = document.createElement('canvas'); c.width = W * Z; c.height = H * Z;
    const g = c.getContext('2d'), put = (x, y, col) => { g.fillStyle = col; g.fillRect(x * Z, y * Z, Z, Z); };
    const has = (x, y, n) => { if (x < n || y < n || x >= W - n || y >= bot - n) return false; const i = Math.min(x, W - 1 - x) - n, j = Math.min(y, bot - 1 - y) - n; return i + j >= Math.max(0, r - n); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
      if (!has(x, y, 0)){ if (sh && has(x, y - sh, 0) || sh > 1 && has(x, y - 1, 0)) put(x, y, o.sc || '#3A1F4E30'); continue; }
      if (!has(x, y, 1)){ put(x, y, o.ol); continue; }
      put(x, y, o.lip && !has(x, y + o.lip, 1) ? o.lo : o.hi && !has(x, y - 1, 1) ? o.hi : o.a); }
    if (o.gl) [[2, 2], [3, 2], [2, 3]].forEach(p => put(p[0], p[1], o.gl));
    return `url(${c.toDataURL()}) ${m * Z} fill / ${m * u}px / 0 0 ${sh * u}px`; }
  /* Night set, for browsers that repaint every page dark (Samsung Internet does, and a page can't refuse).  They turn text light and plain colours dark,
     but only dim pictures to half — and these frames are pictures: a white panel ends up mid-grey under light text.  So these colours are twice as bright as what should be seen. */
  const NIGHT = (() => { const line = '#D0A8FF', soft = '#8A70A8', face = '#584270', gold = '#A07818', goldL = '#FFD23F', pink = '#FF78B4'; return {
    panel: { ol: line, a: face, lo: '#7C5CA0' }, need: { ol: pink, a: face, lo: '#B04878' }, warm: { ol: goldL, a: '#7A5E30', lo: '#C89018' }, armed: { ol: goldL, hi: '#C8A040', a: gold, lo: '#D8A020' }, rose: { ol: pink, a: '#6A3C5C', lo: '#D84888' },
    cta: { ol: '#FFB4D4' }, ctaD: { ol: '#FFB4D4' }, ctaS: { ol: '#FFB4D4' }, gold: { ol: '#FFE48A', hi: '#D8B050', a: gold, lo: '#C07A10', gl: '#FFF0B0' }, goldS: { ol: '#FFE48A', hi: '#D8B050', a: gold, lo: '#C07A10' },
    soft: { ol: line, a: '#6C5488', lo: '#A080C8' }, softD: { ol: line, a: '#584270' }, softS: { ol: line, a: '#6C5488', lo: '#A080C8' }, softSD: { ol: line, a: '#584270' }, off: { ol: '#7A6C8C', a: '#4A4056', lo: '#5C5068' },
    opt: { ol: soft, a: '#4C3A62', lo: '#5C4676' }, optOn: { ol: goldL, a: gold, lo: '#E0A820' }, optX: { ol: '#5A4C6C', a: '#40344E' }, field: { ol: '#A888C8', hi: '#302444', a: '#3C2E50' }, fieldOn: { ol: pink, hi: '#302444', a: '#3C2E50' },
    tag: { ol: line, a: '#6C5488' }, tagGold: { ol: goldL, a: gold, lo: '#C89018' }, tagRed: { ol: '#FF9CAC' }, tagPink: { ol: '#FFB4D4' }, tagMint: { ol: '#7CF0C0', a: '#2A7C58', lo: '#3CA878' }, tagSky: { ol: '#8CD8FF', a: '#246C94', lo: '#3C94C4' },
    slot: { ol: soft, a: '#4C3A62' }, slotOn: { ol: goldL, a: gold, lo: '#E0A820' }, track: { ol: line, hi: '#3C2E50', a: '#584C6C' }, trackOn: { ol: '#7CF0C0', hi: '#1FA874', a: '#2FB880' }, gauge: { ol: line, a: '#2A1840' }, hud: { ol: line } }; })();
  function apply(theme, night){
    const X = theme === 'xmas', C = X ? { a: '#EE2F47', hi: '#FF8A94', lo: '#A3122C', on: '#FFE3E0', line: '#CFE3D8', hud: '#17784C', hudHi: '#4DBD86', hudLo: '#0E5434' } : { a: '#F5357F', hi: '#FF93BE', lo: '#B0145A', on: '#FFF0A6', line: '#E6CFEA', hud: '#6A3FD0', hudHi: '#A282F5', hudLo: '#4A25A0' };
    const F = {
      panel: { ol: INK, a: '#FFFFFF', lo: X ? '#DDEFE6' : '#FFDDEB', lip: 1, sh: 2 },
      need: { ol: C.a, a: '#FFFFFF', lo: X ? '#FFD5D3' : '#FFC2DA', lip: 1, sh: 2 },
      warm: { ol: INK, a: '#FFF3B8', lo: '#FFD23F', lip: 1, sh: 2 },
      armed: { ol: INK, hi: '#FFF3B8', a: '#FFE36B', lo: '#FFA91F', lip: 1, sh: 2 },
      rose: { ol: INK, a: X ? '#FFF1EF' : '#FFF3F8', lo: C.a, lip: 1, sh: 2 },
      hud: { ol: INK, hi: C.hudHi, a: C.hud, lo: C.hudLo, lip: 1, sh: 2 },
      cta: { m: 6, ol: INK, hi: C.hi, a: C.a, lo: C.lo, lip: 2, gl: '#FFFFFF', sh: 1 },
      ctaD: { m: 6, ol: INK, a: C.lo, sh: 0 },
      gold: { m: 6, ol: INK, hi: '#FFF6C2', a: '#FFD23F', lo: '#E8860C', lip: 2, gl: '#FFFFFF', sh: 1 },
      soft: { m: 6, ol: INK, a: '#FFFFFF', lo: X ? '#BFDCCD' : '#D9C6EE', lip: 2, sh: 1 },
      softD: { m: 6, ol: INK, a: X ? '#DDEFE6' : '#EFE4FA', sh: 0 },
      off: { m: 6, ol: '#A79AB5', a: '#EDE7F2', lo: '#D3C8DD', lip: 2 },
      ctaS: { u: 2, m: 6, ol: INK, hi: C.hi, a: C.a, lo: C.lo, lip: 2, gl: '#FFFFFF' },
      softS: { u: 2, m: 6, ol: INK, a: '#FFFFFF', lo: X ? '#BFDCCD' : '#D9C6EE', lip: 2 },
      softSD: { u: 2, m: 6, ol: INK, a: X ? '#DDEFE6' : '#EFE4FA' },
      goldS: { u: 2, m: 6, ol: INK, hi: '#FFF6C2', a: '#FFD23F', lo: '#E8860C', lip: 2 },
      opt: { u: 2, m: 6, ol: C.line, a: '#FFFFFF', lo: X ? '#EDF6F1' : '#F7EEF9', lip: 1 },
      optOn: { u: 2, m: 6, ol: INK, a: X ? '#FFF0A6' : '#FFF0A6', lo: '#FFC21F', lip: 2 },
      optX: { u: 2, m: 6, ol: '#E3DBE8', a: '#F6F2F8' },
      field: { u: 2, m: 6, ol: '#B79CC9', hi: '#EFE6F4', a: '#FFFFFF' },
      fieldOn: { u: 2, m: 6, ol: C.a, hi: '#FFD9E8', a: '#FFFFFF' },
      tag: { u: 2, m: 4, r: 1, ol: INK, a: '#FFFFFF' },
      tagGold: { u: 2, m: 4, r: 1, ol: INK, a: '#FFD23F', lo: '#FFA91F', lip: 1 },
      tagRed: { u: 2, m: 4, r: 1, ol: INK, a: '#F0304C', lo: '#B5122E', lip: 1 },
      tagPink: { u: 2, m: 4, r: 1, ol: INK, a: C.a, lo: C.lo, lip: 1 },
      tagMint: { u: 2, m: 4, r: 1, ol: INK, a: '#9FF0CB', lo: '#4FD79F', lip: 1 },
      tagSky: { u: 2, m: 4, r: 1, ol: INK, a: '#BDEBFF', lo: '#6BCBF7', lip: 1 },
      slot: { u: 2, m: 5, r: 2, ol: C.line, a: X ? '#EFF7F3' : '#F6ECFA' },
      slotOn: { u: 2, m: 5, r: 2, ol: INK, a: '#FFF0A6', lo: '#FFC21F', lip: 1 },
      track: { u: 2, m: 6, r: 2, ol: INK, hi: '#B7A6C6', a: '#D8CCE3' },
      trackOn: { u: 2, m: 6, r: 2, ol: INK, hi: '#1FA874', a: '#3BD89C' },
      gauge: { u: 2, m: 4, r: 1, ol: INK, a: X ? '#0F4A30' : '#4A2A78' } };
    if (night) Object.keys(NIGHT).forEach(k => Object.assign(F[k], NIGHT[k]));
    const st = document.documentElement.style; Object.keys(F).forEach(k => { st.setProperty('--f-' + k, nine(F[k])); st.setProperty('--b-' + k, F[k].a); });      // --b- = the face colour behind it, so no hairline shows between slices
    st.setProperty('--tile1', 'url(' + tile(X ? '#EE2F47' : '#FF5C98', X ? '#FF7F8C' : '#FF8FB9') + ')'); st.setProperty('--tile2', 'url(' + tile(X ? '#1FA25C' : '#FFD23F', X ? '#5FCB8E' : '#FFE680') + ')');
    if (X) st.setProperty('--snowcap', 'url(' + snowcap() + ')');
  }
  const STAR = ['.....##.....', '.....##.....', '....####....', '############', '.##########.', '..########..', '...######...', '..########..', '..###..###..', '.##......##.'];
  function tile(a, b){ const N = 18, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, N, N); g.fillStyle = b; STAR.forEach((r, y) => [...r].forEach((q, x) => q === '#' && g.fillRect(x + 3, y + 4, 1, 1))); return c.toDataURL(); }
  function snowcap(){ const W = 24, H = 8, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), w = x => Math.sin(x / W * 6.2832), top = x => Math.round(2 - 1.1 * w(x) - .6 * w(x * 3 + 5)), bot = x => Math.round(5 + 1.2 * w(x * 2 + 3) + .8 * w(x * 3));
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++){ const t = top(x), b = bot(x); if (y < t - 1 || y > b + 1) continue; g.fillStyle = y === t - 1 || y === b + 1 ? INK : y > b - 1 ? '#BFD8FF' : '#FFFFFF'; g.fillRect(x, y, 1, 1); }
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

/* ---- Art: sprites.  Small ones are drawn at once; bowls are painted in a background worker and remembered on the phone ---- */
const Art = (() => {
  const VER = 'arcade-4', urls = {}, waiting = {}, BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const toCanvas = im => { const c = document.createElement('canvas'); c.width = im.w; c.height = im.h; c.getContext('2d').putImageData(new ImageData(im.data, im.w, im.h), 0, 0); return c; };
  // spec → picture; runs in the worker (or here if workers are blocked)
  const build = (R32, Bowls, s) => { const b = Bowls.full(s.id, s.looks || []); return R32.render(Object.assign({ bowl: s.bowl, ss: 3, pitch: 24 }, b, s.syrup ? { syrup: { t: 1, c: b.syrup ? b.syrup.c : undefined } } : {}, s.o)); };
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
  const cupOf = id => xmas() ? 'xmas' : { a: mainOf({ id: String(id).split('#')[0] }) };         // every menu has its own cup colour
  const FRAME = { w: 66, h: 58, k: .89, cx: 33, cy: 29.5 }, BIG = { w: 84, h: 74, k: 1.13, cx: 42, cy: 37.5 };
  // a full bowl <img>, w css px wide
  function bowlImg(id, names, w, cls, extra){ const looks = looksOf(names), o = extra || {}, F = o.big ? BIG : FRAME, key = ['b', id, lk(looks), o.syrup ? 's' : '', o.big ? 'big' : '', xmas() ? 'x' : ''].join('|');
    return `<img class="pxi ${cls || ''}" data-art="${esc(key)}" src="${want(key, { id, looks, syrup: !!o.syrup, bowl: cupOf(id), o: F })}" width="${w}" height="${Math.round(w * F.h / F.w)}" alt="" aria-hidden="true" draggable="false">`; }
  // small single things, drawn on the spot
  const one = (key, w, h, make) => urls[key] || (urls[key] = toCanvas(R32.render(Object.assign({ w, h, ss: 4, pitch: 26 }, make()))).toDataURL());
  const TILT = { whole: [-.2, .12, .1], apple: [-.35, -.62, .16], berry: [-.3, .05, .3], banana: [-.3, .7, .2], coin: [-.2, -.3, 0], bauble: [0, -.1, .12] };
  const solo = (kind, color, L, w, h) => { const s = R32.shape(kind, color, L), t = TILT[kind] || [-.35, .4, .16], fit = { apple: 1.12, berry: 1.12, coin: 1 }[kind] || 1; return { k: (Math.min(w, h || w) / 2 - 1.2) / s.r * fit, cy: (h || w) / 2 + (kind === 'berry' ? 1 : 0), items: [{ s, p: [0, 0, 0], r: R32.rot(t[0], t[1], t[2]), own: true }] }; };
  const fruitURL = L => one('f|' + L.shape + L.color, 18, 18, () => { const o = solo(L.shape === 'apple' ? 'whole' : Bowls.kindOf(L), L.color, L, 18); if (L.shape === 'apple') o.cy = 10.2; return o; });
  const coinURL = () => one('coin', 16, 16, () => solo('coin', '#FFC61F', null, 16));
  const baubleURL = c => one('bau|' + c, 14, 18, () => { const o = solo('bauble', c, null, 18); o.cy = 10.4; o.k = 5.6; return o; });
  const pearlURL = () => one('pearl', 14, 14, () => ({ k: 5.8, pitch: 20, items: [{ s: R32.shape('ball', '#FFFFFF'), p: [0, 0, 0], r: R32.rot(0, 0, 0), own: true }] }));
  const boxMat = (face, rib, glyph) => { const F = R32.hex(face), B = R32.hex(rib), W = R32.hex('#FFFFFF'), G = ['.####.', '##..##', '....##', '...##.', '..##..', '......', '..##..'];
    return (x, y, z, mat) => {
      if (glyph){ const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), top = ay > .97, side = ax > .97, u = side ? -z * Math.sign(x) : x * (az > .97 ? Math.sign(z) : 1), v = top ? 9 : -y;
        if (Math.max(top ? ax : Math.abs(u), top ? az : ay) > .84) return mat(B, 0, 16); const c = Math.floor((u + .6) / .2), r = Math.floor((v + .7) / .2); return mat(!top && G[r] && G[r][c] === '#' ? W : F, 0, 20); }
      mat(Math.abs(x) < .22 || Math.abs(z) < .22 ? B : F, 0, 16); }; };
  const BOX = { q: ['#FFC21F', '#F0860C', 1], gift: ['#F0364A', '#FFD23F', 0] };
  const boxShape = (n, dim) => R32.shape('box', '#FFFFFF', { key: 'box' + n + dim, dim, r: .06, mat: boxMat(...BOX[n]) });
  const qURL = () => one('q', 56, 56, () => ({ k: 17, pitch: 20, items: [{ s: boxShape('q', [1, 1, 1]), p: [0, 0, 0], r: R32.rot(-.5, 0, 0), own: true }] }));
  const giftURL = () => one('gift', 44, 38, () => ({ k: 12.5, cy: 21, pitch: 22, items: [{ s: boxShape('gift', [1.1, .85, 1.1]), p: [0, 0, 0], r: R32.rot(-.5, 0, 0), own: true }] }));
  const lidURL = () => one('lid', 48, 26, () => ({ k: 12.5, cy: 16.5, pitch: 22, items: [{ s: boxShape('gift', [1.2, .24, 1.2]), p: [0, 0, 0], r: R32.rot(-.5, 0, 0), own: true },
    ...[-1, 1].map(d => ({ s: R32.shape('ball', '#FFD23F'), z: .36, p: [d * .34, .5, 0], r: R32.rot(0, 0, 0), own: true })), { s: R32.shape('ball', '#FFB81F'), z: .22, p: [0, .42, .2], r: R32.rot(0, 0, 0), own: true }] }));
  const star3 = on => one('star' + on, 22, 22, () => ({ k: 9.6, pitch: 8, items: [{ s: R32.shape('star', on ? '#FFD23F' : '#D3C8DD'), p: [0, 0, 0], r: R32.rot(-.2, 0, 0), own: true }] }));
  return { bowlImg, fruitURL, coinURL, baubleURL, pearlURL, qURL, giftURL, lidURL, starURL: star3, job, toCanvas, looksOf, cupOf, lk, FRAME, BLANK };
})();

/* ---- Logo: title lettering drawn as real pixels — banded colour, thick ink edge, white sticker border, a drop below ----
   lines = [{ t, s: font px (8 = one font pixel per picture pixel), c: colour bands top→bottom, arch }] */
const Logo = (() => {
  const made = {}, SUN = ['#FFFFFF', '#FFF27A', '#FFE032', '#FFC21F', '#FF9A1F', '#FF7A2E'], CREAM = ['#FFFFFF', '#FFFFFF', '#FFE3F0'];
  let ready = null; const fonts = () => ready || (ready = (document.fonts && document.fonts.load ? Promise.race([Promise.all([document.fonts.load('16px "Press Start 2P"', 'Bright'), document.fonts.load('700 16px "Chakra Petch"', 'กรีก')]), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve()).catch(() => {}));
  const lift = (L, i) => { if (!L.arch || L.t.length < 2) return 0; const u = i / (L.t.length - 1) * 2 - 1; return Math.round(L.arch * (1 - u * u)); };        // how high letter i sits on the arch
  function draw(lines, o){
    const latin = t => /^[\x20-\x7E]*$/.test(t), font = L => latin(L.t) ? `${L.s}px "Press Start 2P",monospace` : `700 ${Math.round(L.s * 1.35)}px "Chakra Petch",sans-serif`, PAD = 5, EX = o.ex || 3;
    const m = document.createElement('canvas').getContext('2d'); lines.forEach(L => { m.font = font(L); L.x = []; let ax = 0; if (latin(L.t)) [...L.t].forEach(ch => { L.x.push(ax); ax += ch === ' ' ? Math.round(L.s * .6) : L.s; }); L.w = latin(L.t) ? ax - L.s / 8 : m.measureText(L.t).width; L.h = Math.round(latin(L.t) ? L.s : L.s * 1.7); });
    const W = Math.ceil(Math.max(...lines.map(L => L.w))) + PAD * 2, gap = o.gap === undefined ? 4 : o.gap, H = lines.reduce((t, L) => t + L.h + (L.arch || 0) + gap, 0) - gap + PAD * 2 + EX, N = W * H, fill = new Array(N).fill(null);
    let y0 = PAD; lines.forEach(L => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.font = font(L); g.textBaseline = 'alphabetic'; const x0 = Math.round((W - L.w) / 2), base = y0 + (latin(L.t) ? L.s : Math.round(L.s * 1.35)) + (L.arch || 0);
      if (latin(L.t)) [...L.t].forEach((ch, i) => { g.fillText(ch, x0 + L.x[i], base - lift(L, i)); }); else g.fillText(L.t, x0, base);
      const d = g.getImageData(0, 0, W, H).data; for (let i = 0; i < N; i++) if (d[i * 4 + 3] > 110){ const x = i % W, y = i / W | 0; let k = 0; if (latin(L.t)) while (k < L.x.length - 1 && L.x[k + 1] <= x - x0) k++; const u = latin(L.t) ? lift(L, k) : 0, t = (y - (base - u - L.h)) / L.h; fill[i] = L.c[Math.max(0, Math.min(L.c.length - 1, Math.floor(t * L.c.length)))]; }
      y0 += L.h + (L.arch || 0) + gap; });
    const at = (a, x, y) => x >= 0 && y >= 0 && x < W && y < H ? a[y * W + x] : null, body = fill.map((v, i) => { if (v) return v; const x = i % W, y = i / W | 0; for (let e = 1; e <= EX; e++) if (at(fill, x, y - e)){ for (let k = 1; k <= 6; k++) if (at(fill, x, y + k)) return INK; return o.side || '#C2185B'; } return null; });
    const grow = (a, r, col) => a.map((v, i) => { if (v) return v; const x = i % W, y = i / W | 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.abs(dx) + Math.abs(dy) <= r + (r > 1 ? 1 : 0) && at(a, x + dx, y + dy)) return col; return null; });
    let ink = grow(body, 2, INK); if (o.plate) for (let y = 0; y < H; y++){ let l = -1, r = -1; for (let x = 0; x < W; x++) if (ink[y * W + x]){ if (l < 0) l = x; r = x; } for (let x = l; l >= 0 && x <= r; x++) ink[y * W + x] = ink[y * W + x] || INK; }
    const all = grow(ink, 1, '#FFFFFF'), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); all.forEach((v, i) => { if (v){ g.fillStyle = v; g.fillRect(i % W, i / W | 0, 1, 1); } });
    return { u: c.toDataURL(), w: W, h: H }; }
  // returns an <img>; it appears as soon as the pixel font has arrived
  function img(kind, text, cls){ const key = kind + '|' + text, L = made[key], id = 'lg' + Math.random().toString(36).slice(2);
    if (!L) fonts().then(() => { made[key] = made[key] || draw(...SPEC[kind](text)); document.querySelectorAll('img[data-logo]').forEach(x => { const q = made[x.dataset.logo]; if (q && !x.dataset.on){ x.dataset.on = 1; x.src = q.u; x.style.setProperty('--lw', q.w * 2 + 'px'); } }); });
    return `<img class="pxi logo ${cls || ''}" id="${id}" data-logo="${esc(key)}"${L ? ` data-on="1" style="--lw:${L.w * 2}px"` : ''} src="${L ? L.u : Art.BLANK}" alt="${esc(text)}">`; }
  const cut = t => { const w = String(t).trim().split(/\s+/); return w.length > 1 ? [w.slice(0, -1).join(' '), w[w.length - 1]] : ['', w[0] || '']; };
  const fit = (t, max) => { const a = [16, 8]; for (const s of a) if (t.length * s <= max) return s; return 8; };
  const SPEC = {
    // the shop's name: small first words, the last word big and arched
    shop: t => { const [a, b] = cut(t), l = [{ t: b, s: fit(b, 112), c: SUN, arch: b.length > 3 ? 4 : 0 }]; if (a) l.unshift({ t: a, s: 8, c: CREAM, arch: b.length > 3 ? 4 : 0 }); return [l, { gap: b.length > 3 ? 2 : 6, plate: 1 }]; },
    line: t => [[{ t, s: 8, c: SUN }], {}],
    big: t => { const w = String(t).split(' '); return [w.map((x, i) => ({ t: x, s: 12, c: i ? SUN : CREAM })), { gap: 7 }]; } };
  return { img, ready: fonts };
})();

/* ---- Scene: the bright attract-mode backdrop.  Turning rays, pop-art dots, clouds, a checker floor and a stand with chasing bulbs.
   One small canvas per place (2 css px per pixel), redrawn 8 times a second while it is on screen ---- */
const Scene = (() => {
  const num = h => { const n = parseInt(h.slice(1), 16); return 0xFF000000 | (n & 255) << 16 | (n & 0xFF00) | n >> 16; }, W3 = '#FFFFFF';
  const tint = c => ({ ray: [mixHex(c, W3, .42), mixHex(c, W3, .56)], core: [mixHex(c, W3, .74), mixHex(c, W3, .9)], floor: [mixHex(c, W3, .12), mixHex(c, W3, .46)], line: mixHex(c, INK, .3) });
  const LOOK = {
    home: () => xmas() ? { ray: ['#7FDDF2', '#A3E9F7'], core: ['#CFF5FB', '#F2FDFF'], floor: ['#EE4458', '#FFFFFF'], line: '#A3122C', cloud: 1, pine: 1 } : { ray: ['#4CCBFF', '#74D9FF'], core: ['#A9EAFF', '#DDF8FF'], floor: ['#FF6FA8', '#FFC2DA'], line: '#C22D72', cloud: 1 },
    gate: () => xmas() ? { ray: ['#2FB673', '#4CC98A'], core: ['#8FE3B7', '#D3F7E3'], floor: ['#EE4458', '#FFFFFF'], line: '#A3122C', pine: 1 } : { ray: ['#FF72AB', '#FF8DBC'], core: ['#FFBAD6', '#FFE6F0'], floor: ['#38BDF8', '#A9E6FF'], line: '#1B7FC0', cloud: 1 },
    done: () => xmas() ? { ray: ['#F25A6A', '#F9808C'], core: ['#FFC0C4', '#FFEDEC'], floor: ['#22A565', '#FFFFFF'], line: '#0E5434', pine: 1 } : { ray: ['#FFC928', '#FFDA5C'], core: ['#FFEDA6', '#FFFBE6'], floor: ['#FF6FA8', '#FFC2DA'], line: '#C22D72' },
    chef: () => LOOK.done(),
    item: c => Object.assign(tint(c), xmas() ? { floor: ['#22A565', '#FFFFFF'], line: '#0E5434', pine: 1 } : {}) };
  const html = (kind, color) => `<div class="sc-in" aria-hidden="true"><canvas class="sc-cv" data-k="${kind}" data-c="${color || ''}"></canvas></div>`;
  let f = 0, timer = 0;
  // the round stand: gold top, bright side, a row of bulbs along the front
  function stand(disc, put, bulbs, cx, py, rx, nb, rim, thick){ const ry = Math.round(rx * .245), hh = thick || 6, C = h => num(h), X = xmas(), ink = C(INK);
    disc(cx, py + hh + 1, rx + 1.5, ry + 1.5, ink); for (let y = py; y <= py + hh; y++){ put(cx - rx - 1, y, ink); put(cx + rx, y, ink); } for (let e = hh; e > 0; e--) disc(cx, py + e, rx, ry, e > hh - 2 ? C(X ? '#A3122C' : '#C21D66') : C(X ? '#EE2F47' : '#FF4F93'));
    disc(cx, py, rx, ry, C(W3)); disc(cx, py + .6, rx - 1, ry - .6, C('#FFE680')); disc(cx + 1, py + 1.6, rx - rim, ry - 3.6, C('#FFC93C'));
    for (let i = 0; i < nb; i++){ const a = Math.PI * (.08 + .84 * i / (nb - 1)); bulbs.push([Math.round(cx - Math.cos(a) * (rx - 1)), Math.round(py + 3 + Math.sin(a) * ry), i]); } }
  // a still picture of it, for the loading screen
  function standPic(w, h, cx, py, rx){ const c = document.createElement('canvas'); c.width = w; c.height = h; const im = new ImageData(w, h), px = new Uint32Array(im.data.buffer), put = (x, y, col) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = col; }, b = [];
    stand((x0, y0, a, d, col) => { for (let y = Math.floor(y0 - d); y <= y0 + d; y++) for (let x = Math.floor(x0 - a); x <= x0 + a; x++){ const u = (x + .5 - x0) / a, v = (y + .5 - y0) / d; if (u * u + v * v <= 1) put(x, y, col); } }, put, b, cx, py, rx, 9, 14);
    b.forEach(q => { [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(d => put(q[0] + d[0], q[1] + d[1], num(d[1] ? '#F0860C' : '#FFF6C2'))); }); c.getContext('2d').putImageData(im, 0, 0); return c; }
  function setup(cv){
    const cw = cv.clientWidth, ch = cv.clientHeight; if (!cw || !ch) return null; const sx = +cv.dataset.x || 0; if (cv._s && cv._s.cw === cw && cv._s.ch === ch && cv._s.sx === sx) return cv._s;
    const k = cv.dataset.k, PX = 2, w = cv.width = Math.ceil(cw / PX), h = cv.height = Math.ceil(ch / PX), L = LOOK[k](cv.dataset.c), gb = k === 'gate' && document.querySelector('.gt-bowl'), fl = k === 'gate' ? gb && gb.clientHeight ? Math.max(40, h - Math.round((gb.getBoundingClientRect().top - cv.getBoundingClientRect().top + 232) / PX)) : Math.round(h * .24) : k === 'home' ? 42 : k === 'done' ? 48 : k === 'chef' ? 50 : 30, hz = h - fl, py = k === 'gate' || k === 'chef' ? 0 : k === 'home' ? h - 35 : k === 'done' ? h - 38 : h - 23, cx = k === 'home' ? Math.round(w * .76) : w / 2 + sx, cy = k === 'gate' ? hz - 66 : k === 'chef' ? hz - 46 : hz - 22, N = 14;
    const base = new Uint32Array(w * h), ang = new Uint8Array(w * h), R0 = k === 'gate' ? 39 : 26, R1 = k === 'gate' ? 63 : 42, c = { r0: num(L.ray[0]), r1: num(L.ray[1]), c0: num(L.core[0]), c1: num(L.core[1]), f0: num(L.floor[0]), f1: num(L.floor[1]), ln: num(L.line), w: num(W3), ink: num(INK) };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const i = y * w + x, dx = x + .5 - cx, dy = y + .5 - cy, q = Math.hypot(dx, dy);
      if (y >= hz){ const z = 60 / (y - hz + 5); base[i] = y === hz ? c.ln : y === hz + 1 ? c.w : (Math.floor(dx * z / 34 + 100) + Math.floor(z * 2.2)) & 1 ? c.f0 : c.f1; continue; }
      if (q < R0){ base[i] = c.c1; continue; } if (q < R1){ base[i] = c.c0; continue; }
      const gx = (x >> 2) * 4 + 2, gy = (y >> 2) * 4 + 2, gd = Math.hypot(gx - cx, gy - cy), rad = 2.5 * (1 - (gd - R1) / (k === 'gate' ? 39 : 26)); if (rad > .6 && Math.hypot(x + .5 - gx, y + .5 - gy) < rad){ base[i] = c.c0; continue; }
      ang[i] = 1 + Math.floor((((Math.atan2(dy, dx) / 6.28318 + 1) * N) % 1) * 64); }
    let fixed = []; const put = (x, y, col) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) fixed.push(y * w + x, col); };
    const disc = (x0, y0, rx, ry, col) => { for (let y = Math.floor(y0 - ry); y <= y0 + ry; y++) for (let x = Math.floor(x0 - rx); x <= x0 + rx; x++){ const a = (x + .5 - x0) / rx, b = (y + .5 - y0) / ry; if (a * a + b * b <= 1) put(x, y, col); } };
    const cloud = (x, y, s) => { const B = [[-9, 0, 5], [-2, -3, 7], [6, -1, 6], [12, 1, 4]].map(p => [x + p[0] * s, y + p[1] * s, p[2] * s]), sh = num(mixHex(L.ray[0], W3, .62)); B.forEach(b => disc(b[0], b[1] + 1, b[2], b[2] * .8, sh)); for (const b of B) disc(b[0], b[1] - .5, b[2] - .4, b[2] * .72, c.w); for (let x2 = x - 13 * s; x2 < x + 15 * s; x2++) put(x2, y + 4 * s, sh); };
    const pine = (x, y, n) => { const g1 = num('#1E9E5E'), g2 = num('#157A48'); for (let r = 0; r < n; r++){ const band = r % 6, hw = 1 + r * .32 + band * .55; for (let d = -Math.round(hw) - 1; d <= Math.round(hw) + 1; d++) put(x + d, y - n + r, Math.abs(d) > hw ? c.ink : band < 2 && r > 1 ? c.w : d > hw * .3 ? g2 : g1); } for (let d = -1; d < 2; d++) for (let e = 0; e < 3; e++) put(x + d, y + e, num('#8A5230')); put(x, y - n - 1, num('#FFD23F')); put(x - 1, y - n - 1, num('#FFD23F')); put(x + 1, y - n - 1, num('#FFD23F')); put(x, y - n - 2, num('#FFD23F')); };
    if (L.cloud){ const o = k === 'gate' ? [[.13, .17, 1.1], [.9, .28, 1], [.1, .62, .8]] : [[.09, .56, 1.1], [.95, .3, 1], [.42, .57, .8]]; o.forEach(p => cloud(p[0] * w, p[1] * (k === 'gate' ? hz * 1.3 : h), p[2] * (k === 'gate' ? 1.5 : 1))); }
    if (L.pine){ (k === 'home' ? [[.07, 1, 24], [.15, 3, 16], [.44, 1, 22], [.97, 3, 26]] : [[.09, 1, 30], [.19, 3, 20], [.92, 1, 32], [.82, 3, 19]]).forEach(p => pine(Math.round(w * p[0]), hz + p[1], p[2])); }
    // the plate under the bowl; on the item page it shrinks together with the bowl (z = 1 … .68, about the foot of the bowl)
    const deco = fixed, plate = z => { const bulbs = []; fixed = deco.slice(); if (py) stand(disc, put, bulbs, cx, k === 'item' ? Math.round(h - 12.5 - 10.5 * z) : py, k === 'done' ? Math.min(w * .45, 92) : k === 'home' ? Math.min(46, w * .23) : Math.round(54 * z), k === 'done' ? 15 : z < .85 ? 7 : 9, Math.round(12 * z), Math.round(6 * z)); return { z, fixed, bulbs }; };
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280, stars = Array.from({ length: k === 'gate' ? 12 : 8 }, (_, i) => { let x = rnd() * w, y = 6 + rnd() * (hz - 20); if (Math.abs(x - cx) < 36) x = x < cx ? x * .4 : w - (w - x) * .4; return [Math.round(x), Math.round(y), i * 5 % 16]; });
    const im = new ImageData(w, h); return cv._s = { cw, ch, sx, w, h, base, ang, c, plate, pl: plate(+cv.dataset.z || 1), stars, im, px: new Uint32Array(im.data.buffer), g: cv.getContext('2d') }; }
  function paint(cv){ const s = setup(cv); if (!s) return; const { px, base, ang, c, w, h } = s, p = f & 63, z = +cv.dataset.z || 1; if (s.pl.z !== z) s.pl = s.plate(z); const { fixed, bulbs } = s.pl;
    for (let i = 0; i < px.length; i++) px[i] = ang[i] ? ((ang[i] - 1 + p) & 63) < 32 ? c.r0 : c.r1 : base[i];
    for (let i = 0; i < fixed.length; i += 2) px[fixed[i]] = fixed[i + 1];
    const dot = (x, y, col) => { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = col; };
    s.stars.forEach(t => { const q = (f + t[2]) % 16, n = q > 5 ? -1 : [0, 1, 2, 3, 1, 0][q]; for (let e = 0; e <= n; e++){ dot(t[0] + e, t[1], c.w); dot(t[0] - e, t[1], c.w); dot(t[0], t[1] + e, c.w); dot(t[0], t[1] - e, c.w); } if (n > 1) [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(d => dot(t[0] + d[0], t[1] + d[1], c.w)); });
    bulbs.forEach(b => { const on = (b[2] + (f >> 1)) % 3 === 0, a = on ? c.w : num('#FFD23F'); dot(b[0], b[1], a); dot(b[0] + 1, b[1], a); dot(b[0], b[1] + 1, on ? num('#FFF6C2') : num('#F0860C')); dot(b[0] + 1, b[1] + 1, on ? num('#FFF6C2') : num('#F0860C')); });
    s.g.putImageData(s.im, 0, 0); }
  function tick(all){ clearTimeout(timer); const list = [...document.querySelectorAll('canvas.sc-cv')]; if (!list.length) return;
    if (!document.hidden){ f++; list.forEach(cv => { if (all !== 1 && REDUCE && cv._s && cv._s.cw === cv.clientWidth) return; if (sheetOpen && !cv.closest('.sheet') && cv._s) return; const r = cv.getBoundingClientRect(); if (cv._s && (r.bottom < 0 || r.top > innerHeight)) return; paint(cv); }); }
    timer = setTimeout(tick, 125); }
  // scrolled down (small) or back up: the plate goes with the bowl, in the same six steps
  function plate(hero, small){ const cv = hero.querySelector('canvas.sc-cv'); if (!cv) return; clearTimeout(cv._z); const to = small ? .68 : 1; (function go(){ const z = +cv.dataset.z || 1, d = to - z; if (!cv.isConnected || Math.abs(d) < .01) return; cv.dataset.z = REDUCE || Math.abs(d) < .07 ? to : (z + Math.sign(d) * .064).toFixed(3); paint(cv); cv._z = setTimeout(go, 40); })(); }
  // a small still burst for cards and pop-ups: rays + dots + floor in the menu's colour
  const still = {}; function burst(c){ if (still[c]) return still[c]; const T = tint(c), w = 54, h = 36, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), hz = h - 7;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const dx = x + .5 - w / 2, dy = y + .5 - hz + 9, q = Math.hypot(dx, dy); g.fillStyle = y === hz ? T.line : y > hz ? ((Math.floor(dx / (5 + (y - hz)) + 50) + ((y - hz - 1) / 3 | 0)) & 1 ? T.floor[0] : T.floor[1]) : q < 13 ? T.core[1] : q < 19 ? T.core[0] : ((Math.atan2(dy, dx) / 6.28318 + 1) * 13 + .25) % 1 < .5 ? T.ray[0] : T.ray[1]; g.fillRect(x, y, 1, 1); }
    return still[c] = cv.toDataURL(); }
  addEventListener('resize', () => tick(1));
  return { html, tick, paint, plate, burst, standPic };
})();

/* ---- Stage: the big bowl on the item page.  Toppings drop in, slide over, flash and hop out; drag to spin it (in sprite-like steps) ---- */
const Stage = (() => {
  const TAU = Math.PI * 2, FR = Math.PI / 2, STEP = Math.PI / 12, O = { w: 114, h: 117, k: 1.52, cx: 57, cy: 62.5 };
  let cv = null, g = null, pieces = [], parts = [], turn = 0, vel = 0, homing = false, syT = 0, syOn = false, syC = '', raf = 0, last = 0, cost = 16, hq = 0, inflight = 0, again = null, gen = 0, drag = null, menuId = '';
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
    const extra = on('xfruit') ? (names.length ? names : availFruits().slice(0, 3).map(f => f.name)) : [];
    if (extra.length && !names.length) extra.forEach(n => groups.push({ n: 'x' + n, L: Art.looksOf([n])[0], only: 1 }));
    // banana never joins the ring of fruit: three slices, fanned, in a free spot
    if (on('banana')){ const L = { shape: 'banana', color: '#FFF0A8' }, S = BAN_AT[pcs >= 4 ? 'four' : pcs ? 'two' : m.sizes && m.sizes.length ? 'front' : names.length || extra.length ? 'side' : 'front'];
      S.forEach((s, j) => { const a = Math.atan2(s[1], s[0]); out.push({ key: '~bn:' + j, kind: 'fruit', L, a, r: Math.hypot(s[0], s[1]), order: j, up: s[2], spin: s[3] - (Math.PI / 2 - a), tilt: s[4], z: s[5] || 1 }); }); }
    const wide = !(id === 'BIS' || id === 'ORE'), from = pcs ? 0 : wide ? -.55 : .1, to = pcs ? 0 : wide ? Math.PI + .55 : Math.PI + .5, step = (to - from) / Math.max(1, groups.length);
    groups.forEach((gr, i) => { const add = (j, a, r, o) => out.push(Object.assign({ key: gr.n + ':' + j, kind: 'fruit', L: gr.L, a, r, order: j }, o));
      if (pcs || (m.sizes && m.sizes.length)){ const A = [Math.PI, 0, FR - .2, FR + .35][i % 4]; add(0, A, 27.5, {}); if (pcs < 4) add(1, A + (i % 2 ? -.62 : .62), 24, { spin: .5 }); else add(1, i % 2 ? FR - .28 : FR + .22, 28.5, { spin: .5 }); return; }
      const c = from + step * (i + .5), w = Math.min(.42, step * .3);
      add(0, c - w, 21.5, {}); add(1, c + w, 22.5, { side: -1, spin: .5 }); add(2, c, 14.8, { up: 3, tilt: -.15, spin: 1 });
      if (groups.length === 1){ add(3, c - w * 2.2, 22, { spin: .3 }); add(4, c + w * 2.2, 22.5, { spin: .9 }); }
      if (extra.indexOf(gr.n) >= 0) [[-.5, 28.2, 0], [.5, 27.6, .6], [0, 25.5, 1.2]].forEach((e, j) => add('x' + j, c + e[0] * w * 1.6, e[1] - (j === 2 ? 4.5 : 0), { spin: e[2], up: j === 2 ? 5.2 : 1.4, z: .92, x: 1 })); });
    return out; }
  // x, z, height above the yogurt, turn, lean, size
  const BAN_AT = { side: [[-22, -9, 4, -.35, .2], [-16.5, -14, 5.2, -.2, .2], [-10, -18, 6.4, -.05, .2]], front: [[-9, 19, 0, -.2, 0], [0, 21, .8, 0, 0], [9, 19, 1.6, .2, 0]], four: [[-7, 3, 15, -.2, .1], [0, 4, 16.5, 0, .1], [7, 3, 18, .2, .1]], two: [[-9, -10, 5, -.2, .1], [0, -11, 6, 0, .1], [9, -10, 7, .2, .1]] };
  const SC = [[-12.5, -5, 5], [12.5, -4, 5], [-6, -5, 15.5], [6.5, -5, 15.5], [0, -6, 24]];
  function solid(p, t){           // piece → its description at this moment
    const d = { y: 0, z: 1 }; if (p.kind === 'san'){ d.f = 'sandwich'; d.a = [p.k]; } else if (p.kind === 'scoop'){ const s = SC[p.k]; d.f = 'scoop'; d.a = [s[0], s[1], s[2], 9, p.k * 1.7]; }
    else { d.f = 'lie'; d.a = [p.L, p.ca, p.cr, { side: p.side, spin: p.spin, up: p.cup, tilt: p.tilt, z: p.z }]; }
    if (p.out){ const u = (t - p.out) / 300; d.y = 12 * Math.sin(Math.min(1, u) * 1.9); d.z = Math.max(0, 1 - Math.pow(Math.max(0, u), 1.8)); d.hot = Math.min(.8, u); }
    else if (p.t0){ const u = (t - p.t0) / 400; if (u < 0) return null; if (u < 1) d.y = 66 * (1 - u * u); else { const b = (u - 1) / .55; if (b < 1){ d.y = 3.2 * Math.sin(b * Math.PI) * (1 - b); d.z = 1 + .1 * Math.sin(b * Math.PI * 2) * (1 - b); } else p.t0 = 0; }
      if (u >= 1 && !p.hit){ p.hit = 1; splash(real(Bowls, d), p); } }
    return d; }
  const world = it => { const c = Math.cos(turn), s = Math.sin(turn), x = it.p[0] * c + it.p[2] * s, z = -it.p[0] * s + it.p[2] * c; return [x, it.p[1], z]; };
  function burst(at, cols, n, v){ if (REDUCE) return; for (let k = 0; k < n; k++){ const a = k / n * TAU + Math.random(), s = v * (.6 + Math.random() * .7); parts.push({ x: at[0], y: at[1], z: at[2], vx: Math.cos(a) * s, vy: v * (.7 + Math.random()), vz: Math.sin(a) * s, t: now(), life: 420 + Math.random() * 260, c: cols[k % cols.length], s: Math.random() < .4 ? 3 : 2 }); } }
  function splash(it, p){ burst(world({ p: [it.p[0], it.p[1] - 3, it.p[2]] }), ['#FFFFFF', '#FFE032', '#FFFFFF'], 6, 17); if (!p.quiet) wobble(); }
  function wobble(){ if (!cv || REDUCE) return; cv.classList.remove('wob3'); void cv.offsetWidth; cv.classList.add('wob3'); }
  function hearts(){ if (REDUCE) return; for (let k = 0; k < 3; k++) parts.push({ heart: 1, x: -8 + k * 8, y: 24, z: 0, vx: (k - 1) * 5, vy: 17 + k * 3, vz: 0, g: 0, t: now() + k * 90, life: 900, c: '#FF3F86', s: 1 }); }
  // compare the bowl with the order and animate the difference
  function sync(quiet){
    if (!cv) return; const t = now(), want = wanted(), keys = {}; let d = 0, added = '';
    want.forEach(w => keys[w.key] = w);
    pieces.forEach(p => { if (!p.out && !keys[p.key]){ p.out = t; const d2 = solid(p, t); if (d2 && !quiet){ const it = real(Bowls, d2); const col = p.kind === 'fruit' ? p.L.color : p.kind === 'san' ? '#F0A24C' : '#FFFFFF'; burst(world(it), [col, '#FFFFFF', col], p.kind === 'fruit' ? 6 : 9, 20); } } });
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
    const mine = ++inflight && gen, t0 = now(), spec = { id: menuId, pieces: pieces.map(p => solid(p, T)).filter(Boolean), syrup: syT > 0 ? { t: syT, c: syC } : null, o: Object.assign({}, O, { bowl: Art.cupOf(menuId), turn: Math.round(turn / STEP) * STEP, pitch: 24, ss: fast ? 1 : 3 }) };
    job(spec).then(im => { inflight = 0; if (fast) cost = cost * .7 + (now() - t0) * .3; if (mine !== gen || !cv){ if (cv) go(); return; }
      g.putImageData(new ImageData(im.data, O.w, O.h), 0, 0); sparkle(now()); if (again !== null){ const f = again; again = null; if (!raf) paint(now(), f); } }); }
  function sparkle(T){
    const P = 24 * Math.PI / 180, sP = Math.sin(P), cP = Math.cos(P);
    parts.forEach(p => { const u = (T - p.t) / 1000; if (u < 0) return; const y = p.y + p.vy * u - (p.g === undefined ? 34 : p.g) * u * u, x = p.x + p.vx * u, z = p.z + p.vz * u, sx = Math.round(O.cx + x * O.k), sy2 = Math.round(O.cy + (z * sP - y * cP) * O.k), f = 1 - (T - p.t) / p.life;
      g.globalAlpha = Math.min(1, f * 2); g.fillStyle = p.c;
      if (p.heart) HEART.forEach((r, j) => [...r].forEach((c, i) => { if (c === '#'){ g.fillStyle = i < 3 && j < 2 ? '#FFC2DA' : p.c; g.fillRect(sx + i - 3, sy2 + j - 3, 1, 1); } }));
      else g.fillRect(sx, sy2, f > .5 ? p.s : p.s - 1, f > .5 ? p.s : p.s - 1); });
    g.globalAlpha = 1; }
  const go = () => { hq = 0; if (!raf && cv){ last = now() - 32; raf = requestAnimationFrame(frame); } };
  function stop(){ if (raf) cancelAnimationFrame(raf); raf = 0; cv = null; }
  function open(canvas, m){
    stop(); cv = canvas; g = cv.getContext('2d'); cv.width = O.w; cv.height = O.h; pieces = []; parts = []; drag = null; vel = 0; menuId = m.id; syC = undefined; cost = 16;
    gen++; again = null; turn = 0; homing = false; sync(true); paint(now(), true); if (!REDUCE){ cv.classList.remove('land'); void cv.offsetWidth; cv.classList.add('land'); }
    const box = cv.parentElement; let px = 0, pt = 0;
    box.onpointerdown = e => { if (e.target.closest('button')) return; drag = { id: e.pointerId }; homing = false; vel = 0; px = e.clientX; pt = now(); try { box.setPointerCapture(e.pointerId); } catch (x) {} go(); };
    box.onpointermove = e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - px, t = now(), dt = Math.max(8, t - pt) / 1000; if (!dx) return; px = e.clientX; pt = t; turn += dx * .013; vel = vel * .5 + dx * .013 / dt * .5; box.classList.add('spun'); go(); };
    box.onpointerup = box.onpointercancel = () => { if (!drag) return; drag = null; vel = now() - pt > 90 ? 0 : Math.max(-9, Math.min(9, vel)); go(); };
  }
  // a cup from an order as a still picture: same places as on the item page
  function still(it, o){ const m = menuOf(it.menuId); if (!m) return null; const keep = draft; draft = Object.assign({ addons: {}, fruits: [], qty: 1 }, it);
    try { const b = Bowls.base(m.id, true), items = b.items.concat(wanted().map(p => real(Bowls, solid(Object.assign({}, p, { ca: p.a, cr: p.r, cup: p.up || 0 }), 0)))), sy = addonsFor(m).some(a => addonKind(a) === 'syrup' && (it.addons || {})[a.id]);
      return Art.toCanvas(R32.render(Object.assign({ bowl: Art.cupOf(m.id), ss: 3, pitch: 24, dish: b.dish, items, syrup: b.syrup || (sy ? { t: 1 } : null) }, o))); } finally { draft = keep; } }
  function pop(txt, word){ if (!cv) return; document.querySelectorAll('.pop3').forEach(x => x.remove()); const e = document.createElement('div'); e.className = 'pop3' + (word ? ' word' : ''); e.textContent = txt; const box = cv.parentElement; box.appendChild(e);
    // scrolled down, the top of the stage sits hidden above the sheet: the word goes in the part that shows, between the back button and the edge
    const h = box.getBoundingClientRect(), sh = box.closest('.sheet'), hid = sh ? Math.max(0, sh.getBoundingClientRect().top - h.top) : 0, half = e.offsetWidth * .64 + 8, bk = box.querySelector('.back-btn'), free = bk ? bk.getBoundingClientRect().right - h.left + 6 : 0;
    if (hid > h.height - 110){ document.body.appendChild(e); Object.assign(e.style, { position: 'fixed', zIndex: 30, left: '50%', top: sh.getBoundingClientRect().top + 24 + 'px' }); setTimeout(() => e.remove(), 1000); return; }      // short screen, stage scrolled away
    e.style.top = Math.max(46, hid + 24) + 'px'; e.style.left = Math.max(half, Math.min(h.width - half, Math.max(free + half, e.offsetLeft))) + 'px';
    setTimeout(() => e.remove(), 1000); }
  return { open, sync, stop, pop, still, wobble, hearts, state: () => ({ pieces: pieces.length, turn, cost, busy: !!raf, syT }) };
})();
