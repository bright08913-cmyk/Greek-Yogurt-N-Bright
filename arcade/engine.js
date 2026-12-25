/* ---------- R32: draws every sprite of the arcade look on the phone ----------
   Each fruit / biscuit / cup is a small solid, but it is painted like a hand-made arcade sprite: four flat tones per colour
   (shadows lean violet, lights lean yellow), a hard white glint, dark plum outlines, whole pixels only — no soft shading. */
const R32_SRC = () => {
  const PI = Math.PI, sin = Math.sin, cos = Math.cos, sqrt = Math.sqrt, abs = Math.abs, min = Math.min, max = Math.max;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const len2 = (a, b) => sqrt(a * a + b * b), len3 = (a, b, c) => sqrt(a * a + b * b + c * c);
  const hex = h => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(v => v * v); };   // gamma 2 → linear
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const WHITE = [1, 1, 1];
  // cheap value noise, stable between frames
  const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  function noise(x, y, z){ const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
             l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v), w); }

  // material scratch: colour (linear), specular strength, gloss, light bleeding through (fruit flesh, yogurt)
  const M = { c: WHITE, sp: 0, gl: 20, ss: 0 };
  const mat = (c, sp, gl, ss) => { M.c = c; M.sp = sp || 0; M.gl = gl || 20; M.ss = ss || 0; };

  /* ---------- shapes: f = signed distance in local space (about 1 unit big), m = material at a surface point ---------- */
  const ellipsoid = (x, y, z, a, b, c) => { const k0 = len3(x / a, y / b, z / c), k1 = len3(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-6 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
  const rbox = (x, y, z, a, b, c, r) => { const qx = abs(x) - a + r, qy = abs(y) - b + r, qz = abs(z) - c + r;
    return len3(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r; };
  const cyl = (x, y, z, r, h, rd) => { const dx = len2(x, z) - r + rd, dy = abs(y) - h + rd; return min(max(dx, dy), 0) + len2(max(dx, 0), max(dy, 0)) - rd; };
  const capsule = (x, y, z, ax, ay, az, bx, by, bz, r) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
    const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return len3(px - dx * h, py - dy * h, pz - dz * h) - r; };
  const FIB = (n => { const o = []; for (let i = 0; i < n; i++){ const y = 1 - (i + .5) / n * 2, r = sqrt(1 - y * y), a = i * 2.39996; o.push([cos(a) * r, y, sin(a) * r]); } return o; })(30);
  const tone = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

  const SHAPES = {
    ball: c => ({ r: 1.02, f: (x, y, z) => ellipsoid(x, y, z, 1, .96, 1), m: () => mat(c, 1, 26) }),
    blue: c => { const deep = tone(c, .13), crown = tone(c, .5);
      return { r: 1.1, f: (x, y, z) => ellipsoid(x, y, z, 1, .92, 1),
        m: (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x), star = .34 + .15 * cos(a * 5); if (y > .3 && q < star - .1) return mat(deep, 0, 10); if (y > .3 && q < star + .1) return mat(crown, 0, 10); mat(c, 1, 22); } }; },
    grape: c => { const scar = hex('#8A5A34');
      return { r: 1.2, f: (x, y, z) => ellipsoid(x, y, z, .92, 1.12, .92), m: (x, y, z) => y > .8 && len2(x, z) < .17 ? mat(scar, 0, 8) : mat(c, 1, 24) }; },
    apple: c => { const flesh = hex('#FFF2BE'), core = hex('#FFD27A'), seed = hex('#6B3418'), A = .62, ca = cos(A), sa = sin(A);
      return { r: 1.15, f: (x, y, z) => { const Y = y + .58; let d = max(ellipsoid(x, Y, z, .98, 1.06, 1.06), abs(z) * ca - Y * sa); return max(d, .26 - len2(x * .5, Y + .02)); },
        m: (x, y, z) => { const Y = y + .58, k = len3(x / .98, Y / 1.06, z / 1.06); if (k > .87) return mat(c, 1, 26);
          if (len2((x - .16) * 1.1, (Y - .42) * .7) < .1) return mat(seed, 0, 10); mat(len2(x * .62, Y - .02) < .36 ? core : flesh, 0, 10); } }; },
    // the whole apple, for the picker button (in the bowl it is always cut)
    whole: c => { const stem = hex('#7A4320'), leaf = hex('#46C060'), st = (x, y, z) => capsule(x, y, z, 0, .55, 0, .1, 1.12, 0, .09), lf = (x, y, z) => ellipsoid(x - .46, y - 1 - x * .1, z - .05, .36, .17, .22);
      return { r: 1.28, f: (x, y, z) => { const q = len2(x, z), w = 1 - .16 * smooth(.1, -1, y); return min((len3(x / w, y / .92, z / w) - 1) * .8 + .34 * smooth(.5, 0, q) * smooth(.2, .9, y), st(x, y, z), lf(x, y, z)); },
        m: (x, y, z) => lf(x, y, z) < .03 ? mat(leaf, 0, 10) : st(x, y, z) < .03 ? mat(stem, 0, 10) : mat(c, 1, 14) }; },
    banana: c => { const face = hex('#FFF7C9'), ring = hex('#FFE584'), edge = hex('#FFC83D'), dot = hex('#B07A2A');
      return { r: 1.08, f: (x, y, z) => cyl(x, y, z, 1, .36, .08),
        m: (x, y, z) => { const q = len2(x, z); if (q > .88) return mat(edge, 0, 14);
          for (let k = 0; k < 3; k++){ const b = k * 2.094 + .5; if (len2(x - cos(b) * .27, z - sin(b) * .27) < .12) return mat(dot, 0, 8); }
          mat(q < .5 ? ring : face, 0, 20); } }; },
    berry: c => { const seed = hex('#FFE27A'), leaf = hex('#46C060'), W = y => .7 + .3 * clamp(y, -1.1, .55);
      const leafD = (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x); return max(abs(y - .74 + q * q * .3) - .09, q - (.4 + .36 * abs(cos(a * 2.5)))) * .6; };
      return { r: 1.3, f: (x, y, z) => { const w = W(y); return min((len3(x / w, y / 1.06, z / w) - 1) * .52, leafD(x, y, z)); },
        m: (x, y, z) => { if (leafD(x, y, z) < .03) return mat(leaf, 0, 14); const a = Math.atan2(z, x) / 6.283 * 9, row = y * 3.1 + .2, o = (Math.floor(row) & 1) * .5, u = a + o - Math.floor(a + o) - .5, v = row - Math.floor(row) - .5;
          mat(len2(u * .8, v) < .2 ? seed : c, len2(u * .8, v) < .2 ? 0 : 1, 26); } }; },
    rasp: c => ({ r: 1.15, f: (x, y, z) => { let d = 9; for (let i = 0; i < 22; i++){ const p = FIB2[i], e = len3(x - p[0] * .66, y - p[1] * .74, z - p[2] * .66) - .36; if (e < d) d = e; } return y > .74 ? max(d, .24 - len2(x, z)) : d; }, m: () => mat(c, .9, 16) }),
    slice: (c, L) => { const skin = hex(L.skin || '#8A6A3A'), inner = hex(L.inner || '#F4F8D9'), sd = L.seeds ? hex(L.seeds) : null;
      return { r: 1.08, f: (x, y, z) => cyl(x, y, z, 1, .26, .07),
        m: (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x); if (q > .88) return mat(skin, 0, 10);
          if (sd){ const n = 9, t = a / 6.283 * n, u = (t - Math.floor(t) - .5) * q * 6.283 / n; if (len2(u, (q - .54) * .7) < .09) return mat(sd, 0, 20); } mat(q < .3 ? inner : c, 0, 20); } }; },
    citrus: c => { const pith = hex('#FFF3D6');
      return { r: 1.08, f: (x, y, z) => cyl(x, y, z, 1, .26, .07),
        m: (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x), t = a / 6.283 * 7, u = abs(t - Math.floor(t) - .5) * q; if (q > .9) return mat(c, 0, 20); mat(q > .78 || q < .14 || u > .5 * q - .07 ? pith : c, 0, 20); } }; },
    cube: c => ({ r: 1.3, f: (x, y, z) => rbox(x, y, z, .8, .72, .8, .1), m: () => mat(c, .8, 24) }),
    cherry: c => { const stem = hex('#4FAE4A'), st = (x, y, z) => min(capsule(x, y, z, -.5, .1, 0, .1, 1.1, -.1, .09), capsule(x, y, z, .55, .05, .1, .1, 1.1, -.1, .09));
      return { r: 1.35, f: (x, y, z) => min(len3(x + .52, y + .35, z) - .62, len3(x - .55, y + .4, z - .12) - .62, st(x, y, z)), m: (x, y, z) => st(x, y, z) < .02 ? mat(stem, 0, 10) : mat(c, 1, 26) }; },
    seeds: c => { const P = [[-.55, 0, .1, .44], [.05, .05, -.5, .44], [.6, 0, -.05, .44], [-.15, .1, .5, .46], [.4, .05, .62, .42], [.05, .5, .05, .44]];
      return { r: 1.25, f: (x, y, z) => { let d = 9; for (const p of P){ const e = len3(x - p[0], (y - p[1]) * .85, z - p[2]) - p[3]; if (e < d) d = e; } return d; }, m: () => mat(c, 1, 18) }; },
    /* --- toppings of the shop --- */
    scoop: () => { const c = hex('#FFFFFF');                        // a clean ice-cream ball with a frilly skirt
      return { r: 1.3, f: (x, y, z) => { const a = Math.atan2(z, x), q = len2(x, z), R = .84 + .07 * cos(a * 7); return min(len3(x, y - .06, z) - .98, len2(q - R, (y + .6) * 1.05) - (.24 + .05 * cos(a * 7))) * .85; }, m: () => mat(c, .7, 30) }; },
    biscuit: () => { const c = hex('#F0A24C'), lo = hex('#B9642A');
      return { r: 1.75, f: (x, y, z) => { const e = .06 * cos(x * 11) * smooth(.55, .7, abs(z)) + .06 * cos(z * 11) * smooth(1.2, 1.35, abs(x)); return rbox(x, y, z, 1.4 + e, .27, .78 + e, .08) * .9; },
        m: (x, y, z) => { const b = rbox(x, 0, z, 1.08, 9, .48, .14); mat(y > .15 && (abs(b) < .075 || b < -.1 && abs(z) < .2 && abs(abs(x) - .4) < .16) ? lo : c, 0, 14); } }; },
    oreo: () => { const k = hex('#4B3A66'), hi = hex('#8A76B8'), cream = hex('#FFFFFF');
      return { r: 1.12, f: (x, y, z) => abs(y) < .15 ? cyl(x, y, z, .92, .22, .05) : min(cyl(x, y - .32, z, 1, .17, .05), cyl(x, y + .32, z, 1, .17, .05)),
        m: (x, y, z) => { if (abs(y) < .16) return mat(cream, 0, 14); const q = len2(x, z), a = Math.atan2(z, x); mat(y > .4 && (abs(q - .74) < .07 || q < .16 || abs(q - .44) < .1 && cos(a * 6) > .1) ? hi : k, 0, 16); } }; },
    sandwich: () => { const c = hex('#F0A24C'), lo = hex('#B9642A'), cream = hex('#FFFFFF');
      return { r: 1.85, f: (x, y, z) => { const e = .055 * cos(x * 11) * smooth(.58, .72, abs(z)) + .055 * cos(z * 11) * smooth(1.2, 1.35, abs(x));
          return min(rbox(x, y - .47, z, 1.42 + e, .2, .8 + e, .07), rbox(x, y + .47, z, 1.42 + e, .2, .8 + e, .07), rbox(x, y, z, 1.36 + .06 * sin(x * 7 + z * 3), .32, .76 + .05 * sin(x * 7), .1)) * .88; },
        m: (x, y, z) => { if (abs(y) < .285) return mat(cream, 0, 16); const b = rbox(x, 0, z, 1.1, 9, .5, .14); mat(y > .56 && (abs(b) < .07 || b < -.1 && abs(z) < .2 && abs(abs(x) - .42) < .15) ? lo : c, 0, 14); } }; },
    crumb: c => ({ r: 1.05, f: (x, y, z) => len3(x, y, z) - 1, m: () => mat(c, 0, 12) }),
    /* --- things for the rest of the app --- */
    coin: c => { const deep = hex('#F08A12'), hi = hex('#FFF1A8');
      const star = (x, y) => { const a = Math.atan2(x, y), q = len2(x, y), n = PI / 5, b = abs(((a % (2 * n)) + 3 * n) % (2 * n) - n); return q * cos(b - n) * (1 + .55 * (1 - b / n) * .0) - .6 * (1 - .52 * (b / n)) * cos(b - n); };
      return { r: 1.08, f: (x, y, z) => cyl(x, z, y, 1, .17, .05), m: (x, y, z) => { const q = len2(x, y); if (abs(z) < .12) return mat(deep, 0, 20); mat(star(x, y) < 0 ? hi : q > .8 ? c : deep, q > .8 ? 1 : 0, 16); } }; },
    bauble: c => { const cap = hex('#FFC93C'), capD = (x, y, z) => min(cyl(x, y - 1.02, z, .28, .16, .03), abs(len2(len2(x, y - 1.3) - .13, z)) - .06), band = hex('#FFFFFF');
      return { r: 1.55, f: (x, y, z) => min(len3(x, y, z) - .98, capD(x, y, z)), m: (x, y, z) => capD(x, y, z) < .02 ? mat(cap, 0, 40) : mat(abs(y + .05) < .15 ? band : c, 1, 24) }; },
    box: (c, L) => { const [a, b, d, r] = L.dim; return { r: len3(a, b, d) + .05, f: (x, y, z) => rbox(x, y, z, a, b, d, r || .04), m: (x, y, z) => { if (L.mat) return L.mat(x, y, z, mat); mat(c, 0, 10); } }; },
    star: c => ({ r: 1.15, f: (x, y, z) => { const a = Math.atan2(x, y), q = len2(x, y), n = PI / 5, b = abs(((a % (2 * n)) + 3 * n) % (2 * n) - n), px = q * cos(n - b), py = q * sin(n - b), cx = .54 * cos(n), cy = .54 * sin(n), ex = cx - 1, d = ((px - 1) * cy - py * ex) / len2(ex, cy); return max(d, abs(z) - .36 * (1 - q * .72)) * .7; }, m: () => mat(c, 1, 20) })
  };
  const FIB2 = (n => { const o = []; for (let i = 0; i < n; i++){ const y = 1 - (i + .5) / n * 2, r = sqrt(1 - y * y), a = i * 2.39996; o.push([cos(a) * r, y, sin(a) * r]); } return o; })(22);
  const shapeCache = {};
  function shape(kind, color, L){ const k = kind + '|' + (color || '') + '|' + (L && L.key || (L && (L.skin || '') + (L.inner || '') + (L.seeds || '')) || '');
    return shapeCache[k] || (shapeCache[k] = Object.assign(SHAPES[kind](hex(color || '#FFFFFF'), L || {}), { kind })); }

  /* rotation matrix from yaw (around the bowl), pitch, roll — columns are the local axes in world space */
  function rot(yaw, pit, rol){ const cy = cos(yaw), sy = sin(yaw), cp = cos(pit), sp = sin(pit), cr = cos(rol), sr = sin(rol);
    return [cy * cr + sy * sp * sr, -cy * sr + sy * sp * cr, sy * cp,   cp * sr, cp * cr, -sp,   -sy * cr + cy * sp * sr, sy * sr + cy * sp * cr, cy * cp]; }

  /* ---------- the cup: wide, white, with a checker band in the menu's own colour ---------- */
  const RIM = 34.5, LEVEL = -1.6, DEEP = 21;                   // rim radius, yogurt level under the rim, cup depth (world units)
  const bowlR = y => { const t = clamp(-y / DEEP, 0, 1); return RIM - 11.5 * Math.pow(t, 1.5); };
  const PORC = hex('#FFFFFF');
  function bowlMat(a, y, sty){ const v = -y;            // a = angle on the cup, y = height under the rim
    if (v < 1.4) return mat(PORC, 0, 40);
    if (v > DEEP - .6) return mat(sty.b, 0, 30);
    if (v >= 5.4 && v < 14.4){ const n = 15, u = Math.floor(((a / 6.28318) % 1 + 1) % 1 * n * 2) & 1, r = v < 9.9 ? 0 : 1; return mat(u ^ r ? sty.a : sty.c, 0, 30); }
    mat(PORC, 0, 44); }
  const styCache = {};
  function styleOf(b){ const k = typeof b === 'string' ? b : b.a + b.b; if (styCache[k]) return styCache[k];
    const d = b === 'xmas' ? { a: '#F0364A', b: '#1FA25C', c: '#FFFFFF' } : typeof b === 'object' ? b : { a: '#FF5C98', b: '#FF5C98', c: '#FFFFFF' };
    return styCache[k] = { a: hex(d.a), b: hex(d.b || d.a), c: hex(d.c || '#FFFFFF') }; }

  /* ---------- yogurt surface: a height map (spoon swirl), sampled with the turntable angle ---------- */
  const HN = 96;
  function heightMap(kind){
    const h = new Float32Array(HN * HN);
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++){
      const x = (i / (HN - 1) * 2 - 1), z = (j / (HN - 1) * 2 - 1), r = min(1, len2(x, z)), a = Math.atan2(z, x);
      const sw = .5 + .5 * sin(a + r * 14 + .7 * sin(a * 2)), ridge = 1 - Math.pow(1 - sw, 2.4);
      let v = 3.4 * (1 - r * r) + 2.7 * ridge * smooth(1, .8, r) * smooth(0, .16, r) - 1.0 * smooth(.9, 1, r);
      if (kind === 'swirl'){   // plain greek yogurt: a tall soft swirl with a curled peak
        const px = x + .06 * sin(r * 6), t = min(1, len2(px, z) / .74), s2 = .5 + .5 * sin(a - t * 15 + 1.2);
        v = v * smooth(.55, 1, r) + 2.2 + 17 * Math.pow(1 - t, 1.15) + 4.2 * (1 - Math.pow(1 - s2, 1.7)) * smooth(1, .75, t) * smooth(0, .2, t); }
      h[j * HN + i] = v; }
    return h; }
  const HM = {}; const hm = k => HM[k] || (HM[k] = heightMap(k));
  const YR = 32.2;
  function sampleH(h, x, z){ const u = clamp((x / YR + 1) * .5, 0, 1) * (HN - 1), v = clamp((z / YR + 1) * .5, 0, 1) * (HN - 1), i = min(HN - 2, u | 0), j = min(HN - 2, v | 0), a = u - i, b = v - j, k = j * HN + i;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + HN] * (1 - a) + h[k + HN + 1] * a) * b; }
  const surfaceY = (x, z, kind) => LEVEL + sampleH(hm(kind || 'dish'), x, z);        // where a topping rests (bowl space)

  /* syrup / caramel: a zig-zag line projected straight down on whatever is there. t = how much has been poured (0..1) */
  function drizzle(X, Z, t){ if (t <= 0) return 0; const x = Z * .94 + X * .34, z = X * .94 - Z * .34, s = (x / 28 + 1) * .5; if (s < 0 || s > t || len2(x, z) > 30) return 0;
    const p = s * 5.5, tri = abs((p - Math.floor(p)) * 2 - 1) * 2 - 1, reach = 25 * sqrt(max(0, 1 - Math.pow(x / 30, 2)));
    const d = abs(z - tri * reach) / sqrt(1 + Math.pow(reach * 5.5 * 4 / 56, 2)); return d < 1.75 ? 1 : 0; }

  /* ---------- one picture ----------
     o = { w, h, k (pixels per unit), cx, cy (screen spot of the bowl centre), pitch, turn, bowl:'base'|'xmas'|null, dish:'dish'|'swirl'|null,
           items:[{s:shape, p:[x,y,z], r:rot(), z:scale, own:true=already in world space}], syrup:{t,c}, light, outline, ss:1|2 } */
  let OBJ = 0; const YOG = hex('#FFFFFF'), CHOC = {};
  let B = null;                                        // reused buffers
  function buffers(n){ if (B && B.n >= n) return B; const f = () => new Float32Array(n);
    return B = { n, d: f(), nx: f(), ny: f(), nz: f(), sp: f(), gl: f(), wx: f(), wy: f(), wz: f(), A: new Uint8Array(n), M: new Array(n), P: new Int32Array(n) }; }
  const shellCache = {};
  function render(o){
    const S = o.ss || 1, W = o.w * S, H = o.h * S, k = o.k * S, cx = (o.cx === undefined ? o.w / 2 : o.cx) * S, cy = (o.cy === undefined ? o.h / 2 : o.cy) * S;
    const P = (o.pitch === undefined ? 28 : o.pitch) * PI / 180, sP = sin(P), cP = cos(P), N = W * H, q = buffers(N), turn = o.turn || 0, ct = cos(turn), st = sin(turn);
    const D = q.d; D.fill(-1e9, 0, N); q.A.fill(0, 0, N);
    const put = (i, dep, x, y, z, nx, ny, nz) => { D[i] = dep; q.wx[i] = x; q.wy[i] = y; q.wz[i] = z; q.nx[i] = nx; q.ny[i] = ny; q.nz[i] = nz;
      q.M[i] = M.c; q.sp[i] = M.sp; q.gl[i] = M.gl; q.A[i] = OBJ; };
    // screen → world on the plane "depth = dep": x = sx, y = dep*sP - sy*cP, z = dep*cP + sy*sP   (sy down)
    if (o.bowl){                                        // porcelain shell: geometry never changes with the turn, only the pattern does
      const key = [W, H, k, cx, cy, P].join(); let sh = shellCache[key];
      if (!sh){ sh = [];
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++){
          const sx = (i + .5 - cx) / k, sy = (j + .5 - cy) / k; if (abs(sx) > RIM + 1.6) continue;
          let dep = 40, hit = 0, x, y, z;
          const f = (x, y, z) => { const q = len2(x, z), lip = len2(q - RIM + .3, y + .2) - 1.25;                                 // rolled lip
            const body = max(abs(q - bowlR(y) + .75) - .8, y, -y - DEEP) * .62, foot = max(abs(q - 20) - 1.6, -y - DEEP - 2.2, y + DEEP - .5) * .8, base = max(q - 22.6, abs(y + DEEP - .6) - .7) * .8;
            return min(lip, body, foot, base); };
          for (let n = 0; n < 70; n++){ y = dep * sP - sy * cP; z = dep * cP + sy * sP; x = sx; const d = f(x, y, z); if (d < .06){ hit = 1; break; } dep -= max(d, .05); if (dep < -60) break; }
          if (!hit) continue;
          const e = .12, nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e), l = len3(nx, ny, nz) || 1;
          const inside = (x * nx + z * nz) < 0 && y < -.4; sh.push([j * W + i, dep, x, y, z, nx / l, ny / l, nz / l, Math.atan2(z, x), inside]); }
        shellCache[key] = sh; }
      const sty = styleOf(o.bowl); OBJ = 1; 
      for (let n = 0; n < sh.length; n++){ const s = sh[n]; if (s[9]) mat(PORC, 0, 30); else bowlMat(s[8] + turn, s[3], sty); put(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]); }
    }
    if (o.dish){                                        // yogurt
      OBJ = 2; const h = hm(o.dish), YC = YOG, top = o.dish === 'swirl' ? 26 : 8;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++){
        const sx = (i + .5 - cx) / k, sy = (j + .5 - cy) / k; if (abs(sx) > YR) continue;
        const zz = YR * YR - sx * sx, far = sqrt(zz);
        // start where the ray enters the slab above the highest point or the cylinder front
        let dep = min((top + LEVEL + sy * cP) / sP, (far - sy * sP) / cP), hit = 0, x, y, z, last = 0; const step = .9, end = (-far - sy * sP) / cP;
        while (dep > end){ y = dep * sP - sy * cP; z = dep * cP + sy * sP; if (y < LEVEL - 4) break;
          const lx = sx * ct - z * st, lz = sx * st + z * ct, g = y - LEVEL - sampleH(h, lx, lz);
          if (g < 0){ if (!last && y < LEVEL - .5) break; dep += step * .5; for (let n = 0; n < 5; n++){ y = dep * sP - sy * cP; z = dep * cP + sy * sP; const g2 = y - LEVEL - sampleH(h, sx * ct - z * st, sx * st + z * ct); dep += (g2 < 0 ? 1 : -1) * step * .25 / (1 << n); } hit = 1; break; }
          last = g; dep -= max(step, g * .45); }
        if (!hit) continue; y = dep * sP - sy * cP; z = dep * cP + sy * sP;
        const id = j * W + i; if (D[id] > dep + .2) continue;
        const lx = sx * ct - z * st, lz = sx * st + z * ct, e = .7;
        const gx = (sampleH(h, lx + e, lz) - sampleH(h, lx - e, lz)) / (2 * e), gz = (sampleH(h, lx, lz + e) - sampleH(h, lx, lz - e)) / (2 * e);
        const wx = gx * ct + gz * st, wz = -gx * st + gz * ct, l = sqrt(1 + wx * wx + wz * wz);
        mat(YC, 0, 22); put(id, dep, sx, y, z, -wx / l, 1 / l, -wz / l); }
    }
    let on = 2; for (const it of (o.items || [])){ on++;
      const s = it.s, z0 = it.z || 1; if (z0 < .02) continue; OBJ = s.kind === 'crumb' ? 250 : min(249, on);
      let [px, py, pz] = it.p, R = it.r;
      if (!it.own){ const x = px * ct + pz * st, z = -px * st + pz * ct; px = x; pz = z; const m = R; R = [m[0] * ct + m[6] * st, m[1] * ct + m[7] * st, m[2] * ct + m[8] * st, m[3], m[4], m[5], -m[0] * st + m[6] * ct, -m[1] * st + m[7] * ct, -m[2] * st + m[8] * ct]; }
      const sq = it.q || 1, cxs = cx + px * k, cys = cy + (pz * sP - py * cP) * k, cd = py * sP + pz * cP, br = s.r * z0 * max(1, 1 / sq), pr = br * k;
      const i0 = max(0, Math.floor(cxs - pr)), i1 = min(W - 1, Math.ceil(cxs + pr)), j0 = max(0, Math.floor(cys - pr)), j1 = min(H - 1, Math.ceil(cys + pr));
      // local ray direction (into the picture)
      const dy = -sP, dz = -cP, ldx = R[3] * dy + R[6] * dz, ldy = R[4] * dy + R[7] * dz, ldz = R[5] * dy + R[8] * dz, f = s.f, eps = max(.012, .35 / (k * z0));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++){
        const ax = (i + .5 - cxs) / k, ay = (j + .5 - cys) / k, rr = ax * ax + ay * ay; if (rr > br * br) continue;
        const hh = sqrt(br * br - rr), id = j * W + i; if (D[id] > cd + hh) continue;
        // start point relative to the item centre, in world then local space
        const wy = hh * sP - ay * cP, wz = hh * cP + ay * sP;
        let x = (R[0] * ax + R[3] * wy + R[6] * wz) / z0, y = (R[1] * ax + R[4] * wy + R[7] * wz) / z0 , z = (R[2] * ax + R[5] * wy + R[8] * wz) / z0, t = 0, hit = 0; const T = 2 * hh / z0;
        for (let n = 0; n < 48; n++){ const d = f(x + ldx * t, y + ldy * t, z + ldz * t); if (d < eps){ hit = 1; break; } t += d; if (t > T) break; }
        if (!hit) continue; const dep = cd + hh - t * z0; if (dep < D[id]) continue;
        x += ldx * t; y += ldy * t; z += ldz * t;
        const e = .03, f0 = f(x, y, z); let nx = f(x + e, y, z) - f0, ny = f(x, y + e, z) - f0, nz = f(x, y, z + e) - f0; const l = len3(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        s.m(x, y, z); if (it.hot > .12){ M.c = WHITE; M.sp = 0; }
        put(id, dep, px + ax, dep * sP - (cys + ay * k - cy) / k * cP, dep * cP + (cys + ay * k - cy) / k * sP, R[0] * nx + R[1] * ny + R[2] * nz, R[3] * nx + R[4] * ny + R[5] * nz, R[6] * nx + R[7] * ny + R[8] * nz); }
    }
    if (o.syrup && o.syrup.t > 0){ const k0 = o.syrup.c || '#6B3318', c = CHOC[k0] || (CHOC[k0] = hex(k0));
      for (let i = 0; i < N; i++) if (q.A[i] && q.ny[i] > .1 && q.wy[i] > LEVEL - 1.2){ const x = q.wx[i], z = q.wz[i], lx = x * ct - z * st, lz = x * st + z * ct; if (drizzle(lx, lz, o.syrup.t) > .3){ q.M[i] = c; q.sp[i] = 1; q.gl[i] = 14; } } }
    return shadeAll(o, W, H, S, k, sP, cP, q); }

  /* ---------- paint: four flat tones per colour, picked by how much light a spot gets ---------- */
  const HSV = (r, g, b) => { const mx = max(r, g, b), mn = min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, mx ? d / mx : 0, mx]; };
  const RGB = (h, s, v) => { h = ((h % 360) + 360) % 360 / 60; const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f)); return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6]; };
  const pack = c => (clamp(Math.round(c[0] * 255), 0, 255) << 16) | (clamp(Math.round(c[1] * 255), 0, 255) << 8) | clamp(Math.round(c[2] * 255), 0, 255);
  const toward = (h, t, n) => { const d = ((t - h + 540) % 360) - 180; return h + clamp(d, -n, n); };
  const INK = 0x3A1F4E, ramps = new Map();
  function rampOf(lin){ let R = ramps.get(lin); if (R) return R; const c = lin.map(v => sqrt(v)), [h, s, v] = HSV(...c);
    if (s < .1 && v > .8) R = [0x9FA6EE, 0xCFD8FF, 0xFFFFFF, 0xFFFFFF, 0x6C62B8];                                    // white: icy lilac shadows
    else if (v > .8 && s < .62 && h > 18 && h < 72) R = [pack(RGB(h - 16, min(1, s * 1.35 + .2), v * .8)), pack(RGB(h - 9, min(1, s * 1.2 + .1), v * .93)), pack(c), pack(mix3(c, WHITE, .5)), pack(mix3(RGB(h - 20, .7, .42), [.23, .12, .31], .4))];   // cream, banana, apple flesh: shade to peach, never grey
    else { const S = min(1, s * 1.14 + .03), hs = toward(h, 268, 10), hd = toward(h, 268, 20), hl = toward(h, 56, 9);
      R = [pack(RGB(hd, min(1, S * 1.1), v * .56)), pack(RGB(hs, min(1, S * 1.06), v * .8)), pack(RGB(h, S, min(1, v * 1.04))), pack(mix3(RGB(hl, S * .8, min(1, v * 1.12)), WHITE, .24)), pack(mix3(RGB(hd, min(1, S * 1.1), v * .3), [.23, .12, .31], .45))]; }
    if (ramps.size > 400) ramps.clear(); ramps.set(lin, R); return R; }
  const LIGHTS = { day: [-.5, .78, .52] };
  function shadeAll(o, W, H, S, k, sP, cP, q){
    const li = LIGHTS.day, ll = len3(...li), Lx = li[0] / ll, Ly = li[1] / ll, Lz = li[2] / ll, D = q.d, PX = q.P;
    const vy = Lz * sP - Ly * cP, vd = Ly * sP + Lz * cP; let hx = Lx, hy = Ly + sP, hz = Lz + cP; const hl = len3(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++){
      const id = j * W + i, ob = q.A[id]; if (!ob) continue; const R = rampOf(q.M[id]);
      let nx = q.nx[id], ny = q.ny[id], nz = q.nz[id]; const nl = len3(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      let v = nx * Lx + ny * Ly + nz * Lz, b;
      if (ob === 2){ b = v > .7 ? 2 : v > .44 ? 1 : 0;                                    // yogurt: mostly white, swirl in icy tones, one flat shadow under toppings
        if (b) for (let n = 1; n <= 7; n++){ const t = n * .95, x = (i + Lx * t * k) | 0, y = (j + vy * t * k) | 0; if (x < 0 || y < 0 || x >= W || y >= H) break; const ot = q.A[y * W + x], e = D[y * W + x] - (D[id] + vd * t); if (ot > 2 && ot < 250 && e > .3 && e < 14){ b = 1; break; } } }
      else if (ob === 1) b = q.wx[id] > 0 && nz < .62 && nx > .5 ? (nx > .86 ? 0 : 1) : nx < -.93 ? 1 : 2;   // cup: big flat facets, like the old sprite
      else b = v > .9 ? 3 : v > .3 ? 2 : v > -.22 ? 1 : 0;
      if (ob === 1 && q.wy[id] > -1.4) b = nx > .5 && nz > .1 ? 1 : 2;
      let c = R[b]; if (q.sp[id] >= .5){ const nh = max(0, nx * hx + ny * hy + nz * hz); if (Math.pow(nh, q.gl[id]) > .62) c = 0xFFFFFF | 0x1000000; }
      PX[id] = c; }
    // whole pixels: each takes the commonest object under it, then that object's commonest tone
    const w = o.w, h = o.h, out = new Uint8ClampedArray(w * h * 4), O = new Uint8Array(w * h), CO = new Int32Array(w * h), DD = new Float32Array(w * h), LN = new Int32Array(w * h), cnt = new Int32Array(256), S2 = S * S;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ let best = 0, bn = 0;
      if (S === 1){ best = q.A[y * W + x]; } else { for (let n = 0; n < S2; n++){ const a = q.A[(y * S + (n / S | 0)) * W + x * S + n % S], m = ++cnt[a]; if (m > bn || m === bn && a > best){ bn = m; best = a; } } for (let n = 0; n < S2; n++) cnt[q.A[(y * S + (n / S | 0)) * W + x * S + n % S]] = 0; }
      if (!best) continue; const id = y * w + x; let bc = 0, cn = 0, gl = 0, de = -1e9, li2 = 0;
      for (let n = 0; n < S2; n++){ const a = (y * S + (n / S | 0)) * W + x * S + n % S; if (q.A[a] !== best) continue; const c = PX[a]; if (D[a] > de) de = D[a]; if (c & 0x1000000){ gl++; continue; } let m = 0; for (let u = 0; u < S2; u++){ const e = (y * S + (u / S | 0)) * W + x * S + u % S; if (q.A[e] === best && PX[e] === c) m++; } if (m > cn){ cn = m; bc = c; li2 = a; } }
      if (gl * 3 >= S2 || !cn) bc = 0xFFFFFF; O[id] = best; CO[id] = bc; DD[id] = de; LN[id] = cn ? rampOf(q.M[li2])[4] : 0x6C62B8; }
    // lonely pixels take their neighbours' colour
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++){ const id = y * w + x; if (O[id] < 1 || O[id] === 250 || CO[id] === 0xFFFFFF) continue; const c = CO[id], a = CO[id - 1], b = CO[id + 1], u = CO[id - w], d = CO[id + w]; if (c !== a && c !== b && c !== u && c !== d){ if (a === b && O[id - 1] === O[id]) CO[id] = a; else if (u === d && O[id - w] === O[id]) CO[id] = u; } }
    const line = o.outline !== false, ink = o.ink || INK, NB = [w, 1, -1, -w];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const id = y * w + x, a = id * 4, ob = O[id]; let c = CO[id], al = ob ? 255 : 0;
      for (let n = 0; n < 4; n++){ if (n === 0 && y === h - 1 || n === 1 && x === w - 1 || n === 2 && x === 0 || n === 3 && y === 0) continue; const m = id + NB[n], o2 = O[m]; if (!o2 || o2 === ob) continue;
        if (!ob){ if (line){ c = ink; al = 255; } break; }
        if (o2 === 250 || ob === 250 || DD[m] < DD[id] + .15) continue;                         // the one in front draws the line, on the one behind
        if (o2 === 1){ c = 0xCFD8FF; continue; } if (o2 === 2) continue; c = LN[m]; break; }
      if (al){ out[a] = c >> 16 & 255; out[a + 1] = c >> 8 & 255; out[a + 2] = c & 255; out[a + 3] = 255; } }
    return { w, h, data: out };
  }
  return { render, shape, rot, surfaceY, hex, LEVEL, RIM, SHAPES, mat, rampOf, INK };
};
const R32 = R32_SRC();
