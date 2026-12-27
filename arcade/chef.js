/* ---- the show: he makes every bowl of the order, serves them, and greets people who come back ----
   Everything is a function of one clock, so a tap can jump straight to the end. */
const Act = (() => {
  // a pose is numbers + a few words; every key names only what differs from standing still
  const BASE = { x: 0, y: 0, lean: 0, tw: 0, sq: 0, shL: 0, shR: 0, head: { x: 0, y: 0, rot: 0, turn: 0, nod: 0 }, look: [0, 0], eye: 'open', brow: 0, browUp: 0, mouth: 'smile', blush: .4, hat: { x: 0, y: 0, rot: 0, sq: 0 }, ear: { l: 0, r: 0 }, scarf: 0,
    L: { x: -25, y: -3, hand: 'rest' }, R: { x: 25, y: -3, hand: 'rest', a: .5 } };
  const isO = v => v && typeof v === 'object' && !Array.isArray(v);
  const over = (a, b) => { const o = Object.assign({}, a); for (const k in b) o[k] = isO(b[k]) && isO(a[k]) ? over(a[k], b[k]) : b[k]; return o; };
  const mix = (a, b, v) => { if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * v; if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => mix(x, b[i], v)); if (isO(a) && isO(b)){ const o = {}; for (const k in a) o[k] = k in b ? mix(a[k], b[k], v) : v < .5 ? a[k] : undefined; for (const k in b) if (!(k in a) && v >= .5) o[k] = b[k]; return o; } return v < .5 ? a : b; };
  // a paw is either lying ON the table edge (drawn in front of it) or somewhere behind it; it may only change sides while it is lifted clear of the edge
  const lies = a => a.on !== undefined ? a.on : (a.hand || 'rest') === 'rest' && a.y > -12 && a.y <= 4, sides = p => { p.L = Object.assign({}, p.L, { on: lies(p.L) }); p.R = Object.assign({}, p.R, { on: lies(p.R) }); return p; };
  const clamp1 = v => Math.max(0, Math.min(1, v));
  const blend = (a, b, v) => { const o = mix(a, b, v); for (const k of ['L', 'R']) if (!!lies(a[k]) !== !!lies(b[k])){ o[k].on = v < .5 ? lies(a[k]) : lies(b[k]); const w = Math.sin(clamp1(v) * Math.PI); o[k].y -= Math.max(0, (a[k].y + b[k].y) / 2 + 12) * w; o[k].x += (k === 'L' ? -1 : 1) * 6 * w; } return o; };
  // move him down when there is no room above: raised paws come along, paws near the edge stay clear of it
  const lower = (p, d) => { p.y += d; for (const k of ['L', 'R']) if (!lies(p[k])) p[k] = Object.assign({}, p[k], { y: p[k].y > -10 ? p[k].y : Math.min(-10, p[k].y + d) }); };
  // may this sprite pixel be drawn below the edge?
  const inFront = (f, p) => !!(f & 1 && lies(p.L) || f & 2 && lies(p.R));
  const EASE = { io: u => u * u * (3 - 2 * u), out: u => 1 - Math.pow(1 - u, 3), in: u => u * u * u, lin: u => u, back: u => { const c = 1.9, w = u - 1; return 1 + (c + 1) * w * w * w + c * w * w; }, hit: u => 1 - Math.pow(1 - u, 5) };
  // keys = [[time, pose, ease into it], …]
  const track = keys => { const K = keys.map(k => [k[0], sides(over(BASE, k[1])), EASE[k[2] || 'io']]); return u => { if (u <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (u < K[i][0]) return blend(K[i - 1][1], K[i][1], K[i][2]((u - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][1]; }; };
  // things that hang or stick out arrive late: compare the pose now with the pose a moment ago
  function alive(at, t){
    const p = over(BASE, at(t)), a = over(BASE, at(t - .07)), b = over(BASE, at(t - .15)), cl = (v, m) => Math.max(-m, Math.min(m, v)), X = q => q.x + q.lean + q.head.x + q.head.rot * 40;
    const vx = X(p) - X(a), vy = p.y - a.y, wx = X(p) - X(b);
    p.hat = { x: p.hat.x - cl(vx * .16, 2.5), y: p.hat.y - Math.max(0, cl(vy * .4, 4)), rot: p.hat.rot - cl(wx * .016, .2), sq: p.hat.sq + cl(-vy * .06, .5) };
    p.ear = { l: p.ear.l - cl(vx * .035 + vy * .03, .5), r: p.ear.r - cl(vx * .035 - vy * .03, .5) }; p.scarf = cl(p.scarf - wx * .11, 1);
    p.breath = .5 + .5 * Math.sin(t * 2.7); p.head = Object.assign({}, p.head, { rot: p.head.rot + Math.sin(t * 1.25) * .018 });
    // blinks at uneven moments, an ear flick now and then
    const n = Math.floor(t / 2.3), h = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1, k = t - n * 2.3 - h * 1.7; if (p.eye === 'open' && k > 0 && k < .15) p.eye = k < .04 || k > .11 ? 'half' : 'blink';
    if (h > .55 && k > .4 && k < .62) p.ear[h > .78 ? 'l' : 'r'] += Math.sin((k - .4) / .22 * Math.PI * 2) * .4;
    return p; }
  return { BASE, over, mix: blend, track, alive, EASE, lies, lower, inFront };
})();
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
    stage.innerHTML = Scene.html('chef') + `<div class="rs-title"></div><canvas class="ch-cv" width="${W}" height="${H}"></canvas><div class="ch-now"></div><div class="ch-tags"></div><div class="ch-say" hidden></div><div class="ch-skip">แตะเพื่อข้าม<i></i></div><div class="rs-hud">${o.hud}</div>`;
    const cv = stage.querySelector('.ch-cv'), g = cv.getContext('2d'), im = new ImageData(W, H), px = new Uint32Array(im.data.buffer), title = stage.querySelector('.rs-title'), now = stage.querySelector('.ch-now'), tags = stage.querySelector('.ch-tags'), say = stage.querySelector('.ch-say');
    const T0 = 1.15, D = [0, 3, 2.25, 1.8, 1.5][N] * (o.no >= 3 ? .5 : 1), F = T0 + N * D, gap = Math.min(N === 4 ? 47 : 62, (W - S[0] - 4) / Math.max(1, N - 1)), slot = i => N === 1 ? Math.min(38, half - 38) : N === 2 ? (i ? 1 : -1) * Math.min(66, half - S[0] / 2 - 2) : Math.round((i - (N - 1) / 2) * gap);
    const flying = o.items.map(toss), pose = Math.min(4, Math.max(1, o.no)), bx1 = N === 1 ? -Math.min(39, half - 59) : 0, cheerAt = { t: -9 }; me.duck = 0; me.away = false; me.say = say; let t = -.2, last = 0, held = 0, shown = '', fin = false, f = 0;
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
    const over = s => { for (let j = 0; j < s.oy - B + 1; j++) for (let i = 0; i < s.w; i++) if (s.px[j * s.w + i] >= 0) return s.oy - B + 1 - j; return 0; };      // rows of him above the picture
    const bear = (p, x) => { let s = Bear.paint(p), up = over(s); if (up){ Act.lower(p, up); s = Bear.paint(p); if (up = over(s)){ Act.lower(p, up); s = Bear.paint(p); } } const x0 = Math.round(mid + x) - s.ox, y0 = B - s.oy; for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++){ const k = j * s.w + i, c = s.px[k]; if (c >= 0 && (j < s.oy || Act.inFront(s.front[k], p))) dot(x0 + i, y0 + j, c); } return s; };

    /* --- moments --- */
    // he peeks over the counter, looks both ways, then springs up
    const G = o => Object.assign({ hand: 'grip', hold: 'ladle' }, o), idleR = G({ x: 39, y: -31, a: .45 });
    const EDGE = { L: { x: -29, y: -3 }, R: { x: 29, y: -3 } }, UNDER = { L: { x: -25, y: 24, wrist: 0, on: false }, R: { x: 25, y: 24, wrist: 0, on: false } };
    const ENTER = Act.track([[0, Object.assign({ y: 114 }, UNDER)], [.18, Object.assign({ y: 47, eye: 'wide', browUp: 1, look: [-1, 0], head: { rot: -.06, turn: -.4 } }, UNDER), 'out'], [.3, Object.assign({ y: 46, eye: 'wide', browUp: 1, look: [-1, 0], head: { rot: -.06, turn: -.5 } }, UNDER)], [.44, Object.assign({ y: 42, eye: 'wide', browUp: 1, look: [-.4, 0] }, EDGE), 'io'],
      [.56, Object.assign({ y: 39, eye: 'wide', browUp: 1, look: [1, 0], head: { rot: .1, turn: .7 } }, EDGE), 'io'], [.66, Object.assign({ y: 39, eye: 'wide', browUp: 1, look: [1, 0], head: { rot: .1, turn: .7 } }, EDGE)], [.76, Object.assign({ y: 47, sq: .7, eye: 'focus', brow: 1, mouth: 'effort' }, EDGE), 'io'],
      [.92, { y: -3, sq: -.55, shL: 4, shR: 4, eye: 'happy', browUp: 1, mouth: 'open', blush: 1, L: { x: -41, y: -53, wrist: -.1, hand: 'open' }, R: { x: 41, y: -46, hand: 'grip', hold: 'ladle', a: .3 } }, 'out'], [1.03, { y: 3, sq: .5, eye: 'happy', mouth: 'open', blush: 1, L: { x: -41, y: -39, wrist: .2, hand: 'open' }, R: { x: 40, y: -36, hand: 'grip', hold: 'ladle', a: .5 } }, 'in'],
      [1.15, { L: { x: -26, y: -4 }, R: idleR, mouth: 'grin' }, 'io']]);
    /* one bowl, 0 → 1: wind up, plunge the ladle, swing, pour, two throws from the crate, admire, push it away */
    const HIPL = { x: -20, y: -11, wrist: -.6, hand: 'fist' }, HIPR = { x: 20, y: -11, wrist: .6, hand: 'fist' }, STEADY = { x: -26, y: -14, wrist: .5, hand: 'flat' };
    const COOK = Act.track([[0, { R: idleR, look: [0, 1], mouth: 'grin', head: { nod: .3 } }],
      [.06, { lean: -5, tw: -.4, sq: -.35, y: -1, shR: 3, head: { x: -2, rot: -.12, turn: .5 }, look: [1, .4], brow: .6, R: G({ x: 37, y: -44, a: .7 }) }, 'out'],
      [.12, { lean: 6, tw: .7, sq: .5, y: 3, head: { x: 3, y: 1, rot: .14, turn: .8, nod: .6 }, look: [1, .8], eye: 'focus', brow: 1, mouth: 'effort', R: G({ x: 41, y: -26, a: 2.6 }) }, 'in'],
      [.17, { lean: 5, tw: .6, sq: .3, y: 2, head: { x: 3, y: 1, rot: .11, turn: .8, nod: .5 }, look: [1, .8], eye: 'focus', brow: 1, mouth: 'effort', R: G({ x: 43, y: -24, a: 2.15 }) }],
      [.23, { lean: 2, tw: .3, sq: -.5, y: -3, shR: 3, head: { x: 1, y: -1, rot: .06, turn: .5, nod: -.3 }, look: [1, -.5], eye: 'wide', browUp: 1, mouth: 'open', R: G({ x: 38, y: -45, a: .3, full: 1 }), L: { x: -28, y: -8 } }, 'out'],
      [.29, { lean: -4, tw: -.3, shR: 2, head: { x: -4, y: -1, rot: -.18, turn: .2, nod: .4 }, look: [.5, 1], browUp: .6, mouth: 'o', R: G({ x: 34, y: -36, a: -.8, full: 1 }), L: STEADY }, 'io'],
      [.335, { lean: -4, tw: -.3, shR: 1, head: { x: -4, y: -2, rot: -.2, turn: .1, nod: .6 }, look: [.4, 1], eye: 'focus', mouth: 'yum', R: G({ x: 28, y: -30, a: -1.85, full: 1 }), L: STEADY }, 'io'],
      [.385, { lean: -4, tw: -.3, shR: 1, head: { x: -4, y: -2, rot: -.2, turn: .1, nod: .6 }, look: [.4, 1], eye: 'focus', mouth: 'yum', R: G({ x: 28, y: -28, a: -2.15 }), L: STEADY }, 'in'],
      [.41, { lean: -2, shR: 1, head: { x: -2, rot: -.1, nod: .4 }, look: [.2, 1], R: G({ x: 31, y: -35, a: -1.3 }), L: STEADY }, 'hit'],
      // throw one: dip, launch, follow through
      [.455, { lean: -5, tw: -.6, sq: .4, y: 2, head: { x: -3, y: 1, rot: -.14, turn: -.8, nod: .5 }, look: [-1, .8], brow: .5, R: idleR, L: { x: -45, y: -21, hand: 'fist' } }, 'io'],
      [.51, { lean: 2, tw: .2, sq: -.6, y: -3, shL: 4, head: { x: 1, y: -1, rot: .09, turn: -.4, nod: -.8 }, look: [-.5, -1], eye: 'wide', browUp: 1, mouth: 'open', R: G({ x: 40, y: -33, a: .6 }), L: { x: -42, y: -53, wrist: .1, hand: 'open' } }, 'out'],
      [.575, { lean: 1, shL: 2, head: { rot: .04, turn: -.2, nod: .4 }, look: [-.1, .7], browUp: .7, mouth: 'open', R: idleR, L: { x: -42, y: -44, wrist: .45, hand: 'open' } }, 'io'],
      // throw two, bigger
      [.625, { lean: -7, tw: -.8, sq: .6, y: 4, head: { x: -4, y: 2, rot: -.17, turn: -.8, nod: .5 }, look: [-1, .8], eye: 'focus', brow: 1, mouth: 'effort', R: idleR, L: { x: -46, y: -20, hand: 'fist' } }, 'io'],
      [.685, { lean: 5, tw: .5, sq: -.45, y: -2, shL: 5, head: { x: 2, y: -1, rot: .13, nod: -.9 }, look: [0, -1], eye: 'sparkle', browUp: 1, mouth: 'open', blush: 1, R: G({ x: 42, y: -33, a: .9 }), L: { x: -40, y: -58, wrist: .15, hand: 'open' } }, 'out'],
      [.75, { sq: .45, y: 2, head: { rot: .02, nod: .5 }, look: [0, 1], browUp: .6, mouth: 'open', R: idleR, L: { x: -41, y: -39, wrist: .4, hand: 'open' } }, 'in'],
      // admire it, paw on hip, a little nod
      [.82, { lean: 4, tw: .4, y: -1, head: { x: 1, rot: .14, turn: -.3, nod: .3 }, look: [-.3, 1], eye: 'happy', mouth: 'grin', blush: 1, R: G({ x: 42, y: -33, a: .55 }), L: HIPL }, 'back'],
      [.9, { lean: 4, tw: .4, y: 1, head: { x: 1, y: 1, rot: .17, turn: -.3, nod: .8 }, look: [-.3, 1], eye: 'happy', mouth: 'grin', blush: 1, R: G({ x: 42, y: -33, a: .55 }), L: HIPL }, 'io'],
      [1, { R: idleR, look: [0, 1], mouth: 'grin', head: { nod: .3 } }]]);
    const PUSH = Act.track([[0, { lean: 4, tw: .4, eye: 'happy', mouth: 'grin', R: G({ x: 42, y: -33, a: .55 }), L: HIPL }], [.4, { lean: -7, tw: -.5, sq: .4, head: { x: -3, rot: -.12, turn: .7 }, look: [1, .5], eye: 'focus', brow: 1, L: { x: -34, y: -15, hand: 'flat' }, R: { x: 28, y: -8 } }, 'io'], [1, { lean: 7, tw: .8, sq: -.3, head: { x: 3, rot: .12, turn: .8 }, look: [1, 0], mouth: 'open', browUp: .6, L: { x: 12, y: -15, hand: 'flat' }, R: { x: 27, y: -4 } }, 'in']]);
    const cooking = (u, i) => { const p = i < N - 1 && u > .88 ? PUSH((u - .88) / .12) : COOK(u); if (!flying[i].length && u > .43 && u < .8){ const w = seg(u, .43, .8), a = w * 25; return Act.over(COOK(.41), { lean: Math.sin(a) * 2, head: { rot: Math.sin(a) * .06, nod: .5 }, look: [0, 1], mouth: 'yum', R: G({ x: 28 + Math.cos(a) * 5, y: -28 + Math.sin(a) * 2, a: -2.4 }), L: STEADY }); } return p; };
    /* the last pose: crouch, leap, land — then something to do, depending on how many times this customer has ordered */
    const UP = (dy, w) => ({ L: { x: -42, y: -50 + dy, wrist: -w, hand: 'open' }, R: { x: 42, y: -50 + dy, wrist: w, hand: 'open' } }), JOY = { eye: 'happy', mouth: 'grin', blush: 1 };
    const LEAP = Act.track([[0, { mouth: 'grin' }], [.15, { y: 9, sq: 1, head: { y: 2, nod: .6, rot: 0 }, eye: 'focus', brow: 1, mouth: 'effort', L: { x: -29, y: -3 }, R: { x: 29, y: -3 } }, 'io'], [.36, Object.assign({ y: -4, sq: -.6, shL: 4, shR: 4, browUp: 1, head: { rot: -.1, nod: -.5 } }, JOY, UP(-6, .1)), 'out'],
      [.52, Object.assign({ y: 4, sq: .75 }, JOY, { mouth: 'open' }, UP(8, -.3)), 'in'], [.7, Object.assign({ y: -3, sq: -.3, head: { rot: .1 } }, JOY, UP(-3, .25)), 'out'], [.9, Object.assign({ head: { rot: .06 } }, JOY, UP(2, 0)), 'io'], [1.35, Object.assign({ head: { rot: .08 } }, JOY, UP(0, .15)), 'io']]);
    const SHOW = (dy, w) => ({ x: 44, y: -33 + (dy || 0), wrist: w === undefined ? .2 : w, hand: 'open' }), O = Object.assign, side = d => ({ lean: 3 * d, tw: .6 * d, head: { x: 2 * d, rot: .13 * d, turn: .8 * d, nod: .4 }, look: [d, .7] });
    const LOOP = {};
    // first order: shows off the bowl(s), checks them proudly, winks
    LOOP[1] = N === 1 ? [4.8, [[0, { tw: .3, lean: -1, head: { rot: -.09 }, mouth: 'grin', L: HIPL, R: SHOW() }], [.9, { tw: .3, y: 1, head: { rot: -.06 }, mouth: 'grin', L: HIPL, R: SHOW(2) }], [1.5, O(side(1), { browUp: .7, mouth: 'open', L: HIPL, R: SHOW(-5, .45) }), 'back'], [2.6, O(side(1), { browUp: .7, mouth: 'yum', L: HIPL, R: SHOW(-3, .3) })], [3.05, { tw: .2, lean: -4, head: { x: -2, rot: -.16 }, eye: 'wink', mouth: 'grin', blush: 1, L: HIPL, R: { x: 41, y: -35, hand: 'thumb' } }, 'back'], [4.1, { tw: .2, lean: -3, y: 1, head: { x: -2, rot: -.13 }, eye: 'wink', mouth: 'grin', blush: 1, L: HIPL, R: { x: 41, y: -34, hand: 'thumb' } }], [4.8, { tw: .3, lean: -1, head: { rot: -.09 }, mouth: 'grin', L: HIPL, R: SHOW() }]]]
      : [5.2, [[0, { tw: -.2, lean: 2, head: { rot: .1 }, mouth: 'grin', L: HIPL, R: HIPR }], [1, O(side(-1), { mouth: 'open', browUp: .6, L: { x: -43, y: -30, wrist: -.2, hand: 'open' }, R: HIPR }), 'back'], [2, O(side(-1), { mouth: 'grin', L: { x: -43, y: -27, wrist: -.4, hand: 'open' }, R: HIPR })], [2.6, O(side(1), { mouth: 'open', browUp: .6, L: HIPL, R: { x: 43, y: -30, wrist: .2, hand: 'open' } }), 'back'], [3.6, O(side(1), { mouth: 'grin', L: HIPL, R: { x: 43, y: -27, wrist: .4, hand: 'open' } })], [4.2, { lean: 1, head: { rot: -.1 }, eye: 'wink', mouth: 'grin', blush: 1, L: HIPL, R: HIPR }, 'back'], [5.2, { tw: -.2, lean: 2, head: { rot: .1 }, mouth: 'grin', L: HIPL, R: HIPR }]]];
    // second: waves like to a friend
    const WR = N === 1 ? SHOW() : HIPR; LOOP[2] = [3.2, [[0, { lean: 1, head: { rot: -.12 }, mouth: 'open', shL: 3, L: { x: -40, y: -58, hand: 'open' }, R: WR }], [.8, O({ lean: -2, y: -2, head: { rot: .05 }, shL: 4, L: { x: -43, y: -56, hand: 'open' }, R: WR }, JOY)], [1.6, { lean: 1, head: { rot: -.14 }, eye: 'wink', mouth: 'grin', blush: 1, shL: 3, L: { x: -40, y: -58, hand: 'open' }, R: WR }], [2.4, { lean: -2, y: -2, head: { rot: .05 }, eye: 'wink', mouth: 'grin', blush: 1, shL: 4, L: { x: -43, y: -56, hand: 'open' }, R: WR }], [3.2, { lean: 1, head: { rot: -.12 }, mouth: 'open', shL: 3, L: { x: -40, y: -58, hand: 'open' }, R: WR }]]];
    // third: holds a heart (or his cheeks, when a bowl stands in front of him) and rocks
    const HUG = N > 2 ? { L: { x: -25, y: -38, wrist: .5 }, R: { x: 25, y: -38, wrist: -.5 } } : { L: { x: -14, y: -14 }, R: { x: 14, y: -14 } }, rock = (d, y, m) => O({ lean: 4 * d, tw: .3 * d, y, shL: 2, shR: 2, head: { x: 2 * d, rot: .16 * d }, sq: y ? -.3 : .1 }, JOY, { mouth: m }, HUG);
    LOOP[3] = [2.4, [[0, rock(-1, 0, 'smile')], [.6, rock(0, -3, 'open')], [1.2, rock(1, 0, 'smile')], [1.8, rock(0, -3, 'open')], [2.4, rock(-1, 0, 'smile')]]];
    // fourth and later: lifts his hat to a regular, bows, thumbs up
    const BRIM = o => O({ x: 27, y: -67, hand: 'grip' }, o), THUMB = { x: -40, y: -34, hand: 'thumb' }, BOW = O({ lean: -2, y: 3, sq: .2, shR: 4, head: { x: -2, y: 1, rot: .06, nod: .9 }, hat: { x: 7, y: -11, rot: .24 } }, JOY, { L: { x: -16, y: -16 }, R: BRIM({ x: 30, y: -69 }) });
    LOOP[4] = [4.6, [[0, { lean: -1, head: { rot: -.08 }, mouth: 'grin', L: THUMB, R: HIPR }], [.55, { shR: 4, head: { rot: .02 }, mouth: 'grin', L: HIPL, R: BRIM() }, 'io'], [.75, { sq: .25, y: 1, shR: 3, head: { rot: .02 }, eye: 'focus', mouth: 'grin', L: HIPL, R: BRIM({ y: -65 }) }], [1.15, BOW, 'back'], [2.1, O({}, BOW, { y: 2 })], [2.45, { sq: .35, shR: 4, eye: 'blink', mouth: 'grin', L: HIPL, R: BRIM({ y: -64 }), hat: { y: 1 } }, 'in'], [2.95, { lean: -3, y: -2, head: { rot: -.15 }, eye: 'wink', mouth: 'grin', blush: 1, L: { x: -41, y: -38, hand: 'thumb' }, R: HIPR }, 'back'], [4.6, { lean: -1, head: { rot: -.08 }, mouth: 'grin', L: THUMB, R: HIPR }]]];
    const loop = Act.track(LOOP[pose][1]), LEN = LOOP[pose][0];
    function ending(q){
      const c = t - cheerAt.t, ch = c < 1.5; let p = q < 1.7 ? LEAP(q) : null;
      if (q >= 1.35){ const r = q - 1.35, l = loop(r % LEN); if (pose === 2) l.L = Object.assign({}, l.L, { wrist: Math.sin(q * 14) * .42 }); if (pose === 3 && N < 3){ l.heart = 1 + Math.floor(q * 2.5) % 2; l.hx = l.lean * .5; l.hy = -16; } p = q < 1.7 ? Act.mix(p, l, io((q - 1.35) / .35)) : l; }
      if (ch){ const l = LEAP(Math.min(1.35, c)); p = c < .1 ? Act.mix(p, l, c / .1) : c > 1.2 ? Act.mix(l, p, io((c - 1.2) / .3)) : l; }
      if (q < .1) p = Act.mix(cooking(.9, N - 1), p, q / .1);
      return p; }
    // his pose at any moment; the bits that swing look a little into the past
    const poseAt = T => T < T0 ? ENTER(Math.max(0, T)) : T < F ? (() => { const i = Math.min(N - 1, Math.floor((T - T0) / D)); return cooking((T - T0) / D - i, i); })() : ending(T - F);

    const POUR = .395, HIT = .085, flight = (e, K) => { const h = Math.ceil(K / 2), two = e >= h; return (two ? .668 : .496) + (two ? e - h : e) * .013; };      // two throws, a few pieces each
    function drawBowl(u, i, tool){
      const it = o.items[i], K = flying[i].length, bump = (at, k) => { const v = seg(u, at, at + .045); return v > 0 && v < 1 ? Math.sin(v * Math.PI) * k : 0; }; let x = mid, y = B + 10, sq = bump(.052, 1);
      if (u < .052) y -= 95 * (1 - Math.pow(u / .052, 2)); sq += bump(POUR, .7);
      let landed = 0; flying[i].forEach((s, e) => { const a = flight(e, K) + HIT; if (u >= a) landed++; sq += bump(a, .35); }); let n = u < POUR ? 0 : 1; if (n) n = K ? 1 + Math.floor(landed / K * (LAST - 1) + .01) : u > .6 ? LAST : 1;
      const push = i < N - 1 ? seg(u, .945, 1) : 0; x += (half + 44) * push * push; sq = Math.min(1, sq);
      if (u > .05) shade(x, y - 1, 20); image(bowlPic(it, n, WORK) || bowlPic(it, Math.max(0, n - 1), WORK) || bowlPic(it, 0, WORK), x, y, 1 + .11 * sq + .1 * push, 1 - .15 * sq);
      if (push > .1) for (let e = 0; e < 3; e++) for (let k = 0; k < 12; k++) dot(x - 32 - k - e * 3, B - 14 + e * 9, 0xFFFFFF);
      const burst = (at, c, n2, big) => { const v = seg(u, at, at + .07); if (v > 0 && v < 1) for (let e = 0; e < n2; e++){ const a = Math.PI * (1.06 + (e + .5) / n2 * .88), r = 9 + big * (1 - Math.pow(1 - v, 2)), px2 = mid + Math.cos(a) * r * 1.35, py2 = B - 12 + Math.sin(a) * r + 12 * v * v; dot(px2, py2, c); if (v < .6) dot(px2 + 1, py2, c); } };
      // yogurt slides off the ladle, stretches, lands
      const v = seg(u, POUR - .05, POUR); if (v > 0 && v < 1){ const x0 = mid + (tool ? tool.x : 9), y0 = B + (tool ? tool.y + 4 : -30), y1 = y0 + (B - 11 - y0) * v * v, w = 3 - Math.round(v); for (let yy = Math.round(y0 + (y1 - y0) * .45 * v); yy <= y1; yy++) for (let a = -w; a <= w; a++) dot(x0 + (mid + 1 - x0) * v + a, yy, Math.abs(a) === w ? 0x9FA6EE : a > 0 ? 0xCFD8FF : 0xFFFFFF); }
      burst(POUR, 0xFFFFFF, 9, 15);
      flying[i].forEach((s, e) => { const h = Math.ceil(K / 2), k = e >= h ? e - h : e, a = flight(e, K), w = seg(u, a, a + HIT); if (w > 0 && w < 1) sprite(s[0], s[1], mid + (e >= h ? -27 : -31) + ((e >= h ? 27 : 31) + (k - 1) * 9) * w, B - 62 + 42 * w - (e >= h ? 112 : 92) * w * (1 - w)); burst(a + HIT, 0xFFE032, 5, 11); });
      if (u > .8) [[-40, -36, 0], [31, -22, .035], [-33, -58, .07], [29, -8, .02], [-34, -18, .055]].forEach(q => { const w = seg(u, .8 + q[2], .88 + q[2]); if (w > 0 && w < 1) star(mid + q[0], B + q[1], Math.round(4 * Math.sin(w * Math.PI)), 0xFFFFFF); }); }
    // tub and crate come up from behind the counter and hop onto it (and back): bottom, and where the counter hides them
    const ride = v => v < .62 ? [B + 32 - 40 * out(v / .62), B] : [B - 8 + 14 * Math.pow((v - .62) / .38, 2)];
    function draw(){
      px.fill(0); f++;
      if (!fin){
        const i = Math.min(N - 1, Math.floor(Math.max(0, t - T0) / D)), u = (t - T0) / D - i; counter(); const S2 = him(0);
        // tub and crate pop up with him, give a little when he digs in
        const [pr, cl] = ride(seg(t, .72, 1.08)), dig = (a, b) => u > a && u < b ? 1 : 0;
        image(tub, mid + 46 + dig(.115, .14) - dig(.14, .165), pr, 1 + .05 * dig(.115, .15), 1 - .06 * dig(.115, .15), cl); image(crate, mid - 46 - dig(.445, .47) + dig(.615, .64), pr, 1, 1 - .05 * (dig(.44, .47) + dig(.61, .64)), cl);
        if (u >= 0) drawBowl(u, i, S2.at && S2.at.tool);
        const m = u < 0 ? '' : i + ''; if (m !== shown){ shown = m; const it = o.items[+m]; now.innerHTML = m === '' ? '' : `<b>${esc(it.label)}${it.qty > 1 ? ' ×' + it.qty : ''}</b>${N > 1 ? `<i>${+m + 1}/${N}</i>` : ''}`; }
      } else {
        const q = t - F; counter(); him(bx1 * io(seg(q, .14, .42)));
        if (q < .36){ const [y, cl] = ride(1 - seg(q, 0, .36)); image(tub, mid + 46, y, 1, 1, cl); image(crate, mid - 46, y, 1, 1, cl); }
        o.items.forEach((it, i) => { const own = i === N - 1, a = own ? .06 : .14 + i * .1, v = seg(q, a, a + .36), x1 = mid + slot(i), side = slot(i) < 0 || N > 2 && i < N / 2 - .6 ? -1 : 1, x0 = own ? mid : mid + side * (half + 40); if (!own && v <= 0) return;
          const x = mix(x0, x1, v), y = mix(B + 10, B + 14, v) - (own ? 9 : 20) * 4 * v * (1 - v), l = seg(q, a + .36, a + .5), s = l > 0 && l < 1 ? Math.sin(l * Math.PI) : 0, w = q > 2 && q % 6 < .9 ? Math.max(0, Math.sin((q % 6 - i * .12) / .3 * Math.PI)) * (q % 6 > i * .12 && q % 6 < i * .12 + .3 ? 4 : 0) : 0;
          if (v >= 1) shade(x1, B + 13, Math.round(S[0] * .4)); image(v < .35 && own ? bowlPic(it, LAST, WORK) : bowlPic(it, LAST, S) || bowlPic(it, LAST, WORK), x, y - w, 1 + .1 * s, 1 - .12 * s); });
        if (pose === 3 || t - cheerAt.t < 1.2) for (let e = 0; e < 3; e++){ const v = ((t - (t - cheerAt.t < 1.2 ? cheerAt.t : F)) / 1.5 + e / 3) % 1; if (q > .5) sprite(Bear.HEART, { '#': e % 2 ? 0xFF93BE : 0xFF3F86 }, mid + bx1 + [-40, 40, -46][e] + Math.sin(v * 7 + e) * 3, B - 40 - 58 * v); }
      }
      g.putImageData(im, 0, 0); }
    // he stands behind the counter: only paws come in front of it, and not while he is still coming up
    function him(x){ const p = Act.alive(poseAt, t); if (REDUCE && /blink|half/.test(p.eye)) p.eye = 'happy'; return bear(me.duck > 0 ? Act.mix(p, Act.over(Act.BASE, Object.assign({ y: 118 }, UNDER)), io(me.duck)) : p, x); }

    /* --- running it --- */
    function finale(quiet){ if (fin) return; fin = true; t = Math.max(t, F); if (quiet) t = F + 9;
      stage.classList.remove('cooking'); now.innerHTML = ''; title.innerHTML = Logo.img('line', 'ORDER COMPLETE!'); title.classList.remove('soft');
      tags.className = 'ch-tags n' + N; tags.innerHTML = o.items.map((it, i) => `<span style="left:${(mid + slot(i)) * 2}px;--i:${i}"><b class="rs-name">${esc(it.label)}</b>${it.qty > 1 ? `<em class="rs-qty" style="margin-left:${S[0] * .5}px">×${it.qty}</em>` : ''}</span>`).join('') + (o.more ? `<u class="rs-more">+${o.more}</u>` : '');
      say.innerHTML = esc(SAY(o.no, o.cups)).replace('\n', '<br>'); say.className = 'ch-say' + (N === 1 ? ' solo' : ''); say.hidden = false; place(); if (o.onDone) o.onDone(quiet);
      requestAnimationFrame(() => { const R = stage.getBoundingClientRect(); tags.querySelectorAll('.rs-qty').forEach(e => { const over = e.offsetWidth + e.parentElement.getBoundingClientRect().left + parseFloat(e.style.marginLeft || 0) - (R.right - 10); if (over > 0) e.style.marginLeft = parseFloat(e.style.marginLeft || 0) - over + 'px'; }); }); }
    const place = () => { const w = stage.clientWidth, x = w / 2 + (N === 1 ? bx1 * 2 : 0) + 58; say.style.left = Math.max(4, Math.min(x, w - 6 - say.offsetWidth)) + 'px'; };        // beside his head, never off the screen
    function step(){
      if (me.dead || !stage.isConnected || !cv.isConnected) return; const n = performance.now(), dt = Math.min(.13, (n - last) / 1000); last = n;
      const r = stage.getBoundingClientRect(), seen = !document.hidden && r.bottom > 0;
      if (seen){ const i = Math.min(N - 1, Math.floor(Math.max(0, t - T0) / D)); let go = true;
        if (!fin && t >= T0 && held < 2){ if (!bowlPic(o.items[i], 0, WORK) || !bowlPic(o.items[i], 1, WORK)){ held += dt; go = false; } }          // slow phone: wait for the cup to be painted
        if (go) t += dt; if (!fin && t >= F) finale(); const d0 = me.duck; me.duck = clamp(me.duck + (me.away ? dt : -dt) / .24); if (!(me.away && d0 === 1)) draw(); }      // hidden behind a pop-up: nothing to draw
      setTimeout(step, seen ? fin && t - F > 2 && t - cheerAt.t > 1.6 ? 80 : 45 : 400); }
    stage.onclick = () => { if (!fin) return finale(); if (t - F > 1.7 && t - cheerAt.t > 1.5){ cheerAt.t = t; say.textContent = HI[f % HI.length]; say.classList.remove('hi'); void say.offsetWidth; say.classList.add('hi'); place(); } };
    title.innerHTML = Logo.img('line', 'NOW COOKING'); title.classList.add('soft'); last = performance.now();
    if (REDUCE || o.seen){ finale(true); const wait = () => { if (me.dead || !stage.isConnected) return; draw(); if (o.items.some(it => !bowlPic(it, LAST, S))) setTimeout(wait, 80); else if (!REDUCE) step(); }; wait(); } else step(); }
  // only one bear at a time: while another one is on a pop-up he ducks behind the counter
  function away(on){ if (!cur || cur.dead) return; cur.away = on && !REDUCE; if (cur.say) cur.say.style.visibility = on ? 'hidden' : ''; }
  return { mount, away };
})();
