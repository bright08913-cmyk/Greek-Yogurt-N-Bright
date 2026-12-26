/* ---------- Chef: the shop's mascot, a polar bear cook ----------
   Drawn in flat pixels from simple parts (no picture files), so every frame can be a new pose.
   Bear.paint(pose) → one sprite.  Chef.mount(stage, bowls, …) → the "order complete" show. */
const Bear = (() => {
  const hx = h => parseInt(h.slice(1), 16), Lx = -.48, Ly = -.68, Lz = .56;
  // four tones per material: deep shade, shade, face, light
  const FUR = ['#A9B4EC', '#D5E0FF', '#FFFFFF', '#FFFFFF'], COAT = ['#B7A9E0', '#E4DBFA', '#FFFFFF', '#FFFFFF'], PINK = ['#A8124F', '#D8206A', '#FF4F93', '#FF93BE'], EAR = ['#F07FA8', '#FF9CBF', '#FFB9D3', '#FFD3E3'],
    GOLD = ['#C4660A', '#F0A01A', '#FFD23F', '#FFF3A6'], CREAM = ['#E9CFE0', '#F8E6EC', '#FFF6EE', '#FFFFFF'], STEEL = ['#7F86B8', '#AEB9E4', '#DDE6FF', '#FFFFFF'], DARK = ['#2A1440', '#3A1F4E', '#3A1F4E', '#6B4A86'], RED = ['#8E1038', '#C21D4E', '#E8305E', '#FF7F9C'];
  const LINE = [0, hx(INK), 0xA7A3DA, 0xE39AB8];                       // none · ink · soft blue · soft pink
  const OX = 64, OY = 118, W = 128, H = 130;                           // where the bear's middle at counter height sits in the sprite
  const col = new Int32Array(W * H), id = new Uint8Array(W * H), ln = new Uint8Array(256), arm = new Uint8Array(256); let no = 0;
  const tone = (R, v) => hx(R[v > .93 ? 3 : v > .2 ? 2 : v > -.2 ? 1 : 0]);
  const begin = (line, isArm) => { no++; ln[no] = line === undefined ? 1 : line; arm[no] = isArm ? 1 : 0; return no; };
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H){ const i = y * W + x; col[i] = c; id[i] = no; } };
  // rounded blob; p = how square, flat = one tone
  function blob(cx, cy, rx, ry, R, o){ o = o || {}; const p = o.p || 2; cx += OX; cy += OY;
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++){ const u = (x + .5 - cx) / rx, v = (y + .5 - cy) / ry, q = Math.pow(Math.abs(u), p) + Math.pow(Math.abs(v), p); if (q > 1 || o.cut && !o.cut(x + .5 - OX, y + .5 - OY)) continue;
      set(x, y, o.flat ? hx(R[2]) : tone(R, u * Lx + v * Ly + Math.sqrt(Math.max(0, 1 - q)) * Lz)); } }
  // tube along points, r = half thickness
  function tube(pts, r, R, from, to){ const seg = pts.slice(1).map((b, i) => { const a = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || .01; return { a, b, l }; }), all = seg.reduce((t, s) => t + s.l, 0); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    pts.forEach(q => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
    for (let y = Math.floor(y0 - r); y <= y1 + r; y++) for (let x = Math.floor(x0 - r); x <= x1 + r; x++){ let best = 1e9, at = 0, nx = 0, ny = 0, run = 0;
      for (const s of seg){ const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((x + .5 - s.a[0]) * dx + (y + .5 - s.a[1]) * dy) / (s.l * s.l))), ex = x + .5 - s.a[0] - dx * t, ey = y + .5 - s.a[1] - dy * t, d = Math.hypot(ex, ey); if (d < best){ best = d; at = (run + s.l * t) / all; nx = ex / r; ny = ey / r; } run += s.l; }
      if (best > r || at < (from || 0) || at > (to === undefined ? 1 : to)) continue; set(x + OX, y + OY, tone(R, nx * Lx + ny * Ly + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * Lz)); } }
  const dots = (x, y, rows, pal) => rows.forEach((r, j) => [...r].forEach((c, i) => { if (pal[c]) set(Math.round(x + OX) + i, Math.round(y + OY) + j, hx(pal[c])); }));
  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  function hand(p, side, o){                                            // sleeve, cuff, paw; o.hold = 'ladle' | 'spoon'
    const S = [side * 16 + p.lean * .7, -25 + p.y], E = [(S[0] + o.x) / 2 + side * (o.bend === undefined ? 7 : o.bend), (S[1] + o.y) / 2 + 4], T = [o.x, o.y];
    if (o.hold === 'ladle'){ const a = o.a || 0, dx = Math.sin(a), dy = -Math.cos(a); begin(1, 1); tube([[T[0] - dx * 3, T[1] - dy * 3], [T[0] + dx * 15, T[1] + dy * 15]], 1.3, STEEL); begin(1, 1); blob(T[0] + dx * 18, T[1] + dy * 18, 6, 5, STEEL); if (o.full){ begin(2, 1); blob(T[0] + dx * 18, T[1] + dy * 18 - 3, 5.5, 4.5, CREAM); } }
    begin(1, 1); tube([S, E, T], 5.6, COAT, 0, .78); begin(1, 1); tube([S, E, T], 6, PINK, .7, .84); begin(1, 1); blob(T[0], T[1], 6.4, 6, FUR);
    if (o.pads){ begin(0, 1); blob(T[0], T[1] + 1.4, 2.6, 2, EAR, { flat: 1 }); [[-3, -2], [0, -3.4], [3, -2]].forEach(q => blob(T[0] + q[0], T[1] + q[1], 1.1, 1.1, EAR, { flat: 1 })); }
    else { begin(0, 1); [-2, 1].forEach(q => dots(T[0] + q - .5, T[1] + 2.5, ['a', 'a'], { a: '#A9B4EC' })); } }
  /* pose: y (up = minus), sq (squash), lean, head [dx, dy], hat (lift), look [dx, dy], eye open|blink|happy|wink|wide, mouth smile|open|o|yum, L / R = {x, y, …} paws, front */
  function paint(p){
    col.fill(0); id.fill(0); no = 0; p = Object.assign({ y: 0, sq: 0, lean: 0, head: [0, 0], hat: 0, tilt: 0, look: [0, 0], eye: 'open', mouth: 'smile', L: { x: -20, y: -4 }, R: { x: 20, y: -4 } }, p);
    const y = p.y, X = p.lean, hX = X + p.head[0], hY = y + p.head[1] + p.sq * 5, wide = 1 + p.sq * .1, tall = 1 - p.sq * .1;
    if (p.L.back) hand(p, -1, p.L); if (p.R.back) hand(p, 1, p.R);
    // jacket
    begin(); blob(X * .5, -4 + y, 21 * wide, 31, COAT, { p: 2.5 });
    begin(0); for (let j = -26; j < 6; j++) set(Math.round(OX + X * .5), Math.round(OY + j + y), 0xC9BCEB);
    [-22, -14, -6].forEach(j => [-6, 6].forEach(i => { begin(2); blob(X * .5 + i, j + y, 1.9, 1.9, GOLD, { flat: 1 }); }));
    // neckerchief
    begin(); blob(X * .7 - 3.6, -25 + y, 3, 4.6, PINK); begin(); blob(X * .7 + 3.6, -25 + y, 3, 4.6, PINK); begin(); blob(X * .7, -32 + hY * .5 + y * .5, 15, 5, PINK); begin(); blob(X * .7, -28.6 + y, 3, 2.7, PINK);
    // ears, head
    [-1, 1].forEach(s => { begin(); blob(hX + s * 17.5, -64 + hY, 7, 7, FUR); begin(0); blob(hX + s * 17.5, -63.5 + hY, 3.7, 3.9, EAR, { flat: 1 }); });
    begin(); blob(hX, -50 + hY, 24 * wide, 18 * tall, FUR, { p: 2.35 });
    const fx = hX + p.look[0] * 2, fy = hY + p.look[1] * 1.5;
    begin(0); [-1, 1].forEach(s => blob(fx + s * 16, -44 + fy, 3.6, 2.2, ['', '', '#FFB0CB'], { flat: 1 }));
    begin(0); blob(fx, -43.2 + fy, 9.6, 6.6, CREAM, { flat: 1 });
    // eyes
    const ey = -54 + fy, E = p.eye; begin(0);
    [-1, 1].forEach(s => { const x = fx + s * 10, k = E === 'wink' ? (s > 0 ? 'happy' : 'open') : E;
      if (k === 'happy') dots(x - 3, ey, ['..###..', '.#####.', '##...##', '#.....#'], { '#': INK });
      else if (k === 'blink') dots(x - 3, ey + 3, ['#.....#', '.#####.'], { '#': INK });
      else { const t = k === 'wide' ? 1 : 0; dots(x - 2 + Math.round(p.look[0]), ey - t + Math.round(p.look[1] * .6), t ? ['.###.', '#####', '#####', '#####', '#####', '#####', '#####', '.###.'] : ['.###.', '#####', '#####', '#####', '#####', '#####', '.###.'], { '#': INK }); dots(x - 1 + Math.round(p.look[0]), ey + 1 - t + Math.round(p.look[1] * .6), ['aa', 'a.', '..', '..'], { a: '#FFFFFF' }); } });
    // nose, mouth
    begin(0); blob(fx, -46.6 + fy, 4.2, 2.7, DARK, { flat: 1 }); dots(fx - 2, -48.4 + fy, ['aa'], { a: '#B9A6D4' });
    const my = -43.6 + fy; begin(0);
    if (p.mouth === 'open') dots(fx - 4, my, ['########', '#rrrrrr#', '.#rppr#.', '..####..'], { '#': INK, r: '#B4123F', p: '#FF8FB0' });
    else if (p.mouth === 'o') dots(fx - 2, my + .6, ['.##.', '#rr#', '#rr#', '.##.'], { '#': INK, r: '#B4123F' });
    else if (p.mouth === 'yum') dots(fx - 4, my, ['#..##..#', '.##.pp##', '....pp..'], { '#': INK, p: '#FF6F9C' });
    else dots(fx - 4, my, ['#..##..#', '.##..##.'], { '#': INK });
    // the tall hat
    const hy = hY - p.hat, tx = p.tilt; begin(); blob(hX - 9.5 + tx, -79 + hy, 10, 9, COAT); begin(2); blob(hX + 9.5 + tx, -79 + hy, 10, 9, COAT); begin(2); blob(hX + tx, -83 + hy, 12.5, 10.5, COAT);
    begin(1); blob(hX + tx * .4, -69 + hy, 14.5, 5.4, PINK, { p: 4 }); begin(0); dots(hX + tx * .4 - 3.5, -72.4 + hy, ['...a...', '..aaa..', 'aaaaaaa', '.aaaaa.', '.aa.aa.'], { a: '#FFD23F' });
    if (!p.L.back) hand(p, -1, p.L); if (!p.R.back) hand(p, 1, p.R);
    if (p.heart){ const s = p.heart > 1 ? 1 : 0; begin(1, 1); const bx = fx + (p.hx || 0), by = (p.hy || -30); dots(bx - 6 - s, by - 5 - s, s ? ['..###....###..', '.##a##..#####.', '##a###########', '##############', '##############', '.############.', '..##########..', '...########...', '....######....', '.....####.....', '......##......'] : ['..##....##..', '.#a##..####.', '#a##########', '############', '############', '.##########.', '..########..', '...######...', '....####....', '.....##.....'], { '#': '#FF3F86', a: '#FFC2DA' }); }
    return out(p); }
  // ink round the outside, lines where one part lies on another
  function out(){ const im = new Int32Array(W * H).fill(-1), front = new Uint8Array(W * H), ink = hx(INK);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const i = y * W + x, a = id[i]; let c = a ? col[i] : -1, f = arm[a];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const b = id[Y * W + X]; if (!b || b === a) continue; if (!a){ c = ink; f = f || arm[b]; } else if (b > a && ln[b]){ if (ln[b] === 1){ c = ink; f = f || arm[b]; break; } c = LINE[ln[b]]; } }
      im[i] = c; front[i] = f; }
    return { px: im, front, w: W, h: H, ox: OX, oy: OY }; }
  // as a picture (for the logo)
  function canvas(p, cut){ const s = paint(p), c = document.createElement('canvas'); c.width = s.w; c.height = s.h; const g = c.getContext('2d'), d = g.createImageData(s.w, s.h); s.px.forEach((v, i) => { if (v < 0 || cut !== undefined && !s.front[i] && (i / s.w | 0) >= s.oy + cut) return; d.data[i * 4] = v >> 16; d.data[i * 4 + 1] = v >> 8 & 255; d.data[i * 4 + 2] = v & 255; d.data[i * 4 + 3] = 255; }); g.putImageData(d, 0, 0); return c; }
  return { paint, canvas, HEART };
})();

