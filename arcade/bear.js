/* ---------- The mascot: a polar bear cook ----------
   Drawn by code (no picture files). Every part is a flat, designed outline that is turned and bent as a shape and only then put on the pixel grid,
   so lines stay one pixel wide in every pose; eyes, nose and mouth are small pixel stamps on whole pixels.
   The arms are real two-bone chains (shoulder, elbow, wrist). Origin = middle of the body at counter height, y goes down.
   Bear.paint(pose) → { px, front, w, h, ox, oy, at }   Bear.canvas(pose, cut) → <canvas> */
const Bear = (() => {
  const hx = h => parseInt(h.slice(1), 16), clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = Math.round, num = (v, d) => v === undefined || v === null ? d : +v;
  const W = 176, H = 156, OX = 88, OY = 136, ink = hx(INK);
  // light, base, shade, deep shade, fine line on it, strong line on it
  const FUR = 1, COAT = 2, PINK = 3, EAR = 4, STEEL = 5, MILK = 6, GRIP = 7;
  const RAMP = [null, ['#FFFAEE', '#FFEFD8', '#F7CFC3', '#D2A3C0', '#C58FAE', '#74426C'], ['#FFFFFF', '#E6EBFF', '#C2CAF4', '#9F9DDE', '#A29CDA', '#54428E'], ['#FF8DB9', '#FF4F93', '#D9226C', '#A51452', '#B0165A', '#6E1048'],
    ['#FFB3C2', '#FF93AC', '#EB6C90', '#C94C78', '#C94C78', '#74426C'], ['#F6F8FF', '#C6D0F4', '#8E99D4', '#666EAE', '#666EAE', '#3F3570'], ['#FFFFFF', '#FFF8F2', '#DCDDFB', '#B3B4EC', '#B3B4EC', '#54428E'], ['#FF8DB9', '#FF4F93', '#C21D60', '#8E1048', '#8E1048', '#5A0F42']].map(r => r && r.map(hx));

  /* --- canvas: which part each pixel belongs to, its material and tone --- */
  const id = new Uint8Array(W * H), mt = new Uint8Array(W * H), tn = new Uint8Array(W * H), dc = new Int32Array(W * H), px = new Int32Array(W * H), front = new Uint8Array(W * H);
  const mark = new Uint8Array(W * H), stack = new Int32Array(W * H);
  const edge = new Uint8Array(99), cast = new Uint8Array(99), grp = new Uint8Array(99), arm = new Uint8Array(99);
  let no = 0, mode = 0, tone = 1, mat = 1, flat = 0, guard = null;
  // a new part. group: parts of one body piece (no line between them) · line: 0 none, 1 fine, 2 strong · drop: length of the shadow it throws
  const part = (m, group, line, drop, isArm) => { no++; mat = m; tone = 1; mode = 0; grp[no] = group; edge[no] = line; cast[no] = drop; arm[no] = +isArm || 0; return no; };
  const put = (x, y) => { const i = y * W + x; if (mode === 0){ if (guard && !guard(x + .5, y + .5, i)) return; id[i] = no; mt[i] = mat; tn[i] = tone; } else if (id[i] === no){ if (mode === 1) tn[i] = tone; else { mt[i] = 0; dc[i] = flat; } } };
  const XS = new Float64Array(64), WD = new Int8Array(64);
  function fill(P){ let lo = 1e9, hi = -1e9; const n = P.length; for (let i = 1; i < n; i += 2){ if (P[i] < lo) lo = P[i]; if (P[i] > hi) hi = P[i]; } lo = Math.max(0, Math.ceil(lo - .5)); hi = Math.min(H - 1, Math.floor(hi - .5));
    for (let y = lo; y <= hi; y++){ const c = y + .5; let k = 0; for (let i = 0, j = n - 2; i < n; j = i, i += 2){ const a = P[j + 1], b = P[i + 1]; if (a <= c === b <= c) continue; const x = P[j] + (c - a) / (b - a) * (P[i] - P[j]); let e = k++; while (e > 0 && XS[e - 1] > x){ XS[e] = XS[e - 1]; WD[e] = WD[e - 1]; e--; } XS[e] = x; WD[e] = b > a ? 1 : -1; }
      let w = 0, s = 0; for (let e = 0; e < k; e++){ if (!w) s = XS[e]; w += WD[e]; if (!w) for (let x = Math.max(0, Math.ceil(s - .5)), z = Math.min(W - 1, Math.ceil(XS[e] - .5) - 1); x <= z; x++) put(x, y); } } }
  // smooth outline through points; a third value 1 marks a sharp corner
  const curve = pts => { const o = [], n = pts.length; for (let i = 0; i < n; i++){ const a = pts[i], b = pts[(i + 1) % n], z = pts[(i + n - 1) % n], q = pts[(i + 2) % n]; if (a[2] && b[2]){ o.push(a[0], a[1]); continue; }
      const m0 = a[2] ? [b[0] - a[0], b[1] - a[1]] : [(b[0] - z[0]) / 2, (b[1] - z[1]) / 2], m1 = b[2] ? [b[0] - a[0], b[1] - a[1]] : [(q[0] - a[0]) / 2, (q[1] - a[1]) / 2];
      for (let k = 0; k < 4; k++){ const t = k / 4, t2 = t * t, t3 = t2 * t, A = 2 * t3 - 3 * t2 + 1, B = t3 - 2 * t2 + t, C = 3 * t2 - 2 * t3, D = t3 - t2; o.push(A * a[0] + B * m0[0] + C * b[0] + D * m1[0], A * a[1] + B * m0[1] + C * b[1] + D * m1[1]); } } return o; };
  const via = (S, f) => { const o = new Array(S.length); for (let i = 0; i < S.length; i += 2){ const q = f(S[i], S[i + 1]); o[i] = q[0] + OX; o[i + 1] = q[1] + OY; } return o; };
  const shape = (S, f, t) => { mode = 0; if (t !== undefined) tone = t; fill(via(S, f)); }, tint = (S, f, t) => { mode = 1; tone = t; fill(via(S, f)); mode = 0; tone = 1; }, paintIn = (S, f, c) => { mode = 2; flat = c; fill(via(S, f)); mode = 0; };
  // round knob on whole pixels: d = 5 or 6 px across, always the same clean cluster
  const knob = (x, y, d) => { const o = d / 2, X = R(x + OX - o), Y = R(y + OY - o), c = d > 6 ? 2 : 1; for (let j = 0; j < d; j++) for (let i = 0; i < d; i++){ const e = Math.min(i, d - 1 - i) + Math.min(j, d - 1 - j); if (e >= c && X + i >= 0 && Y + j >= 0 && X + i < W && Y + j < H) put(X + i, Y + j); } };
  // pixel stamp; r tilts it by moving whole columns up or down, so no pixel is ever lost or smeared
  function stamp(rows, x, y, pal, r, slim){ if (slim) rows = rows.map(l => l.slice(0, l.length - 3) + l.slice(l.length - 2));
    const w = rows[0].length, h = rows.length, X = R(x + OX - w / 2), Y = R(y + OY - h / 2), mx = (w - 1) / 2; mode = 2;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){ const c = pal[rows[j][i]]; if (c === undefined) continue; const v = j + R(r * (i - mx)); if (X + i >= 0 && Y + v >= 0 && X + i < W && Y + v < H){ flat = c; put(X + i, Y + v); } } mode = 0; }
  // where a sleeve grows out of the shoulder: that stretch belongs to the body, so no line, shade or shadow there
  const join = [], grown = (k, x, y) => { const J = join[k]; return !!J && (x + .5 - J.x) * J.c + (y + .5 - J.y) * J.s < 3.2; };
  // one hard light from the top left: the side turned away gets the shade, a step before it the base tone
  function light(g, s, b, fur, sl){ for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const i = y * W + x; if (!id[i] || grp[id[i]] !== g || !mt[i]) continue; const off = d => { const X = x + d, Y = y + d; if (X >= W || Y >= H) return true; const k = id[Y * W + X]; return !k || grp[k] !== g && !(sl && grp[k] === 1 && grown(sl, x, y)); }; const j = fur ? fur(x, y) : 0; tn[i] = off(s + j) ? 2 : off(b + j) ? 1 : 0; } }

  /* --- the drawings (head: centre of the face = 0,0 · hat: middle of the band's lower edge = 0,0 · torso: origin) --- */
  const HEAD = curve([[0, -19], [8, -18.2], [14.4, -14.8], [18.8, -9], [21.4, -3], [22.6, 1.4, 1], [26.8, 3.4, 1], [24.4, 6, 1], [28, 10, 1], [24, 11.4, 1], [25, 15.6, 1], [19.8, 14.8, 1], [18.4, 18.8, 1], [13.6, 16.8, 1], [9.5, 18.8, 1], [6, 17.6, 1], [0, 18.4], [-6, 17.6, 1], [-9, 19, 1], [-13, 16.8, 1], [-17.8, 19.2, 1], [-19.4, 15, 1], [-25.2, 15.2, 1], [-23.8, 11, 1], [-28, 9, 1], [-24.4, 5.6, 1], [-26.6, 2.4, 1], [-22.4, .8, 1], [-21, -4], [-18.2, -10], [-13.6, -15.4], [-7, -18.4]]);
  const HEAD_SH = curve([[24, -10, 1], [18.4, -7, 1], [18.4, -1, 1], [20.4, 2.6, 1], [17.6, 5.4, 1], [19.4, 9, 1], [15, 10.4, 1], [15.8, 13.4, 1], [10.6, 13.6, 1], [9, 16, 1], [2, 15, 1], [-3, 16.6, 1], [-9, 15.8, 1], [-12, 18, 1], [-12, 26, 1], [32, 26, 1], [32, -8, 1]]);
  const HEAD_DP = curve([[30, 8.6, 1], [22.6, 9.4, 1], [21, 13, 1], [17, 14.4, 1], [15.6, 16.6, 1], [8, 17.6, 1], [8, 26, 1], [30, 26, 1]]);
  const HEAD_LT = curve([[-21, -7, 1], [-13, -18, 1], [2, -18, 1], [-4, -12], [-12, -8], [-15.6, 0], [-16.6, 9, 1], [-22, 9, 1], [-23, -2, 1]]);
  const MUZZLE = curve([[-9.5, 7.5], [-6, 3.5], [0, 2.4], [6, 3.5], [9.5, 7.5], [8, 12.2], [0, 14.4], [-8, 12.2]]);
  const TUFT = curve([[-9, -19, 1], [-7.6, -13, 1], [-5, -14.8, 1], [-2.6, -11.6, 1], [0, -14.4, 1], [3.4, -12.6, 1], [5, -19, 1]]);
  const CROWN = curve([[-5, -16, 1], [-5.6, -20.4, 1], [-3, -19.4, 1], [-2, -23.4, 1], [.8, -20, 1], [3.8, -22, 1], [4, -18.8, 1], [6, -16, 1]]);
  const EARS = curve([[-6.4, 3], [-7.4, -2.6], [-4.4, -7.6], [1, -9], [6, -6.4], [7.6, -1], [6, 5], [0, 7]]), EARIN = curve([[-3.6, 2.4], [-4.2, -2], [-1.8, -5.2], [2, -5.2], [4.2, -2], [3.4, 3], [0, 6]]);
  const BAND = curve([[-14.2, .4, 1], [-8, -1], [0, -1.6], [8, -1], [14.2, .4, 1], [13.8, -7.6, 1], [7, -9.4], [0, -10], [-7, -9.4], [-13.8, -7.6, 1]]);
  const PUFF = curve([[-12.6, -7, 1], [-14.8, -11], [-18, -15], [-18.4, -21], [-14.4, -25.4], [-10.4, -26, 1], [-8.6, -30.4], [-2, -33.4], [5, -32], [8.4, -28.8, 1], [14, -30], [20.4, -26.4], [22.8, -20], [20.6, -13.6], [15.6, -10.4], [12.6, -7, 1], [0, -10]]);
  const PUFF_SH = curve([[-13, -5, 1], [-14.6, -11, 1], [-10, -12.4, 1], [-6.6, -10.6, 1], [-4.6, -14, 1], [-1.4, -11.4, 1], [2, -14.4, 1], [4.4, -12, 1], [8, -17, 1], [12.6, -19, 1], [14.6, -24.6, 1], [22, -26, 1], [24, -10, 1], [13, -4, 1]]);
  const PUFF_MD = curve([[-13, -5, 1], [-17, -13, 1], [-12, -15.6, 1], [-8, -12.6, 1], [-5, -17.6, 1], [-1.6, -14, 1], [2.6, -20, 1], [6, -17, 1], [7.6, -23, 1], [12.6, -27, 1], [19, -28, 1], [24, -10, 1], [13, -4, 1]]);
  const PUFF_DP = curve([[-13, -4, 1], [-13.4, -9.4, 1], [-6, -11, 1], [4, -11, 1], [10.6, -11.4, 1], [16, -15.4, 1], [18, -19, 1], [24, -18, 1], [22, -8, 1], [13, -3, 1]]);
  const TORSO = curve([[-8, -39, 1], [-13, -35.6], [-19.4, -32.6], [-24.6, -27.4], [-23.4, -20], [-20.8, -13], [-22.2, -6], [-24.4, 3], [-25, 16, 1], [25, 16, 1], [24.4, 3], [22.2, -6], [20.8, -13], [23.4, -20], [24.6, -27.4], [19.4, -32.6], [13, -35.6], [8, -39, 1]]);

  const X = ink, w = 0xFFFFFF, v = 0x7A4BA6, u = 0xC39BE8, r = 0x9C1244, t = 0xFF6E9E, d = 0x5C2F63, p = 0xFF8FB4, INKS = { X, w, v, u, r, t, d, p };
  const EYE = { open: ['..XXX..', '.XXXXX.', 'XwwXXXX', 'XwwXXXX', 'XXXXXXX', 'XXXXvvX', '.XvvwX.', '..XXX..'], wide: ['..XXXX..', '.XXXXXX.', 'XXwwXXXX', 'XwwwXXXX', 'XwwXXXXX', 'XXXXXXXX', 'XXXXXvvX', 'XXvvvwwX', '.XvvvwX.', '..XXXX..'], sparkle: ['..XXXXX..', '.XwwwXXX.', 'XwwwwXXXX', 'XwwwwXXwX', 'XXwwXXXXX', 'XXXXXXXXX', 'XvXXXXXvX', 'XvvvwwvvX', '.XvvwvvX.', '..XXXXX..'],
    half: ['XXXXXXXX', '.XXXXXX.', 'XXwwXXXX', 'XXXXXvvX', '.XXvvwX.', '..XXXX..'], focusL: ['XX......', 'XXXXX...', '.XXXXXXX', '.XwwXXXX', '.XwwXXXX', '.XXXXvvX', '.XXvvvwX', '..XXXXX.'], focusR: ['......XX', '...XXXXX', 'XXXXXXX.', 'XwwXXXX.', 'XwwXXXX.', 'XXXXvvX.', 'XXvvvwX.', '.XXXXX..'],
    happy: ['...XXX...', '.XXXXXXX.', 'XXX...XXX', 'XX.....XX'], blink: ['XX.....XX', '.XXXXXXX.', '...XXX...'] };
  const BROW = [[-1, -1, -1, 0, 0, 1, 1], [0, -1, -1, -1, 0, 0, 1], [0, -1, -1, -1, -1, 0, 0], [1, 0, 0, -1, -1, -1, -1], [2, 1, 1, 0, 0, -1, -1]];     // from the nose outwards: worried … determined
  const NOSE = ['.XXXXXXX.', 'XXuuuXXXX', 'XXXXXXXXX', '.XXXXXXX.', '...XXX...'];
  const MOUTH = { sad: ['...XXXXX...', '.XXX...XXX.', 'XX.......XX'], smile: ['X.....X.....X', 'XX...XXX...XX', '.XXXXX.XXXXX.'], open: ['XXXXXXXXXXX', 'XwwwwwwwwwX', 'XrrrrrrrrrX', '.XrrttttrX.', '..XttttXX..', '...XXXX....'], grin: ['X...........X', 'XXXXXXXXXXXXX', 'XwwwwwwwwwwwX', 'XrwwwwwwwwwrX', '.XrrrrrrrrrX.', '.XrrtttttrrX.', '..XtttttttX..', '...XXXXXXX...'], o: ['.XXX.', 'XrrrX', 'XrrrX', 'XrttX', '.XXX.'],
    yum: ['X.....X.....X', 'XX...XXX...XX', '.XXXXX.XXXXXX', '.......XttttX', '.......XtttpX', '........XXXX.'], effort: ['.XXXXXXXXX.', 'XwwXwwXwwwX', 'XwwXwwXwwwX', '.XXXXXXXXX.'], talk: ['XXXXXXXXX', 'XrrrrrrrX', '.XrtttrX.', '..XXXXX..'] };
  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  const STAR = ['...a...', '..aab..', 'aaaaabb', '.aaabb.', '.ab.bb.'], GOLD = { a: 0xFFE070, b: 0xF5A81C, c: 0xB96A1C, h: 0xFFF6C8 };
  const BUTTON = ['.ccc.', 'chabc', 'caabc', 'cabbc', '.ccc.'];

  /* --- arms: shoulder → elbow → wrist, solved in depth too, so a paw held close to the chest still has a full-length arm behind it --- */
  const UP = 16, LOW = 17, JX = 21, JY = -26;                         // bone lengths, and where the shoulder joint sits (end of the shoulder line)
  function solve(s, S, T, bend){ let dx = (T[0] - S[0]) * s, dy = T[1] - S[1], d2 = Math.hypot(dx, dy) || .01;
    const go = clamp((d2 - 28) * .6, 0, 7); S = [S[0] + s * (dx / d2 * go * .7 - clamp((-dy - 8) * .05, 0, 1.4)), S[1] + dy / d2 * go * .8 - clamp((-dy - 6) * .17, 0, 5)]; dx = (T[0] - S[0]) * s; dy = T[1] - S[1]; d2 = Math.hypot(dx, dy) || .01;      // the shoulder goes along with a long reach
    const most = (UP + LOW) * 1.12; if (d2 > most){ dx *= most / d2; dy *= most / d2; d2 = most; } const k = Math.max(1, d2 / (UP + LOW - .3)), a = UP * k, b = LOW * k, z = 20 * Math.max(0, 1 - d2 * d2 / 676), L = Math.hypot(d2, z);
    const n = [dx / L, dy / L, z / L], q = 1 - bend, an = .62 - q * 1.35, h = [Math.cos(an), Math.sin(an), -.25], c = h[0] * n[0] + h[1] * n[1] + h[2] * n[2], e = [h[0] - c * n[0], h[1] - c * n[1], h[2] - c * n[2]], l = Math.hypot(e[0], e[1], e[2]) || 1;
    const m = (a * a - b * b + L * L) / (2 * L), H2 = Math.sqrt(Math.max(0, a * a - m * m)), E = [S[0] + s * (n[0] * m + e[0] / l * H2), S[1] + n[1] * m + e[1] / l * H2];
    const under = clamp((S[1] + 9) / 9, 0, 1) * clamp((T[1] + 34) / 12, 0, 1); if (under){ E[0] += (T[0] + s * 2.5 - E[0]) * under; E[1] += (T[1] + 15 - E[1]) * under; }      // shoulders below the table: the arm comes straight up behind it
    return { s, S, E, under, T: [S[0] + s * dx, S[1] + dy] }; }
  const frame = (O, a, sg) => { const c = Math.cos(a), s = Math.sin(a); return (x, y) => [O[0] + x * c - y * s * sg, O[1] + x * s + y * c * sg]; };
  function sleeve(A, g){ const { s, S, E } = A, ux = E[0] - S[0] + s * .8, uy = E[1] - S[1] + .8, len = Math.max(5, Math.hypot(ux, uy)), an = Math.atan2(uy, ux), f = frame(S, an, -s), c = len * .5; A.au = an; A.f = f; A.c = c; A.bit = s < 0 ? 1 : 2; A.in = S[1] < -10 ? A.bit : 0;                          // while he is still below the counter only the paws lie on top of it
   
    part(COAT, g, 1, 2, A.in); shape(curve([[-3.4, -6.2], [-7, -2.4], [-7.2, 3], [-3, 7.2], [2, 8.2], [c * .7, 8], [c + 1, 7.2, 1], [c + 1, -6.8, 1], [2, -6.8]]), f); A.sl = no; join[no] = { x: S[0] + OX, y: S[1] + OY, c: Math.cos(an), s: Math.sin(an) };
    part(COAT, g + 1, 2, 2, A.in); shape(curve([[c - .4, 7.4, 1], [c + 1.6, 8.8], [c + 4, 8.4], [c + 5.2, 5, 1], [c + 5.8, 0], [c + 5.2, -5, 1], [c + 4, -7.8], [c + 1.6, -8.2], [c - .4, -7, 1], [c + .4, 0]]), f); A.cf = no; light(g, 3, 6, null, A.sl); light(g + 1, 2, 4); paintIn([c + 1.6, 9, c + 2.8, 9, c + 3.4, 0, c + 2.8, -9, c + 1.6, -9, c + 2.2, 0], f, 0xFF4F93); }
  function forearm(A, o, g){ const { s, S, E, T } = A, fx = T[0] - E[0], fy = T[1] - E[1], L = Math.max(4, Math.hypot(fx, fy)), an = Math.atan2(fy, fx), f = frame(E, an, -s), fu = A.f, lu = Math.hypot(E[0] - S[0], E[1] - S[1]);
    let ox = Math.cos(A.au) - Math.cos(an), oy = Math.sin(A.au) - Math.sin(an); const m = Math.hypot(ox, oy) || 1e-6, k = clamp(m / .9, 0, 1); ox /= m; oy /= m;
    part(FUR, g, 2, 2, A.in); const ca = Math.cos(an), sa = Math.sin(an), Ex = E[0] + OX, Ey = E[1] + OY, hide = 7.5 - 8 * clamp(-1.7 * (Math.cos(A.au) * ca + Math.sin(A.au) * sa), 0, 1);      // an open arm goes into the cuff, a folded one lies in front of it
    guard = (x, y, i) => { const b = id[i]; return b !== A.cf && b !== A.sl || (x - Ex) * ca + (y - Ey) * sa > hide; };
    shape([A.c + 3, 6, lu + 1, 6.2, lu + 1, -6, A.c + 3, -6], fu);                                       // the bit of arm that looks out of the cuff
    shape(curve([[-3, 5], [2, 6.8], [L * .36, 7.4], [L * .7, 6], [L + 1, 5], [L + 1, -5], [L * .7, -5.6], [L * .36, -6.6], [2, -6.4], [-3, -5]]), f);
    if (k > .15){ const q = 6.2 + 1.5 * k, a = Math.atan2(oy, ox), e = frame(E, a, s); shape([0, -6, q - 1, -3, q, -.6, q - 1.6, .6, q - .6, 3, 0, 6.4], e); }      // the elbow: a corner with a tuft, not a curve
    guard = null; A.an = an; A.fur = (x, y) => { const q = (x + .5 - Ex) * ca + (y + .5 - Ey) * sa; return q > 0 && q < L && (q + 60) % 5 < 2 ? 1 : 0; }; }      // the edge of the shade is ragged like fur and travels with the arm
  // paws. a = along the fingers, b = across
  function paw(A, o, g, s){ const kind = o.hold ? 'grip' : o.hand || 'rest', T = A.T; let an = A.an + num(o.wrist, 0); if (o.wrist === undefined && kind === 'rest' && T[1] > -14){ let q = Math.PI / 2 - an; if (q > Math.PI) q -= 2 * Math.PI; an += A.in ? clamp(q, -.9, .9) * .8 : q; }
    if (o.wrist === undefined && kind === 'grip'){ let q = num(o.a, 0) - an; q -= Math.PI * R(q / Math.PI); an += clamp(q, -.7, .7); }                      // the paw squares up to the handle
    if (kind === 'thumb') an = -Math.PI / 2 + num(o.wrist, 0); const f = frame(T, an, -s), C = f(5, 0); A.C = C;
    if (o.hold === 'ladle') ladle(A, o, C, g + 1);
    part(FUR, g, 2, 2, A.bit); const bk = kind === 'rest' ? num(A.under, 0) : 0; shape(curve([...(bk > .3 ? [[-3, 4.4], [-5.4, 1.8], [-5.4, -1.8], [-3, -4.4]] : [[-2, 5], [-2, -5]]), [2, -6], [5, -7], [8, -5.6], [8.6, 0], [8, 5.6], [5, 7], [2, 6]].map(q => kind === 'point' ? [q[0] * .86, q[1]] : q)), f); const lobes = (L, d) => L.forEach(q => { const c = f(q[0], q[1]); knob(c[0], c[1], d); });
    const tick = (a, b, a2, b2) => { const q = f(a, b), z = f(a2, b2), n = Math.max(1, R(Math.max(Math.abs(z[0] - q[0]), Math.abs(z[1] - q[1])))); mode = 2; flat = RAMP[FUR][4]; for (let i = 0; i <= n; i++){ const x = Math.floor(q[0] + (z[0] - q[0]) * i / n + OX), y = Math.floor(q[1] + (z[1] - q[1]) * i / n + OY); if (x >= 0 && y >= 0 && x < W && y < H) put(x, y); } mode = 0; };
    if (kind === 'open'){ lobes([[8.6, -7.6], [12, -2.8], [12, 2.8], [8.6, 7.6]], 5); shape([4, -6, 9.4, -7, 11.6, -2, 11.6, 2, 9.4, 7, 4, 6], f); light(g, 2, 5, A.fur); paintIn(curve([[1, 0], [.6, -3], [2.4, -4.8], [5, -3.8], [7, 0], [5, 3.8], [2.4, 4.8], [.6, 3]]), f, 0xFF3F86); const q = f(5, 0); mode = 2; [[8.4, -7], [11.8, -2.7], [11.8, 2.7], [8.4, 7]].forEach(b => { const c = f(b[0], b[1]), x = R(c[0] + OX - 1), y = R(c[1] + OY - 1); flat = 0xFF3F86; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) put(x + i, y + j); }); flat = 0xFF8DB9; const hx0 = Math.floor(q[0] + OX) - 2, hy0 = Math.floor(q[1] + OY) - 1; put(hx0, hy0); put(hx0 + 1, hy0); mode = 0; }
    else if (kind === 'rest'){ lobes([[6.6, -5.4], [8, 0], [6.6, 5.4]], 6); light(g, 2, 5, A.fur); tick(5.4, -2.6, 9.4, -2.8); tick(5.4, 2.6, 9.4, 2.8); }
    else if (kind === 'thumb'){ const m = (x, y) => [C[0] - x * s, C[1] + y]; shape(curve([[-4.4, 1, 1], [-4.2, -7], [-4.6, -10.6], [-2, -13.4], [1, -12], [1.4, -7], [3.4, -3, 1], [3, 1, 1]]), m); [-4, 0, 4].forEach(y => { const c = m(4.4, y); knob(c[0], c[1], 5); }); light(g, 2, 5, A.fur); [-2, 2].forEach(y => { const q = m(6.6, y), x0 = Math.floor(Math.min(q[0], q[0] + s * 3.6) + OX), y0 = Math.floor(q[1] + OY); mode = 2; flat = RAMP[FUR][4]; for (let i = 0; i < 4; i++) put(x0 + i, y0); mode = 0; }); }
    else if (kind === 'flat'){ shape(curve([[0, -3.6], [6, -4.4], [12, -3.6], [13.6, -.6], [12, 2.4], [6, 4], [0, 4]]), f); light(g, 2, 5, A.fur); tick(10, -1, 13, -1); }
    else { if (kind === 'grip'){ const a = num(o.a, 0) - Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a), e = Math.abs(dx * Math.cos(an) + dy * Math.sin(an)); [-4, 0, 4].forEach(k => knob(C[0] + dx * k + Math.cos(an) * 3 * (1 - e), C[1] + dy * k + Math.sin(an) * 3 * (1 - e), 6)); }
      else lobes(kind === 'point' ? [[4.4, -4.4], [6, 0]] : [[7, -4], [8, 0], [7, 4]], 5);
      if (kind === 'point') shape(curve([[3, 1.4, 1], [12, 1.6], [15.4, 3.2], [12.6, 5.6], [3, 6.4, 1]]), f);
      light(g, 2, 5, A.fur); if (kind === 'grip'){ const a = num(o.a, 0) - Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a); mode = 2; flat = RAMP[FUR][4]; [-2, 2].forEach(k => [0, 1, 2].forEach(m => { const x = Math.floor(C[0] + dx * k + Math.cos(an) * (2 + m) + OX), y = Math.floor(C[1] + dy * k + Math.sin(an) * (2 + m) + OY); put(x, y); })); mode = 0; } else { tick(5, -2, 8.6, -2); tick(5, 2, 8.6, 2); } } }
  function ladle(A, o, C, g){ const a = num(o.a, 0), dx = Math.sin(a), dy = -Math.cos(a), at = q => [C[0] + dx * q, C[1] + dy * q], hd = frame(C, a - Math.PI / 2, 1), t = at(20); A.tool = t;
    part(GRIP, g, 3, 1, A.bit); shape([-11.5, -1.8, 3, -1.8, 3, 1.8, -11.5, 1.8], hd); part(STEEL, g, 3, 1, A.bit); shape([2, -1.1, 17, -1.1, 17, 1.1, 2, 1.1], hd);
    const tip = Math.sign(a) * clamp((Math.abs(a) - 1.35) * 1.5, 0, 1.7), c = frame(t, tip, 1);                 // the cup stays level until the handle dips, then it tips over
    if (o.full){ part(MILK, g + 1, 3, 0, A.bit); shape(curve([[-6, 0, 1], [-5.6, -3.4], [-2, -5.6], [1, -7.6, 1], [2, -5], [5.6, -3], [6, 0, 1]]), c); const k = clamp(Math.abs(tip) * 1.6 - .5, 0, 1); if (k){ const z = c(Math.sign(tip) * 5, -2.4), y = 9 * k; shape(curve([[-2.8, -1, 1], [2.8, -1, 1], [2.2, y * .5], [2.4, y - 1], [0, y + 1.4], [-2.4, y - 1], [-2, y * .5]]), (x, y) => [z[0] + x, z[1] + y]); } light(g + 1, 1, 2); }
    part(STEEL, g + 2, 3, 1, A.bit); shape(curve([[-7, -1.4, 1], [7, -1.4, 1], [6, 3], [2.4, 6], [-2.4, 6], [-6, 3]]), c); light(g + 2, 2, 5); }

  /* --- one frame --- */
  function paint(q){
    id.fill(0); mt.fill(0); no = 0; join.length = 0; q = q || {}; const at = {}, hd = q.head || {}, hat = q.hat || {}, bx = num(q.x, 0), by = num(q.y, 0), sq = num(q.sq, 0), br = num(q.breath, 0), tw = num(q.tw, .12); const lean = num(q.lean, .6);
    const pL = Object.assign({ x: -25 + bx, y: -3 + by }, q.L), pR = Object.assign({ x: 24 + bx, y: -4 + by }, q.R);
    const tall = 1 - .12 * sq, wide = 1 + .1 * sq, up = y => clamp((14 - y) / 44, 0, 1.2);
    const body = (x, y) => { const h = up(y); return [bx + lean * Math.pow(h, 1.6) + x * wide * (1 + br * .025 * h), by + 14 + (y - 14) * tall - br * h]; };
    const turn = 1 - Math.abs(tw) * .1, arms = [[-1, pL, num(q.shL, 0)], [1, pR, num(q.shR, 0)]].map(e => { const [s, o, sh] = e, S = body(s * JX * turn + tw * 1.2, JY + s * lean * .2 + s * tw * -.8); S[1] -= sh; const T = [R(o.x), R(o.y)]; const A = solve(s, S, T, num(o.bend, 1)); A.o = o; return A; });
    const back = A => A.o.layer === 'back', G = A => A.s < 0 ? 10 : 20, tools = A => { forearm(A, A.o, G(A) + 2); paw(A, A.o, G(A) + 2, A.s); at[A.s < 0 ? 'L' : 'R'] = { x: A.C[0], y: A.C[1] }; if (A.tool) at.tool = { x: A.tool[0], y: A.tool[1] }; };
    arms.filter(back).forEach(A => { sleeve(A, G(A)); tools(A); });

    // jacket: shoulders follow the arms, the flap and its buttons slide with the twist
    const pull = (x, y) => { const z = body(x, y); if (y < -15 && Math.abs(x) > 9){ const A = arms[x < 0 ? 0 : 1], k = clamp((-15 - y) / 9, 0, 1) * clamp((Math.abs(x) - 9) / 9, 0, 1) * .95, S = body((x < 0 ? -JX : JX) * turn, JY); z[0] += (A.S[0] - S[0]) * k; z[1] += (A.S[1] - S[1]) * k; } return z; };
    part(COAT, 1, 2, 2); shape(TORSO, pull, 0); const on = x => x * (1 - Math.abs(tw) * .12) + tw * 5;
    tint(curve([[10, -36, 1], [13.6, -24, 1], [11.6, -14, 1], [14.6, -6, 1], [12.8, 2, 1], [15.4, 16, 1], [32, 16, 1], [32, -36, 1]]), (x, y) => body(x + tw * 3, y), 2); tint([-27, -13, -17.6, -12, -15, -8.6, -18, -4, -16.4, 3, -18.6, 16, -27, 16], body, 1);
    mode = 2; flat = RAMP[COAT][4]; for (let y = -34; y < 16; y++){ const z = body(on(-8 + Math.sin((y + 30) * .06) * 1.2), y); const x = R(z[0] + OX), yy = R(z[1] + OY); if (x >= 0 && yy >= 0 && x < W && yy < H) put(x, yy); } mode = 0;
    [-11, -3, 5].forEach(y => [-4.2, 7.6].forEach(x => { const z = body(on(x), y); stamp(BUTTON, R(z[0]), R(z[1]), GOLD, 0); }));
    arms.filter(A => !back(A)).forEach(A => sleeve(A, G(A)));                       // sleeves lie on the jacket but behind the scarf and the head

    // neckerchief
    const sw = num(q.scarf, 0), sc = (x, y) => body(on(x) * .9 + tw * .6, y), kn = sc(1, -24), tail = (x, y) => { const h = clamp((y + 25) / 10, 0, 1.4); return [kn[0] + x + sw * 5 * h * h, kn[1] + (y + 25) - Math.abs(sw) * h * h * 2]; };
    part(PINK, 3, 2, 2); shape(curve([[-1, -26, 1], [-3, -22], [-7.6, -17, 1], [-4, -16.6, 1], [-1.6, -14, 1], [1, -20], [1.6, -25, 1]]), tail); light(3, 1, 3);
    part(PINK, 4, 2, 2); shape(curve([[1, -26, 1], [4.4, -23], [8.6, -19, 1], [5.6, -18.4, 1], [4.6, -15, 1], [1, -19], [-.6, -25, 1]]), tail); light(4, 1, 3);
    part(PINK, 5, 2, 2); shape(curve([[-16.4, -37, 1], [-16, -31.4], [-9, -26.4], [1, -24], [10, -26], [16.4, -31], [16.8, -37, 1], [0, -36]]), sc); tint(curve([[-14, -29.6, 1], [-6, -27.4], [1, -25.8], [6, -27.8], [10, -33, 1], [18, -33, 1], [16, -18, 1], [-14, -18, 1]]), sc, 2);
    part(PINK, 6, 2, 1); shape(curve([[-3.4, -28.4], [0, -29.4], [3.4, -28.2], [3.8, -25], [2, -22.4], [-2, -22.6], [-3.8, -25.4]]), (x, y) => [kn[0] + x, kn[1] + y + 25.6]); light(6, 2, 4);

    // head: everything turns about the neck
    const n0 = body(0, -34), rot = R(num(hd.rot, -.06) / .03) * .03, tu = num(hd.turn, 0), nod = num(hd.nod, 0), hw = 1 + .06 * sq, hh = 1 - .08 * sq, cs = Math.cos(rot), sn = Math.sin(rot), nx = R(n0[0] + num(hd.x, 0)), ny = R(n0[1] + num(hd.y, 0));
    const pt = (x, y) => { const a = x * hw, b = (y - 17) * hh; return [nx + a * cs - b * sn, ny + a * sn + b * cs]; }, hull = (x, y) => pt(x - tu * 1.6 * clamp(x * tu / 14, 0, 1) - tu * .4, y), ears = q.ear || {};
    [-1, 1].forEach(s => { const e = pt(s * 15 - tu * 2.6, -9 - nod * 1.5), a = rot + s * .3 + num(s < 0 ? ears.l : ears.r, 0), f = frame(e, a, 1), g = (x, y) => f(s * (x + 3.4), y - 3.6); part(FUR, 7, 2, 0); shape(EARS, g); light(7, 2, 5); paintIn(EARIN, g, RAMP[EAR][1]); paintIn(curve([[-5, 3, 1], [-4.4, -3, 1], [-1.6, -1.4, 1], [0, 1.8, 1], [3, 1.4, 1], [3, 8, 1], [-4, 8, 1]]), g, RAMP[EAR][2]); });
    part(FUR, 8, 2, 0); shape(CROWN, hull, 0); part(FUR, 8, 2, 2); const face = no; shape(HEAD, hull); tint(HEAD_LT, hull, 0); tint(HEAD_SH, hull, 2); tint(HEAD_DP, hull, 3);
    const lk = q.look || [0, 0], sp = (x, y, z) => pt(x * (1 - Math.abs(tu) * .07) + tu * z * .36, y + nod * z * .16), eye = q.eye || 'open', bl = num(q.blush, .6);
    tint(MUZZLE, (x, y) => sp(x, y, 22), 0);
    if (bl > .05) [-1, 1].forEach(s => { const c = sp(s * 16.4, 6.6, 15), k = bl > .7; stamp(k ? ['.pppp.', 'pppppp', 'pppppp', '.pppp.'] : ['.pppp.', 'pppppp', '.pppp.'], c[0], c[1], { p: 0xFF9FB2 }, rot); });
    [-1, 1].forEach(s => { const e = eye === 'wink' ? (s > 0 ? 'happy' : 'open') : eye, c = sp(s * 10.4, e === 'happy' || e === 'blink' ? -.6 : -2, tu * s > 0 ? 16 : 20), k = e === 'focus' ? s < 0 ? 'focusL' : 'focusR' : e, move = e === 'happy' || e === 'blink' ? 0 : 1; stamp(EYE[k] || EYE.open, c[0] + move * num(lk[0], 0) * 1.6, c[1] + move * num(lk[1], 0) * 1.2, INKS, move ? 0 : rot, tu * s > .55);
      // brow
      const b = sp(s * 10.8, -9.4 - num(q.browUp, 0) * 2.4 - (e === 'wide' || e === 'sparkle' ? 1.4 : 0) + (eye === 'wink' && s > 0 ? 1 : 0), tu * s > 0 ? 16 : 20), row = BROW[clamp(R(num(q.brow, 0) * 1.8 - rot * s * 3), -2, 2) + 2], x0 = R(b[0] + OX - .5), y0 = R(b[1] + OY); mode = 2; flat = d; row.forEach((k, i) => { const x = x0 + (i - 3) * s, y = y0 + k; if (x < 0 || y < 0 || x >= W || y + 1 >= H) return; put(x, y); if (i < 5) put(x, y + 1); }); mode = 0; });
    const ns = sp(0, 5, 25), mo = sp(.4, 10.4, 24), m = MOUTH[q.mouth || 'smile'] || MOUTH.smile; stamp(m, mo[0], mo[1] + (m.length - 3) / 2 + (q.mouth === 'grin' ? -1 : 0), INKS, m.length < 4 ? rot : rot * .6); stamp(NOSE, ns[0], ns[1], INKS, rot * .7); at.mouth = { x: mo[0], y: mo[1] + m.length / 2 - 1 };

    // hat: the band sits on the forehead, the soft top comes along a moment later
    const hr = num(hat.rot, 0), hs = num(hat.sq, 0), h0 = pt(num(hat.x, 0) + tu * 1.4, -14.6 + nod * 1.2 + num(hat.y, 0)), ha = rot + hr + .07, hf0 = frame([R(h0[0]), R(h0[1])], ha, 1), hf = (x, y) => hf0(x * hw, y), lag = -hr * 9 - num(hat.x, 0) * .5 + rot * 5;
    const pf = (x, y) => { const h = clamp((-y - 9) / 24, 0, 1.1); return hf(x * (1 + .14 * hs * h + .03 * sq) + lag * h * h, -9 + (y + 9) * (1 - .18 * hs - .08 * sq)); };
    if (num(hat.y, 0) > -3){ part(FUR, 9, 1, 1); shape(TUFT, (x, y) => pt(x + tu * 5, y + nod * 2), 0); }
    part(COAT, 30, 2, 2); shape(PUFF, pf, 0); tint(PUFF_MD, pf, 1); tint(PUFF_SH, pf, 2); tint(PUFF_DP, pf, 3); at.hat = { x: hf(0, -20)[0], y: hf(0, -20)[1] };
    mode = 2; flat = RAMP[COAT][4]; [[-7, -9, -8.6, -16], [-.6, -10, -.8, -20], [6, -10, 7.6, -17], [7.4, -28.4, 6.8, -22], [-10.4, -26.6, -9.4, -21]].forEach(l => { for (let i = 0; i <= 14; i++){ const k = i / 14, z = pf(l[0] + (l[2] - l[0]) * k, l[1] + (l[3] - l[1]) * k), x = Math.floor(z[0] + OX), y = Math.floor(z[1] + OY); if (x >= 0 && y >= 0 && x < W && y < H) put(x, y); } }); mode = 0;
    part(PINK, 31, 2, 3); shape(BAND, hf); tint([-16, -11, 16, -11, 16, -7, 0, -8, -16, -6], hf, 0); tint(curve([[16, -12, 1], [9, -11, 1], [7.6, -3.4, 1], [-15, -1.4, 1], [-15, 4, 1], [16, 4, 1]]), hf, 2);
    const st = hf(tu * 4 + .6, -5.4); stamp(STAR, st[0], st[1], GOLD, 0);

    arms.filter(A => !back(A)).forEach(tools);
    if (q.heart){ const s = q.heart > 1; part(PINK, 40, 3, 1, 4); stampPart(s ? ['..###....###..', '.##a##..#####.', '##a###########', '##############', '#############s', '.###########s.', '..#########s..', '...#######s...', '....#####s....', '.....###s.....', '......ss......'] : ['..##....##..', '.#a##..####.', '#a##########', '###########s', '##########ss', '.########ss.', '..######ss..', '...####ss...', '....##ss....', '.....ss.....'], num(q.hx, 0), num(q.hy, -30)); }
    return finish(at); }
  const stampPart = (rows, x, y) => { const C = { '#': 0xFF3F86, a: 0xFFC2DA, s: 0xD9226C }, wd = rows[0].length, X0 = R(x + OX - wd / 2), Y0 = R(y + OY - rows.length / 2); rows.forEach((l, j) => { for (let i = 0; i < wd; i++){ const c = C[l[i]], a = X0 + i, b = Y0 + j; if (c === undefined || a < 0 || b < 0 || a >= W || b >= H) continue; const k = b * W + a; id[k] = no; mt[k] = 0; dc[k] = c; } }); };

  // ink around the outside, coloured lines where one part lies on another, and the short shadows parts throw to the lower right
  function finish(at){
    // a lone pixel sticking out of an arm is a wart, not a hair
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++){ const i = y * W + x; if (grp[id[i]] > 9 && mt[i] === FUR && !id[i - 1] + !id[i + 1] + !id[i - W] + !id[i + W] > 2) id[i] = 0; }
    // a slit of two pixels between two parts would turn into a thick black bar: fill it with the deep shade of the part behind
    const slit = (step, len, stride, count) => { for (let q = 0; q < count; q++){ let run = 9, last = 0; for (let k = 0, i = q * stride; k < len; k++, i += step){ const b = id[i]; if (!b){ run++; continue; } if (run > 1 && run < 3 && last && grp[last] !== grp[b] && grp[last] !== 31 && grp[b] !== 31){ const j = last < b ? i - (run + 1) * step : i, m = Math.min(last, b), c = mt[j]; for (let e = 1; e <= run; e++){ id[i - e * step] = m; mt[i - e * step] = c || FUR; tn[i - e * step] = 3; } } run = 0; last = b; } } };
    slit(1, W, W, H); slit(W, H, 1, W);
    // small windows (an arm against the cheek) are closed the same way
    let top = 0; const seen = mark; seen.fill(0); const flood = (i, on) => { top = 0; stack[top++] = i; seen[i] = on; for (let k = 0; k < top; k++){ const a = stack[k], x = a % W; if (x > 0 && !id[a - 1] && !seen[a - 1]){ seen[a - 1] = on; stack[top++] = a - 1; } if (x < W - 1 && !id[a + 1] && !seen[a + 1]){ seen[a + 1] = on; stack[top++] = a + 1; } if (a >= W && !id[a - W] && !seen[a - W]){ seen[a - W] = on; stack[top++] = a - W; } if (a < W * H - W && !id[a + W] && !seen[a + W]){ seen[a + W] = on; stack[top++] = a + W; } } return top; };
    flood(0, 1); for (let i = 0; i < W * H; i++) if (!id[i] && !seen[i]){ const n = flood(i, 2), m = id[i - 1]; if (n < 20 && m) for (let k = 0; k < n; k++){ id[stack[k]] = m; mt[stack[k]] = mt[i - 1] || FUR; tn[stack[k]] = 3; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const i = y * W + x, a = id[i], g = grp[a]; let ln = 0, f = arm[a], out = 0;
      for (let k = 0; k < 4; k++){ const X1 = x + (k === 0) - (k === 1), Y1 = y + (k === 2) - (k === 3); if (X1 < 0 || Y1 < 0 || X1 >= W || Y1 >= H) continue; const b = id[Y1 * W + X1]; if (b <= a) continue; if (!a){ out = 1; f |= arm[b]; } else if (y >= OY && arm[b] && !arm[a]){ ln = 3; f |= arm[b]; } else if (grp[b] !== g && edge[b] && !(g === 1 && grown(b, X1, Y1))){ if (edge[b] > ln) ln = edge[b]; f |= arm[b]; } }
      front[i] = f; if (!a){ px[i] = out ? ink : -1; continue; }
      if (ln){ px[i] = !mt[i] || ln > 2 || f && y >= OY ? ink : RAMP[mt[i]][ln === 2 ? 5 : 4]; continue; } if (!mt[i]){ px[i] = dc[i]; continue; }
      let s = tn[i]; if (x > 1 && y > 2) for (let k = 1; k < 4; k++){ const b = id[i - W * k - (k > 1 ? 1 : 0)]; if (b > a && grp[b] !== g && cast[b] >= k && !(g === 1 && grown(b, x, y - k))){ s = s < 2 ? 2 : 3; break; } } px[i] = RAMP[mt[i]][s]; }
    return { px, front, w: W, h: H, ox: OX, oy: OY, at: { L: at.L, R: at.R, tool: at.tool || null, mouth: at.mouth, hat: at.hat } }; }
  // as a picture (for the logo)
  function canvas(p, cut){ const s = paint(p), c = document.createElement('canvas'); c.width = s.w; c.height = s.h; const g = c.getContext('2d'), d = g.createImageData(s.w, s.h); s.px.forEach((v, i) => { if (v < 0 || cut !== undefined && !s.front[i] && (i / s.w | 0) >= s.oy + cut) return; d.data[i * 4] = v >> 16; d.data[i * 4 + 1] = v >> 8 & 255; d.data[i * 4 + 2] = v & 255; d.data[i * 4 + 3] = 255; }); g.putImageData(d, 0, 0); return c; }
  return { paint, canvas, HEART };
})();
