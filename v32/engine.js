/* ---------- R32: a tiny software 3-D renderer that makes "pre-rendered" 32-bit sprites on the phone ----------
   Every bowl / fruit / biscuit is a small solid (signed-distance shape + material).  One pass writes depth, normals and
   colour, a second pass lights it (sun + sky + bounce, soft contact shadows, ambient occlusion), then the picture is
   dithered to 15-bit colour like the consoles of that era.  No libraries, no WebGL, no image files. */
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
    ball: c => ({ r: 1.02, f: (x, y, z) => ellipsoid(x, y, z, 1, .96, 1), m: () => mat(c, .55, 40, .3) }),
    blue: c => { const body = tone(c, .42), bloom = mix3(tone(c, .8), hex('#A9B8F2'), .3), deep = tone(c, .1), crown = tone(c, .62);
      return { r: 1.1, f: (x, y, z) => { let d = ellipsoid(x, y, z, 1, .9, 1); const q = len2(x, z);
          if (y > .3 && q < .7){ const a = Math.atan2(z, x), star = .3 + .13 * cos(a * 5); d -= .1 * smooth(.16, .02, abs(q - star)); d += .22 * smooth(.3, .08, q); } return d; },
        m: (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x), star = .3 + .13 * cos(a * 5);
          if (y > .3 && q < star - .06) return mat(deep, .1, 10, 0);
          if (y > .3 && q < star + .13) return mat(crown, .15, 16, 0);
          mat(mix3(body, bloom, .1 + .75 * noise(x * 2.4 + 5, y * 2.4, z * 2.4)), .4, 16, .08); } }; },
    grape: c => { const lite = mix3(c, WHITE, .35), scar = hex('#8A6A3C');
      return { r: 1.2, f: (x, y, z) => ellipsoid(x, y, z, .86, 1.14, .86),
        m: (x, y, z) => { const q = len2(x, z); if (y > .8 && q < .17) return mat(scar, 0, 8, 0);
          mat(mix3(c, lite, .55 * smooth(-.1, -1.1, y) + .18 * noise(x * 3, y * 1.2, z * 3)), 1, 46, .75); } }; },
    // a cored wedge: red skin outside, two cream faces, a shallow scoop where the core was, one seed half hidden (two seeds look like eyes)
    apple: c => { const flesh = hex('#FFF4D2'), core = hex('#F3DC98'), seed = hex('#6B3A1C'), streak = hex('#FFB55A'), A = .62, ca = cos(A), sa = sin(A);
      return { r: 1.15, f: (x, y, z) => { const Y = y + .58; let d = max(ellipsoid(x, Y, z, .98, 1.06, 1.06), abs(z) * ca - Y * sa); return max(d, .3 - len2(x * .5, Y + .02)); },
        m: (x, y, z) => { const Y = y + .58, k = len3(x / .98, Y / 1.06, z / 1.06);
          if (k > .93){ const a = x * 9 + 2 * noise(x * 3, 1, z * 3); return mat(mix3(c, streak, .5 * smooth(.62, .95, noise(a, z * 1.4 + 3, 2)) + .3 * smooth(.75, 1, abs(x))), .7, 50, .12); }
          const q = len2(x * .62, Y - .02), dx = x - .17, dy = Y - .37; if (len2(dx * .9 + dy * .3, (dy - dx * .3) * .6) < .06) return mat(seed, .5, 30, 0);
          mat(mix3(flesh, core, .85 * smooth(.42, .3, q)), .28, 24, .45); } }; },
    banana: c => { const face = hex('#FFF4CC'), ring = hex('#F6DE95'), edge = hex('#EBC765'), dot = hex('#8C6530');
      return { r: 1.08, f: (x, y, z) => cyl(x, y, z, 1, .34, .1),
        m: (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x);
          if (q > .93 && abs(y) < .28) return mat(edge, .15, 14, .3);
          for (let k = 0; k < 3; k++){ const b = k * 2.094 + .5; if (len2((x - cos(b) * .26), (z - sin(b) * .26)) < .085) return mat(dot, 0, 8, 0); }
          mat(mix3(face, ring, clamp(.75 * smooth(.42, .3, q) + .6 * smooth(.74, .9, q) + .18 * (.5 + .5 * cos(a * 9)) * smooth(.3, .5, q), 0, 1)), .25, 22, .5); } }; },
    berry: c => { const seed = hex('#FFD773'), leaf = hex('#4FA845'), dark = tone(c, .5);
      const W = y => .66 + .3 * clamp(y, -1.1, .55);
      const leafD = (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x); return max(abs(y - .74 + q * q * .35) - .05, q - (.34 + .32 * abs(cos(a * 3)))) * .6; };
      return { r: 1.3, f: (x, y, z) => { const w = W(y); return min((len3(x / w, y / 1.06, z / w) - 1) * .52, leafD(x, y, z)); },
        m: (x, y, z) => { if (leafD(x, y, z) < .03) return mat(leaf, .2, 14, .2);
          const a = Math.atan2(z, x) / 6.283 * 11, row = y * 4.6, o = (Math.floor(row) & 1) * .5, u = a + o - Math.floor(a + o) - .5, v = row - Math.floor(row) - .5;
          if (len2(u * .7, v) < .17) return mat(seed, .3, 20, 0);
          mat(len2(u * .7, v) < .27 ? dark : c, .6, 34, .25); } }; },
    rasp: c => { const lite = mix3(c, WHITE, .2);
      return { r: 1.15, f: (x, y, z) => { let d = 9; for (let i = 0; i < FIB.length; i++){ const p = FIB[i]; const e = len3(x - p[0] * .7, y - p[1] * .78, z - p[2] * .7) - .31; if (e < d) d = e; }
          return y > .72 ? max(d, .22 - len2(x, z)) : d; }, m: (x, y, z) => mat(mix3(c, lite, noise(x * 4, y * 4, z * 4)), .7, 40, .4) }; },
    slice: (c, L) => { const skin = hex(L.skin || '#8A6A3A'), inner = hex(L.inner || '#F4F8D9'), sd = L.seeds ? hex(L.seeds) : null, pale = mix3(c, WHITE, .3);
      return { r: 1.08, f: (x, y, z) => cyl(x, y, z, 1, .24, .07),
        m: (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x); if (q > .92) return mat(skin, .1, 10, .1);
          if (sd){ const n = 14, t = a / 6.283 * n, u = (t - Math.floor(t) - .5) * q * 6.283 / n; if (len2(u, (q - .5 - .08 * (Math.floor(t) & 1)) * .7) < .055) return mat(sd, .4, 20, 0); }
          mat(q < .3 ? inner : mix3(c, pale, .5 + .5 * cos(a * 18)), .35, 26, .5); } }; },
    citrus: c => { const pith = hex('#FFF1D6'), juice = mix3(c, WHITE, .18);
      return { r: 1.08, f: (x, y, z) => cyl(x, y, z, 1, .24, .07),
        m: (x, y, z) => { const q = len2(x, z), a = Math.atan2(z, x); if (q > .92) return mat(c, .3, 20, .1);
          const t = a / 6.283 * 9, u = abs(t - Math.floor(t) - .5) * q; if (q > .82 || q < .12 || u > .5 * q - .045) return mat(pith, .1, 12, .3);
          mat(mix3(juice, c, noise(x * 9, 1, z * 9)), .6, 40, .6); } }; },
    cube: c => ({ r: 1.3, f: (x, y, z) => rbox(x, y, z, .78, .7, .78, .14), m: (x, y, z) => mat(mix3(c, WHITE, .16 * noise(x * 5, y * 2, z * 5)), .5, 30, .5) }),
    cherry: c => { const stem = hex('#6E9A3E');
      const st = (x, y, z) => min(capsule(x, y, z, -.5, .1, 0, .1, 1.1, -.1, .055), capsule(x, y, z, .55, .05, .1, .1, 1.1, -.1, .055));
      return { r: 1.3, f: (x, y, z) => min(len3(x + .52, y + .35, z) - .58, len3(x - .55, y + .4, z - .12) - .58, st(x, y, z)), m: (x, y, z) => st(x, y, z) < .02 ? mat(stem, .1, 10, 0) : mat(c, .95, 80, .2) }; },
    seeds: c => { const P = [[-.55, 0, .1, .4], [.05, .05, -.5, .4], [.6, 0, -.05, .4], [-.15, .1, .5, .42], [.4, .05, .62, .38], [.05, .5, .05, .4]];
      return { r: 1.25, f: (x, y, z) => { let d = 9; for (const p of P){ const e = len3(x - p[0], (y - p[1]) * .85, z - p[2]) - p[3]; if (e < d) d = e; } return d; }, m: () => mat(c, .95, 70, .7) }; },
    /* --- toppings of the shop --- */
    scoop: () => { const c = hex('#FFFDF8');
      return { r: 1.16, f: (x, y, z) => { const d = len3(x, y * 1.06, z) - 1, a = Math.atan2(z, x);
          return (d - .055 * sin(y * 9 + a * 2 + 2 * noise(x * 2, y * 2, z * 2)) - .07 * noise(x * 5, y * 5, z * 5) - .1 * smooth(-.25, -.62, y) * (.6 + .4 * sin(a * 7))) * .8; },
        m: () => mat(c, .16, 18, .55) }; },
    biscuit: () => { const c = hex('#D68E45'), hi = hex('#EDB06A'), lo = hex('#9A5A22');
      return { r: 1.75, f: (x, y, z) => { const e = .035 * cos(x * 16) * smooth(.55, .7, abs(z)) + .035 * cos(z * 16) * smooth(1.2, 1.35, abs(x));
          let d = rbox(x, y, z, 1.42 + e, .24, .78 + e, .1); if (y > .1) d += .05 * smooth(.05, .02, abs(rbox(x, 0, z, 1.12, 9, .5, .16))) + .045 * smooth(.09, .03, abs(abs(x) - .45)) * (abs(z) < .36 ? 1 : 0); return d * .9; },
        m: (x, y, z) => mat(mix3(mix3(c, hi, noise(x * 5, y * 5, z * 5)), lo, .75 * smooth(.62, .8, max(abs(x) / 1.5, abs(z) / .82)) * (y > .05 ? .5 : 1)), .18, 14, .05) }; },
    oreo: () => { const k = hex('#3B2C33'), hi = hex('#5B4750'), cream = hex('#FFFDF7');
      return { r: 1.12, f: (x, y, z) => { const q = len2(x, z), ay = abs(y); if (ay < .15) return cyl(x, y, z, .93, .2, .05);
          let e = 0; if (y > 0){ const a = Math.atan2(z, x); e = .045 * smooth(.8, .86, q) * (.5 + .5 * cos(a * 34)) + .05 * smooth(.05, .02, abs(q - .66)) + .05 * smooth(.05, .02, abs(q - .3)) + .045 * smooth(.3, .2, abs(q - .48) * 5) * (cos(a * 6) > .2 ? 1 : 0); }
          return (min(cyl(x, y - .29, z, 1, .15, .05), cyl(x, y + .29, z, 1, .15, .05)) - e * .6) * .85; },
        m: (x, y, z) => abs(y) < .15 ? mat(cream, .1, 14, .35) : mat(mix3(k, hi, .8 * noise(x * 7, y * 7, z * 7)), .3, 16, 0) }; },
    sandwich: () => { const c = hex('#D68E45'), hi = hex('#EDB06A'), lo = hex('#8E5220'), cream = hex('#FFFDF6');
      return { r: 1.85, f: (x, y, z) => { const e = .03 * cos(x * 15) * smooth(.58, .72, abs(z)) + .03 * cos(z * 15) * smooth(1.2, 1.35, abs(x));
          const top = rbox(x, y - .44, z, 1.44 + e, .19, .8 + e, .09), bot = rbox(x, y + .44, z, 1.44 + e, .19, .8 + e, .09), mid = rbox(x, y, z, 1.36 + .05 * sin(x * 5 + z * 3), .3, .74 + .05 * sin(x * 7), .12);
          const g = y > .5 ? .05 * smooth(.05, .02, abs(rbox(x, 0, z, 1.12, 9, .5, .16))) + .045 * smooth(.09, .03, abs(abs(x) - .45)) * (abs(z) < .36 ? 1 : 0) : 0; return (min(top, bot, mid) + g) * .88; },
        m: (x, y, z) => abs(y) < .265 ? mat(cream, .12, 16, .4) : mat(mix3(mix3(c, hi, noise(x * 5, y * 5, z * 5)), lo, .55 * smooth(.66, .84, max(abs(x) / 1.5, abs(z) / .84))), .18, 14, .05) }; },
    crumb: c => ({ r: 1.3, f: (x, y, z) => (len3(x, y * 1.2, z) - 1 - .25 * noise(x * 2 + 7, y * 2, z * 2)) * .8, m: () => mat(c, .12, 12, 0) }),
    /* --- things for the rest of the app --- */
    coin: c => { const deep = tone(c, .45), hi = mix3(c, WHITE, .35);
      const bowl = (x, y) => min(max(len2(x, y - .1) - .46, y - .1), max(abs(y - .14) - .055, abs(x) - .54));      // little bowl on the face
      return { r: 1.08, f: (x, y, z) => { const q = len2(x, y); let d = cyl(x, z, y, 1, .15, .05); if (abs(z) > .05){ d += .06 * smooth(.84, .8, q); d -= .05 * smooth(.02, -.03, bowl(x, y)); } return d * .9; },
        m: (x, y, z) => { const q = len2(x, y); mat(bowl(x, y) < 0 && abs(z) > .05 ? hi : q > .84 ? c : mix3(c, deep, .3), 1.1, 36, .15); } }; },
    bauble: c => { const cap = hex('#F2C14B'); const capD = (x, y, z) => min(cyl(x, y - 1.02, z, .24, .13, .03), abs(len2(len2(x, y - 1.26) - .11, z)) - .035);
      return { r: 1.5, f: (x, y, z) => min(len3(x, y, z) - .98, capD(x, y, z)), m: (x, y, z) => { if (capD(x, y, z) < .02) return mat(cap, 1, 40, 0);
          mat(abs(y - .05) < .13 ? mix3(c, WHITE, .75) : c, 1.2, 60, .1); } }; },
    box: (c, L) => { const [a, b, d, r] = L.dim; return { r: len3(a, b, d) + .05, f: (x, y, z) => rbox(x, y, z, a, b, d, r || .04), m: (x, y, z) => { if (L.mat) return L.mat(x, y, z, mat); mat(c, L.sp || .08, L.gl || 10, 0); } }; },
    dome: (c, L) => ({ r: 1.4, f: (x, y, z) => { const d = max(len3(x, y, z) - 1, -y); return L.cross ? min(d, capsule(x, y, z, 0, .95, 0, 0, 1.32, 0, .05), capsule(x, y, z, -.13, 1.2, 0, .13, 1.2, 0, .045)) : d; },
        m: (x, y, z) => len3(x, y, z) > 1.03 ? mat(hex('#FFFFFF'), .1, 10, 0) : mat(c, .5, 22, 0) }),
    tube: (c, L) => ({ r: len2(L.rad, L.h) + .05, f: (x, y, z) => cyl(x, y, z, L.rad, L.h, .04), m: (x, y, z) => { if (L.mat) return L.mat(x, y, z, mat); mat(c, .08, 10, 0); } })
  };
  const shapeCache = {};
  function shape(kind, color, L){ const k = kind + '|' + (color || '') + '|' + (L && L.key || (L && (L.skin || '') + (L.inner || '') + (L.seeds || '')) || '');
    return shapeCache[k] || (shapeCache[k] = Object.assign(SHAPES[kind](hex(color || '#FFFFFF'), L || {}), { kind })); }

  /* rotation matrix from yaw (around the bowl), pitch, roll — columns are the local axes in world space */
  function rot(yaw, pit, rol){ const cy = cos(yaw), sy = sin(yaw), cp = cos(pit), sp = sin(pit), cr = cos(rol), sr = sin(rol);
    return [cy * cr + sy * sp * sr, -cy * sr + sy * sp * cr, sy * cp,   cp * sr, cp * cr, -sp,   -sy * cr + cy * sp * sr, sy * sr + cy * sp * cr, cy * cp]; }

  /* ---------- the bowl: white porcelain with a blue Greek-key band ---------- */
  const RIM = 34.5, LEVEL = -2, DEEP = 23;                     // rim radius, yogurt level under the rim, bowl depth (world units)
  const bowlR = y => { const t = clamp(-y / DEEP, 0, 1); return 19 + (RIM - 19) * Math.pow(1 - t, .42); };
  // Greek key, 12 x 7 cells per repeat ('#' = blue)
  const KEY = ['############', '#..........#', '#.######...#', '#.#....#...#', '#.#.##.#...#', '#.#..#.#...#', '#.####.#...#'].map(r => [...r].map(c => c === '#'));
  const KEYROWS = ['#######.', '#.....#.', '#.###.#.', '#.#.#.#.', '#.#...#.', '#.#####.'].map(r => [...r].map(c => c === '#'));
  const PORC = hex('#F6F9FF'), BLUE = hex('#2F6FD0'), BLUE2 = hex('#1F4FA8');
  function bowlMat(a, y, sty){            // a = angle on the bowl, y = height under the rim
    const v = -y;
    if (v < 1.5) return mat(sty.rim, .6, 40, .1);
    if (v > DEEP - .4) return mat(sty.band, .4, 30, 0);
    if ((v > 3.4 && v < 4.3) || (v > 13.2 && v < 14.1)) return mat(sty.band2, .45, 40, 0);
    if (v >= 5.1 && v < 12.4){ const n = 18, u = ((a / 6.28318 * n) % 1 + 1) % 1 * 8, r = min(5, Math.floor((v - 5.1) / 7.3 * 6)); if (KEYROWS[r][Math.floor(u) & 7]) return mat(sty.band, .45, 40, 0); }
    mat(PORC, .5, 44, .12);
  }
  const STYLES = { base: { rim: hex('#5C93E6'), band: BLUE, band2: BLUE2 }, xmas: { rim: hex('#E8626B'), band: hex('#D3303F'), band2: hex('#2E8B57') } };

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
    const d = abs(z - tri * reach) / sqrt(1 + Math.pow(reach * 5.5 * 4 / 56, 2)); return smooth(1.5, 1, d + .5 * noise(x * .4, 3, z * .4)); }

  /* ---------- one picture ----------
     o = { w, h, k (pixels per unit), cx, cy (screen spot of the bowl centre), pitch, turn, bowl:'base'|'xmas'|null, dish:'dish'|'swirl'|null,
           items:[{s:shape, p:[x,y,z], r:rot(), z:scale, own:true=already in world space}], syrup:{t,c}, light, outline, ss:1|2 } */
  let B = null;                                        // reused buffers
  function buffers(n){ if (B && B.n >= n) return B; const f = () => new Float32Array(n);
    return B = { n, d: f(), nx: f(), ny: f(), nz: f(), r: f(), g: f(), b: f(), sp: f(), gl: f(), ss: f(), wx: f(), wy: f(), wz: f(), R: f(), G: f(), Bl: f(), A: new Uint8Array(n) }; }
  const shellCache = {};
  function render(o){
    const S = o.ss || 1, W = o.w * S, H = o.h * S, k = o.k * S, cx = (o.cx === undefined ? o.w / 2 : o.cx) * S, cy = (o.cy === undefined ? o.h / 2 : o.cy) * S;
    const P = (o.pitch === undefined ? 28 : o.pitch) * PI / 180, sP = sin(P), cP = cos(P), N = W * H, q = buffers(N), turn = o.turn || 0, ct = cos(turn), st = sin(turn);
    const D = q.d; D.fill(-1e9, 0, N); q.A.fill(0, 0, N);
    const put = (i, dep, x, y, z, nx, ny, nz) => { D[i] = dep; q.wx[i] = x; q.wy[i] = y; q.wz[i] = z; q.nx[i] = nx; q.ny[i] = ny; q.nz[i] = nz;
      q.r[i] = M.c[0]; q.g[i] = M.c[1]; q.b[i] = M.c[2]; q.sp[i] = M.sp; q.gl[i] = M.gl; q.ss[i] = M.ss; q.A[i] = 1; };
    // screen → world on the plane "depth = dep": x = sx, y = dep*sP - sy*cP, z = dep*cP + sy*sP   (sy down)
    if (o.bowl){                                        // porcelain shell: geometry never changes with the turn, only the pattern does
      const key = [W, H, k, cx, cy, P].join(); let sh = shellCache[key];
      if (!sh){ sh = [];
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++){
          const sx = (i + .5 - cx) / k, sy = (j + .5 - cy) / k; if (abs(sx) > RIM + 1.6) continue;
          let dep = 40, hit = 0, x, y, z;
          const f = (x, y, z) => { const q = len2(x, z), lip = len2(q - RIM + .3, y + .2) - 1.25;                                 // rolled lip
            const body = max(abs(q - bowlR(y) + .75) - .8, y, -y - DEEP) * .62, foot = max(abs(q - 17.4) - 1.6, -y - DEEP - 2.2, y + DEEP - .5) * .8, base = max(q - 19, abs(y + DEEP - .6) - .7) * .8;
            return min(lip, body, foot, base); };
          for (let n = 0; n < 70; n++){ y = dep * sP - sy * cP; z = dep * cP + sy * sP; x = sx; const d = f(x, y, z); if (d < .06){ hit = 1; break; } dep -= max(d, .05); if (dep < -60) break; }
          if (!hit) continue;
          const e = .12, nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e), l = len3(nx, ny, nz) || 1;
          const inside = (x * nx + z * nz) < 0 && y < -.6; sh.push([j * W + i, dep, x, y, z, nx / l, ny / l, nz / l, Math.atan2(z, x), inside]); }
        shellCache[key] = sh; }
      const sty = STYLES[o.bowl] || STYLES.base;
      for (let n = 0; n < sh.length; n++){ const s = sh[n]; if (s[9]) mat(PORC, .3, 30, .1); else bowlMat(s[8] + turn, s[3], sty); put(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]); }
    }
    if (o.dish){                                        // yogurt
      const h = hm(o.dish), YC = hex('#FFFCF6'), top = o.dish === 'swirl' ? 26 : 8;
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
        mat(YC, .2, 22, .5); put(id, dep, sx, y, z, -wx / l, 1 / l, -wz / l); }
    }
    for (const it of (o.items || [])){
      const s = it.s, z0 = it.z || 1; if (z0 < .02) continue;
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
        s.m(x, y, z); if (it.hot) M.c = mix3(M.c, WHITE, it.hot);
        put(id, dep, px + ax, dep * sP - (cys + ay * k - cy) / k * cP, dep * cP + (cys + ay * k - cy) / k * sP, R[0] * nx + R[1] * ny + R[2] * nz, R[3] * nx + R[4] * ny + R[5] * nz, R[6] * nx + R[7] * ny + R[8] * nz); }
    }
    if (o.syrup && o.syrup.t > 0){ const c = hex(o.syrup.c || '#4A2413');
      for (let i = 0; i < N; i++) if (q.A[i] && q.ny[i] > .2 && q.wy[i] > LEVEL - 1.5){ const x = q.wx[i], z = q.wz[i], lx = x * ct - z * st, lz = x * st + z * ct, m = drizzle(lx, lz, o.syrup.t);
        if (m > .3){ q.r[i] = c[0]; q.g[i] = c[1]; q.b[i] = c[2]; q.sp[i] = 1.1; q.gl[i] = 34; q.ss[i] = .12; const e = drizzle(lx + .5, lz, o.syrup.t) - drizzle(lx - .5, lz, o.syrup.t), g = drizzle(lx, lz + .5, o.syrup.t) - drizzle(lx, lz - .5, o.syrup.t);
          q.nx[i] -= (e * ct + g * st) * .5; q.nz[i] -= (-e * st + g * ct) * .5; } } }
    return shadeAll(o, W, H, S, k, sP, cP, q); }

  /* ---------- light ---------- */
  const LIGHTS = {
    day:    { L: [-.52, .86, .42], key: [1.06, .98, .82], sky: [.36, .43, .56], bounce: [.54, .50, .52] },
    sunset: { L: [-.7, .6, .45],   key: [1.22, .86, .56],  sky: [.40, .35, .55], bounce: [.50, .33, .36] },
    night:  { L: [-.5, .86, .4],   key: [.80, .80, .92],   sky: [.27, .32, .58], bounce: [.52, .36, .26] } };
  // PlayStation's own 4x4 dither pattern
  const DITH = [-4, 0, -3, 1, 2, -2, 3, -1, -3, 1, -4, 0, 3, -1, 2, -2];
  function shadeAll(o, W, H, S, k, sP, cP, q){
    const li = typeof o.light === 'object' ? o.light : LIGHTS[o.light || 'day'], ll = len3(...li.L), Lx = li.L[0] / ll, Ly = li.L[1] / ll, Lz = li.L[2] / ll, D = q.d, N = W * H;
    const vy = Lz * sP - Ly * cP, vd = Ly * sP + Lz * cP, vh = sqrt(Lx * Lx + vy * vy) || 1;                       // light direction on screen
    let hx = Lx, hy = Ly + sP, hz = Lz + cP; const hl = len3(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;               // half vector (view = 0,sP,cP)
    const AO = []; for (let r = 0; r < 2; r++) for (let a = 0; a < 6; a++){ const g = a * PI / 3 + r * .5, d = (r ? 3.6 : 1.5) * k * (o.aoR || 1); AO.push([Math.round(cos(g) * d), Math.round(sin(g) * d), d / k]); }
    const fast = o.fast ? 1 : 0, stepU = (o.far || .85) * (fast ? 1.5 : 1), steps = fast ? 8 : (o.shadowSteps || 12), bias = .5;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++){
      const id = j * W + i; if (!q.A[id]) continue; const d0 = D[id];
      let nx = q.nx[id], ny = q.ny[id], nz = q.nz[id]; const nl = len3(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      let ao = 0; for (let n = fast; n < 12; n += 1 + fast){ const s = AO[n], x = i + s[0], y = j + s[1]; if (x < 0 || y < 0 || x >= W || y >= H) continue; const e = D[y * W + x] - d0; if (e > .25 && e < (o.thick || 14)) ao += min(1, e / (s[2] * 1.3)); }
      ao = 1 - min(.78, ao / (fast ? 6 : 12) * 1.35);
      const ndl = nx * Lx + ny * Ly + nz * Lz; let sh = 1;
      if (ndl > 0) for (let n = 1; n <= steps; n++){ const t = n * stepU * (1 + n * .06), x = (i + Lx * t * k) | 0, y = (j + vy * t * k) | 0; if (x < 0 || y < 0 || x >= W || y >= H) break;
        const e = D[y * W + x] - (d0 + vd * t); if (e > bias && e < (o.thick || 16)){ sh = min(sh, .12 + .5 * n / steps); break; } }
      const ss = q.ss[id], wrap = ss * .45, dif = max(0, (ndl + wrap) / (1 + wrap)) * (sh + (1 - sh) * ss * .35), up = ny * .5 + .5;
      const ndv = max(0, ny * sP + nz * cP), rim = Math.pow(1 - ndv, 3) * (.12 + .3 * ss) * ao;
      const nh = max(0, nx * hx + ny * hy + nz * hz), spec = q.sp[id] * Math.pow(nh, q.gl[id]) * sh;
      const f = (c, n) => c * (li.key[n] * dif + (li.sky[n] * up + li.bounce[n] * (1 - up)) * ao + rim * li.sky[n] * 1.6) + spec * li.key[n] * .8;
      const rr = f(q.r[id], 0), gg = f(q.g[id], 1), bb = f(q.b[id], 2);
      const lum = rr * .3 + gg * .59 + bb * .11, V = 1.16, tm = v => { v = max(0, lum + (v - lum) * V) * 1.02; return v < .75 ? v : .75 + .27 * (1 - Math.exp(-(v - .75) / .27)); };   // a touch more colour, soft shoulder
      q.R[id] = tm(rr); q.G[id] = tm(gg); q.Bl[id] = tm(bb);
    }
    // down-sample (clean insides, hard edge), crease lines, outline, then 15-bit colour + dither
    const w = o.w, h = o.h, out = new Uint8ClampedArray(w * h * 4), dd = new Float32Array(w * h).fill(-1e9), tmp = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ let r = 0, g = 0, b = 0, n = 0, de = -1e9;
      for (let v = 0; v < S; v++) for (let u = 0; u < S; u++){ const id = (y * S + v) * W + x * S + u; if (q.A[id]){ r += q.R[id]; g += q.G[id]; b += q.Bl[id]; n++; if (D[id] > de) de = D[id]; } }
      if (n * 2 >= S * S){ const id = y * w + x; tmp[id * 3] = r / n; tmp[id * 3 + 1] = g / n; tmp[id * 3 + 2] = b / n; dd[id] = de; } }
    const ink = o.ink || [.028, .02, .075], crease = o.crease === undefined ? 2.2 : o.crease, line = o.outline !== false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const id = y * w + x, a = id * 4; let r, g, b;
      if (dd[id] > -1e8){ r = tmp[id * 3]; g = tmp[id * 3 + 1]; b = tmp[id * 3 + 2];
        if (crease){ let c = 0; if (x > 0) c = max(c, dd[id - 1] - dd[id]); if (x < w - 1) c = max(c, dd[id + 1] - dd[id]); if (y > 0) c = max(c, dd[id - w] - dd[id]); if (y < h - 1) c = max(c, dd[id + w] - dd[id]);
          if (c > crease && c < 1e6){ const m = .42 * smooth(crease, crease * 2.2, c); r *= 1 - m; g *= 1 - m; b *= 1 - m * .8; } }
      } else if (line){ let n = -1; if (y < h - 1 && dd[id + w] > -1e8) n = id + w; else if (x < w - 1 && dd[id + 1] > -1e8) n = id + 1; else if (x > 0 && dd[id - 1] > -1e8) n = id - 1; else if (y > 0 && dd[id - w] > -1e8) n = id - w;
        if (n < 0) continue; r = tmp[n * 3] * .10 + ink[0]; g = tmp[n * 3 + 1] * .09 + ink[1]; b = tmp[n * 3 + 2] * .12 + ink[2];
      } else continue;
      const dz = DITH[(y & 3) * 4 + (x & 3)], c5 = v => (clamp(Math.round(sqrt(v) * 255) + dz, 0, 255) >> 3) * 255 / 31;
      out[a] = c5(r); out[a + 1] = c5(g); out[a + 2] = c5(b); out[a + 3] = 255; }
    return { w, h, data: out, depth: dd };
  }
  return { render, shape, rot, surfaceY, hex, noise, LEVEL, RIM, LIGHTS, SHAPES, mat, smooth, clamp };
};
const R32 = R32_SRC();