/* ---- the show: he makes every bowl of the order, serves them, and greets people who come back ----
   Everything is a function of one clock, so a tap can jump straight to the end. */
const Chef = (() => {
  const hx = h => parseInt(h.slice(1), 16), clamp = v => Math.max(0, Math.min(1, v)), seg = (t, a, b) => clamp((t - a) / (b - a)), io = u => u * u * (3 - 2 * u), out = u => 1 - (1 - u) * (1 - u), mix = (a, b, u) => a + (b - a) * u;
  const SIZE = { 1: [66, 58, .89], 2: [58, 51, .78], 3: [52, 46, .7], 4: [46, 41, .62] }, WORK = [50, 44, .67], LAST = 4;      // bowl pictures: empty cup, yogurt, two steps of toppings, finished
  const job = makeRenderer(new Function('R32', 'Bowls', 's', `const b=Bowls.full(s.id,s.looks),o=Object.assign({bowl:s.bowl,ss:3,pitch:24},s.o);if(!s.n)return R32.render(o);if(s.n===1)return R32.render(Object.assign(o,{dish:'dish'}));
    const cr=b.items.filter(x=>x.s.kind==='crumb'),so=b.items.filter(x=>x.s.kind!=='crumb'),end=s.n===${LAST};return R32.render(Object.assign(o,{dish:b.dish,items:so.slice(0,Math.ceil(so.length*(s.n-1)/${LAST - 1})).concat(cr)},end&&b.syrup?{syrup:b.syrup}:{}))`));
  const pic = {}, bowlPic = (it, n, S) => { const looks = Art.looksOf(it.fruits), cup = Art.cupOf(it.id), key = [it.id, Art.lk(looks), n, S[0], JSON.stringify(cup)].join('|'); if (!pic[key]){ pic[key] = {}; job({ id: it.id, looks, n, bowl: cup, o: { w: S[0], h: S[1], k: S[2], cx: S[0] / 2, cy: S[1] * .51 } }).then(im => { const px = new Int32Array(im.w * im.h).fill(-1); for (let i = 0; i < px.length; i++) if (im.data[i * 4 + 3]) px[i] = im.data[i * 4] << 16 | im.data[i * 4 + 1] << 8 | im.data[i * 4 + 2]; pic[key] = { px, w: im.w, h: im.h }; }); } return pic[key].px ? pic[key] : null; };
  // little things that fly about
  const ROUND = ['..####..', '.#oooo#.', '#owwooo#', '#owooos#', '#ooooos#', '#ooosss#', '.#ssss#.', '..####..'], APPLE = ['...##...', '..#gg##.', '.#oooo#.', '#owooos#', '#ooooos#', '#ooosss#', '.#ssss#.', '..####..'], BAR = ['.########.', '#owwooooo#', '#oosoosoo#', '#oooooooo#', '#ssssssss#', '.########.'], SLICE = ['..####..', '.#oooo#.', '#owwwoo#', '#owsswo#', '#oowwoo#', '.#ssss#.', '..####..'], STAR = ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'];
  const pal = c => ({ '#': hx(INK), o: hx(c), s: hx(mixHex(c, INK, .32)), w: 0xFFFFFF, g: 0x3FBF5A });
  function toss(it){ const id = String(it.id).split('#')[0], fr = Art.looksOf(it.fruits).map(L => [L.shape === 'apple' ? APPLE : L.shape === 'banana' ? SLICE : ROUND, pal(L.color)]), bis = [BAR, pal('#F0962E')], ore = [ROUND, pal('#5A4778')], ban = [SLICE, pal('#FFEFA0')];
    if (id === 'NOF') return []; if (id === 'BAN') return [ban, ban, ban, ban, ban]; const x = id === 'BIS' ? [bis] : id === 'ORE' ? [ore] : id === 'SAN' ? [bis, bis] : [], a = x.concat(fr.length ? fr : [[ROUND, pal('#3558E8')], [ROUND, pal('#9BE02E')]]); while (a.length < 5) a.push(a[x.length + (a.length - x.length) % Math.max(1, fr.length || 2)]); return a.slice(0, 6); }
  const SAY = (no, cups) => no >= 30 ? 'ขาประจำตัวจริง!\nขอบคุณมากน้า~' : no > 3 ? `ครั้งที่ ${no} แล้ว!\nขาประจำตัวจริง~` : no === 3 ? 'ครั้งที่ 3 แล้ว!\nรักเลยน้า~' : no === 2 ? 'มาอีกแล้ว!\nดีใจจังเลย~' : cups >= 5 ? `จัดเต็ม ${cups} ถ้วย!\nขอบคุณน้า~` : 'เสร็จแล้ว!\nทานให้อร่อยน้า~';
  const HI = ['เย้!', 'หม่ำๆ~', 'ทำสดทุกถ้วย!', 'ไว้มาอีกน้า~']; let cur = null;

  /* o = { items: [{id, name, label, qty, fruits}], more, cups, no: which order this is for the customer, seen: already watched, hud, onDone } */
  function mount(stage, o){
    if (cur) cur.dead = true; stage.classList.add('chef', 'cooking'); stage.classList.remove('tall');        // first: the class sets the height measured below
    const N = o.items.length, S = SIZE[N], me = cur = { dead: false }, W = Math.ceil((stage.clientWidth || 390) / 2), H = Math.ceil((stage.clientHeight || 344) / 2), B = H - 71, mid = Math.round(W / 2), half = W / 2;
    stage.innerHTML = Scene.html('chef') + `<div class="rs-title"></div><canvas class="ch-cv" width="${W}" height="${H}"></canvas><div class="ch-now"></div><div class="ch-tags"></div><div class="ch-say" hidden></div><div class="rs-hud">${o.hud}</div>`;
    const cv = stage.querySelector('.ch-cv'), g = cv.getContext('2d'), im = new ImageData(W, H), px = new Uint32Array(im.data.buffer), title = stage.querySelector('.rs-title'), now = stage.querySelector('.ch-now'), tags = stage.querySelector('.ch-tags'), say = stage.querySelector('.ch-say');
    const T0 = .5, D = [0, 2.5, 1.9, 1.5, 1.25][N], F = T0 + N * D, gap = Math.min(N === 4 ? 47 : 62, (W - S[0] - 4) / Math.max(1, N - 1)), slot = i => N === 1 ? 33 : N === 2 ? (i ? 1 : -1) * Math.min(66, half - S[0] / 2 - 2) : Math.round((i - (N - 1) / 2) * gap);
    const flying = o.items.map(toss), pose = Math.min(4, Math.max(1, o.no)) , bx1 = N === 1 ? -Math.min(33, half - 46) : 0, cheerAt = { t: -9 }; let t = -.2, last = 0, held = 0, shown = '', fin = false, f = 0;
    o.items.forEach((it, i) => { for (let n = 0; n <= LAST; n++) bowlPic(it, n, WORK); }); o.items.forEach(it => bowlPic(it, LAST, S));

    /* --- pixels --- */
    const abgr = c => 0xFF000000 | (c & 255) << 16 | c & 0xFF00 | c >> 16, dot = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = abgr(c); };
    const sprite = (rows, P, x, y) => { x = Math.round(x - rows[0].length / 2); y = Math.round(y - rows.length / 2); rows.forEach((r, j) => { for (let i = 0; i < r.length; i++){ const c = P[r[i]]; if (c !== undefined) dot(x + i, y + j, c); } }); };
    const image = (p, x, y, sx, sy, cut) => { if (!p) return; sx = sx || 1; sy = sy || 1; const w = Math.round(p.w * sx), h = Math.round(p.h * sy), x0 = Math.round(x - w / 2), y0 = Math.round(y - h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){ const c = p.px[Math.floor(j / sy) * p.w + Math.min(p.w - 1, Math.floor(i / sx))]; if (c >= 0 && (cut === undefined || y0 + j < cut)) dot(x0 + i, y0 + j, c); } };
    const shade = (x, y, r) => { for (let j = -3; j <= 3; j++) for (let i = -r; i <= r; i++) if (i * i / r / r + j * j / 9 <= 1) dot(x + i, y + j, 0xF7B9D1); };
    const star = (x, y, n, c) => { for (let e = 0; e <= n; e++){ dot(x + e, y, c); dot(x - e, y, c); dot(x, y + e, c); dot(x, y - e, c); } if (n > 2) [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(d => dot(x + d[0], y + d[1], c)); };
    // tub of yogurt and crate of fruit, painted once
    const small = (w, h, fn) => { const p = new Int32Array(w * h).fill(-1), r = (x, y, a, b, c) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (i >= 0 && j >= 0 && i < w && j < h) p[j * w + i] = typeof c === 'string' ? hx(c) : c; }; fn(r, p, w); return { px: p, w, h }; };
    const tub = small(28, 30, r => { const dome = j => Math.round(11 * Math.sqrt(1 - Math.pow((j - 8) / 9, 2))); for (let j = 0; j < 9; j++) r(14 - dome(j) - 1, j, 2 * dome(j) + 2, 1, INK); for (let j = 1; j < 10; j++){ const a = dome(j - 1); r(14 - a, j, 2 * a, 1, '#FFFFFF'); r(14 + a - 5, j, 5, 1, '#CFD8FF'); }
      r(7, 4, 7, 1, '#CFD8FF'); r(0, 9, 28, 5, INK); r(1, 10, 26, 3, '#FFFFFF'); r(20, 10, 7, 3, '#CFD8FF'); for (let j = 14; j < 30; j++){ const s = Math.floor((j - 14) / 6); r(1 + s, j, 26 - 2 * s, 1, INK); if (j < 29){ r(2 + s, j, 24 - 2 * s, 1, '#38B6FF'); r(2 + s, j, 3, 1, '#A9E6FF'); r(21 - s, j, 5, 1, '#1B7FC0'); } } r(8, 17, 12, 9, '#FFFFFF'); ['.##.##.', '#######', '.#####.', '..###..', '...#...'].forEach((q, y) => [...q].forEach((c, x) => c === '#' && r(10 + x + (x > 6 ? 0 : 0), 19 + y, 1, 1, '#FF3F86'))); });
    const cols = [...new Set([].concat(...o.items.map(it => Art.looksOf(it.fruits).map(L => L.color))))].slice(0, 4), heap = cols.length ? cols : ['#3558E8', '#9BE02E', '#C2185B'];
    const crate = small(32, 28, (r, p, w) => { const put = (x, y, c) => { const P = pal(c); ROUND.forEach((q, j) => [...q].forEach((k, i) => { if (P[k] !== undefined) r(x + i, y + j, 1, 1, P[k]); })); }; [[6, 1], [13, 0], [19, 2], [1, 6], [8, 5], [15, 6], [22, 6]].forEach((q, i) => put(q[0], q[1], heap[i % heap.length]));
      r(0, 12, 32, 16, INK); [13, 18, 23].forEach(y => { r(1, y, 30, 4, '#FFB04A'); r(1, y, 30, 1, '#FFD893'); r(1, y + 3, 30, 1, '#D9791E'); }); [4, 25].forEach(x => { r(x, 13, 3, 14, '#E8902E'); r(x + 1, 15, 1, 1, INK); r(x + 1, 24, 1, 1, INK); }); });
    // the counter
    const bulbs = []; for (let x = 5; x < W; x += 11) bulbs.push(x);
    const counter = () => { for (let y = B; y < H; y++) for (let x = 0; x < W; x++){ const j = y - B; px[y * W + x] = abgr(j === 0 || j === 17 || j === 26 ? 0x3A1F4E : j < 3 ? 0xFFFFFF : j < 17 ? 0xFFE0EC : j < 20 ? 0xFF93BE : j < 24 ? 0xF5357F : j < 26 ? 0xB0145A : ((x + 6 >> 3) + (j - 27 >> 3)) & 1 ? 0xFF6CA4 : 0xFF82B3); }
      bulbs.forEach((x, i) => { const on = (i + (f >> 1)) % 3 === 0, a = on ? 0xFFFFFF : 0xFFD23F, b = on ? 0xFFF6C2 : 0xF0860C; dot(x, B + 20, a); dot(x + 1, B + 20, a); dot(x, B + 21, b); dot(x + 1, B + 21, b); }); };
    const bear = (p, x) => { const s = Bear.paint(p), x0 = Math.round(mid + x) - s.ox, y0 = B - s.oy; for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++){ const k = j * s.w + i, c = s.px[k]; if (c >= 0 && (j < s.oy || s.front[k] && !p.hide)) dot(x0 + i, y0 + j, c); } };

    /* --- moments --- */
    // paws and face while making bowl number i; u runs 0 → 1
    function cooking(u, i){
      const K = flying[i].length, p = { y: 0, look: [0, 1], eye: 'open', mouth: 'smile' };
      // right paw: ladle — into the tub, over the bowl, tip
      const k = [[0, 24, -12, .5], [.08, 30, -34, 1.5], [.15, 31, -28, 2.3], [.21, 31, -28, 2.3], [.27, 28, -44, .6], [.33, 25, -33, -1], [.36, 24, -32, -1.2], [.41, 23, -34, -2.2], [.47, 24, -34, -2.2], [.55, 28, -14, .5], [1, 28, -14, .5]];
      let n = 0; while (n < k.length - 2 && k[n + 1][0] <= u) n++; const v = io(seg(u, k[n][0], k[n + 1][0])), q = [1, 2, 3].map(e => mix(k[n][e], k[n + 1][e], v)); p.R = { x: q[0], y: q[1], a: q[2], hold: 'ladle', full: u > .18 && u < .41, bend: 5 };
      if (u < .24){ p.look = [1, .4]; p.lean = 3; p.mouth = 'smile'; } else if (u < .48){ p.look = [.4, 1]; p.head = [2, 1]; p.mouth = 'o'; }
      // left paw: tosses the toppings one after another
      const w = seg(u, .44, .8); p.L = { x: -24, y: -8 };
      if (K && w > 0 && w < 1){ const c = (w * K) % 1, up = c < .45 ? io(c / .45) : 1 - io((c - .45) / .55); p.L = { x: mix(-33, -27, up), y: mix(-17, -46, up), bend: 6 }; p.look = c < .5 ? [-1, .2] : [-.2, .9]; p.head = [-1, up > .5 ? -1 : 0]; p.mouth = 'open'; }
      if (!K && w > 0 && w < 1) p.head = [Math.round(Math.sin(w * 18)), 0];
      if (u > .84){ p.eye = 'happy'; p.mouth = 'open'; p.y = -4 * Math.sin(seg(u, .84, .93) * Math.PI); p.R = { x: 26, y: -10 }; p.L = { x: -26, y: -10 };
        if (i < N - 1 && u > .92){ const s = seg(u, .92, 1); p.lean = 6 * s; p.L = { x: mix(-20, 8, s), y: -10 }; p.R = { x: mix(22, 44, s), y: -12 }; p.y = 0; } }
      return p; }
    function drawBowl(u, i){
      const it = o.items[i], K = flying[i].length; let x = mid, y = B + 10, sx = 1, sy = 1, n = u < .47 ? 0 : 1;
      if (u < .07) y -= 90 * (1 - Math.pow(u / .07, 2)); else if (u < .12){ const s = Math.sin(seg(u, .07, .12) * Math.PI); sx = 1 + .12 * s; sy = 1 - .16 * s; }
      let landed = 0; if (K) for (let e = 0; e < K; e++) if (u > .50 + e * .33 / K + .13) landed++; if (n){ n = K ? 1 + Math.floor(landed / K * (LAST - 1) + .01) : u > .62 ? LAST : 1; }
      if (u > .47 && u < .52){ const s = Math.sin(seg(u, .47, .52) * Math.PI); sx = 1 + .08 * s; sy = 1 - .1 * s; }
      if (i < N - 1 && u > .93) x += (half + 40) * Math.pow(seg(u, .93, 1), 2);
      if (u > .07) shade(x, y - 1, 20); image(bowlPic(it, n, WORK) || bowlPic(it, Math.max(0, n - 1), WORK) || bowlPic(it, 0, WORK), x, y, sx, sy);
      // yogurt falling from the ladle, then a splash
      if (u > .40 && u < .47){ const v = seg(u, .40, .47); for (let e = 0; e < 5; e++) for (let a = -2; a <= 2; a++) dot(mid + 8 - v * 4 + a, B - 28 + v * 18 + e, Math.abs(a) === 2 ? 0x9FA6EE : 0xFFFFFF); }
      const sp = (at, c) => { const v = seg(u, at, at + .06); if (v > 0 && v < 1) for (let e = 0; e < 7; e++){ const a = Math.PI * (1.08 + e / 7 * .84); const r = 8 + 13 * v; dot(mid + Math.cos(a) * r * 1.3, B - 12 + Math.sin(a) * r, c); dot(mid + Math.cos(a) * r * 1.3 + 1, B - 12 + Math.sin(a) * r, c); } }; sp(.47, 0xFFFFFF);
      flying[i].forEach((s, e) => { const a = .50 + e * .33 / K, v = seg(u, a, a + .13); if (v > 0 && v < 1) sprite(s[0], s[1], mid - 30 + (30 + (e % 3 - 1) * 7) * v, B - 50 - 58 * v * (1 - v) * 1.5 + 30 * v * v); sp(a + .13, 0xFFE032); });
      if (u > .84 && u < .97) [[-24, -26, 0], [22, -32, .03], [4, -42, .06], [28, -12, .02]].forEach(q => { const v = seg(u, .84 + q[2], .92 + q[2]); if (v > 0 && v < 1) star(mid + q[0], B + q[1], Math.round(4 * Math.sin(v * Math.PI)), 0xFFFFFF); }); }
    // the last pose; it depends on how many times this customer has ordered
    function ending(q){
      const p = { look: [0, 0] }, hop = u => -Math.sin(clamp(u) * Math.PI), beat = Math.floor(q * 2) % 2, high = N > 2 ? -4 * io(seg(q, .1, .4)) : 0, hand = N === 1 ? { x: 35, y: -24 - beat, pads: 1, bend: 2 } : { x: 25, y: -9 };
      const big = q < 1.5 || t - cheerAt.t < .9, c = t - cheerAt.t < .9 ? t - cheerAt.t : q;
      if (q < .16 && t - cheerAt.t > .9){ p.sq = q / .16; p.L = { x: -22, y: -6 }; p.R = { x: 22, y: -6 }; p.eye = 'happy'; }
      else if (big){ p.y = 9 * hop((c - .1) / .4) + 4 * hop((c - .55) / .25); p.eye = 'happy'; p.mouth = 'open'; p.L = { x: -31, y: -48 + 4 * beat, pads: 1 }; p.R = { x: 31, y: -48 + 4 * (1 - beat), pads: 1 }; p.hat = p.y < -4 ? 3 : 0; }
      else { const r = q - 1.5; p.y = r % 1.6 < .8 ? 0 : 1; p.eye = r % 3 > 2.86 ? 'blink' : 'open'; p.L = { x: -25, y: -9 }; p.R = hand; if (N === 1) p.look = r % 5 < 3 ? [0, 0] : [1, .5];
        if (pose === 2){ p.L = { x: -31 + (Math.floor(r * 5) % 2 ? 4 : -2), y: -57, pads: 1, bend: 5 }; p.eye = r % 3 < 1.2 ? 'wink' : p.eye; p.mouth = 'open'; p.tilt = Math.floor(r * 2.5) % 2; }
        if (pose === 3){ p.L = { x: -8, y: -19, bend: 12 }; p.R = { x: 8, y: -19, bend: 12 }; p.heart = 1 + Math.floor(r * 2.5) % 2; p.hy = -15; p.eye = 'happy'; if (N > 2){ p.heart = 0; p.L = { x: -21, y: -39, bend: 9 }; p.R = { x: 21, y: -39, bend: 9 }; p.tilt = beat; } }
        if (pose === 4){ const v = r % 2.6, u = seg(v, .3, 1.3); p.hat = Math.round(9 * Math.sin(u * Math.PI)); p.tilt = u > 0 && u < 1 ? [0, 2, 0, -2][Math.floor(u * 8) % 4] : 0; p.L = { x: -24, y: u > 0 && u < 1 ? -71 : -62, bend: 9 }; p.eye = u > 0 && u < 1 ? 'happy' : p.eye; p.mouth = 'open'; } }
      p.y = (p.y || 0) + high; return p; }

    function draw(){
      px.fill(0); f++;
      if (!fin){
        const u0 = seg(t, 0, .34), i = Math.min(N - 1, Math.floor(Math.max(0, t - T0) / D)), u = (t - T0) / D - i;
        const rise = 110 * (1 - out(u0)); let p = u < 0 ? { y: rise, hide: rise > 14, eye: 'happy', mouth: 'open', L: { x: -30, y: -46 + rise, pads: 1 }, R: { x: 30, y: -46 + rise, hold: 'ladle', a: .2 } } : cooking(u, i);
        counter(); behind(p, 0, rise); const pr = B + 6 + 34 * (1 - out(seg(t, .1, .4))); image(tub, mid + 46, pr, 1, 1, B + 6); image(crate, mid - 46, pr, 1, 1, B + 6);
        if (u >= 0) drawBowl(u, i);
        const m = u < 0 ? '' : i + ''; if (m !== shown){ shown = m; const it = o.items[+m]; now.innerHTML = m === '' ? '' : `<b>${esc(it.label)}${it.qty > 1 ? ' ×' + it.qty : ''}</b>${N > 1 ? `<i>${+m + 1}/${N}</i>` : ''}`; }
      } else {
        const q = t - F; counter(); behind(ending(q), bx1 * io(seg(q, .08, .42)), 0);
        const sink = B + 6 + 34 * io(seg(q, 0, .22)); if (sink < B + 38){ image(tub, mid + 46, sink, 1, 1, B + 6); image(crate, mid - 46, sink, 1, 1, B + 6); }
        o.items.forEach((it, i) => { const own = i === N - 1, a = own ? .06 : .14 + i * .1, v = seg(q, a, a + .36), x1 = mid + slot(i), side = slot(i) < 0 || N > 2 && i < N / 2 - .6 ? -1 : 1, x0 = own ? mid : mid + side * (half + 40); if (!own && v <= 0) return;
          const x = mix(x0, x1, v), y = mix(B + 10, B + 14, v) - 30 * 4 * v * (1 - v), l = seg(q, a + .36, a + .5), s = l > 0 && l < 1 ? Math.sin(l * Math.PI) : 0, w = q > 2 && q % 6 < .9 ? Math.max(0, Math.sin((q % 6 - i * .12) / .3 * Math.PI)) * (q % 6 > i * .12 && q % 6 < i * .12 + .3 ? 4 : 0) : 0;
          if (v >= 1) shade(x1, B + 13, Math.round(S[0] * .4)); image(v < .35 && own ? bowlPic(it, LAST, WORK) : bowlPic(it, LAST, S) || bowlPic(it, LAST, WORK), x, y - w, 1 + .1 * s, 1 - .12 * s); });
        if (pose === 3 || t - cheerAt.t < 1.2) for (let e = 0; e < 3; e++){ const v = ((t - (t - cheerAt.t < 1.2 ? cheerAt.t : F)) / 1.5 + e / 3) % 1; if (q > .5) sprite(Bear.HEART, { '#': e % 2 ? 0xFF93BE : 0xFF3F86 }, mid + bx1 + (e - 1) * 30 + Math.sin(v * 7 + e) * 3, B - 62 - 40 * v); }
      }
      g.putImageData(im, 0, 0); }
    // he stands behind the counter: only paws come in front of it
    function behind(p, x, drop){ bear(p, x); }

    /* --- running it --- */
    function finale(quiet){ if (fin) return; fin = true; t = Math.max(t, F); if (quiet) t = F + 9;
      stage.classList.remove('cooking'); now.innerHTML = ''; title.innerHTML = Logo.img('line', 'ORDER COMPLETE!'); title.classList.remove('soft');
      tags.className = 'ch-tags n' + N; tags.innerHTML = o.items.map((it, i) => `<span style="left:${(mid + slot(i)) * 2}px;--i:${i}"><b class="rs-name">${esc(it.label)}</b>${it.qty > 1 ? `<em class="rs-qty" style="margin-left:${S[0] * .5}px">×${it.qty}</em>` : ''}</span>`).join('') + (o.more ? `<u class="rs-more">+${o.more}</u>` : '');
      say.innerHTML = esc(SAY(o.no, o.cups)).replace('\n', '<br>'); say.className = 'ch-say' + (N === 1 ? ' solo' : ''); say.hidden = false; place(); if (o.onDone) o.onDone(quiet); }
    const place = () => { const w = stage.clientWidth, x = w / 2 + (N === 1 ? bx1 * 2 + 50 : 48); say.style.left = Math.max(4, Math.min(x, w - 6 - say.offsetWidth)) + 'px'; };        // beside his head, never off the screen
    function step(){
      if (me.dead || !stage.isConnected || !cv.isConnected) return; const n = performance.now(), dt = Math.min(.13, (n - last) / 1000); last = n;
      const r = stage.getBoundingClientRect(), seen = !document.hidden && r.bottom > 0;
      if (seen){ const i = Math.min(N - 1, Math.floor(Math.max(0, t - T0) / D)); let go = true;
        if (!fin && t >= T0 && held < 2){ if (!bowlPic(o.items[i], 0, WORK) || !bowlPic(o.items[i], 1, WORK)){ held += dt; go = false; } }          // slow phone: wait for the cup to be painted
        if (go) t += dt; if (!fin && t >= F) finale(); draw(); }
      setTimeout(step, seen ? fin && t - F > 2 && t - cheerAt.t > 1.2 ? 125 : 62 : 400); }
    stage.onclick = () => { if (!fin) return finale(); if (t - F > 1.2 && t - cheerAt.t > 1){ cheerAt.t = t; say.textContent = HI[f % HI.length]; say.classList.remove('hi'); void say.offsetWidth; say.classList.add('hi'); place(); } };
    title.innerHTML = Logo.img('line', 'NOW COOKING'); title.classList.add('soft'); last = performance.now();
    if (REDUCE || o.seen){ finale(true); const wait = () => { if (me.dead || !stage.isConnected) return; draw(); if (o.items.some(it => !bowlPic(it, LAST, S))) setTimeout(wait, 80); else if (!REDUCE) step(); }; wait(); } else step(); }
  return { mount };
})();
