/* ---------- the shop's bowls as 3-D scenes ----------
   Spots are polar: a = angle on the turntable (0 = right, PI/2 = front), r = distance from the middle, both in bowl units. */
const BOWLS_SRC = () => {
  const PI = Math.PI, TAU = PI * 2;
  // seeded "random", so a bowl looks the same every time
  const rnd = seed => { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };
  const SIZE = { blue: 6.7, grape: 6.7, apple: 9, banana: 7.4, berry: 7.4, rasp: 6.8, slice: 8.2, citrus: 8.4, cube: 6.2, cherry: 7.6, seeds: 7.4, ball: 6.9 };
  const kindOf = L => SIZE[L.shape] ? L.shape : 'ball';
  const LOOKS = { ORI: 1, BIS: 1, ORE: 1, BAN: 1, NOF: 1, SAN: 1 };
  // how each kind likes to lie: [pitch, roll] toward the outside, and how deep it sinks (share of its size)
  const LAY = { blue: [.55, 0, .55], grape: [1.15, .5, .6], apple: [-.62, .1, .5], banana: [.5, .1, .62], berry: [-.9, .4, .62], rasp: [.5, .1, .6], slice: [.62, .1, .62], citrus: [.62, .1, .62], cube: [.2, .2, .55], cherry: [.2, 0, .5], seeds: [.4, 0, .4], ball: [.3, 0, .6] };
  const facing = (a, pit, rol, spin) => R32.rot(PI / 2 - a + (spin || 0), pit, rol);           // local +z points outward
  // one topping lying on the yogurt
  function lie(L, a, r, o){ o = o || {}; const k = kindOf(L), z = (o.z || 1) * SIZE[k], lay = LAY[k], x = Math.cos(a) * r, zz = Math.sin(a) * r;
    return { s: R32.shape(k, L.color, L), z, r: facing(a, lay[0] + (o.tilt || 0), lay[1] * (o.side || 1), o.spin || 0), p: [x, R32.surfaceY(x, zz, o.dish) + z * lay[2] + (o.up || 0), zz] }; }
  const solid = (kind, z, p, r, c) => ({ s: R32.shape(kind, c), z, p, r });
  const scoop = (x, z, y, s, t) => solid('scoop', s || 9.6, [x, R32.surfaceY(x, z) + y, z], R32.rot(t || 0, .1, 0));
  function crumbs(n, cols, seed, r0, r1){ const R = rnd(seed), out = [];
    for (let k = 0; k < n; k++){ const a = R() * TAU, r = r0 + (r1 - r0) * Math.sqrt(R()), z = .75 + R() * .55, x = Math.cos(a) * r, zz = Math.sin(a) * r;
      out.push({ s: R32.shape('crumb', cols[k % cols.length]), z, r: R32.rot(R() * 6, R() * 3, 0), p: [x, R32.surfaceY(x, zz) + z * .5, zz] }); }
    return out; }
  const BISC = ['#E8943C', '#FFC36B', '#B9642A'], OREO = ['#4B3A66', '#7A68A0', '#34264C'];
  const biscuit = (x, y, z, yaw, pit, rol, s) => ({ s: R32.shape('biscuit'), z: s || 6.4, p: [x, y, z], r: R32.rot(yaw, pit, rol) });
  const SAND = [[-14, 13, .22], [14, 14, -.2], [-13.5, -8, .1], [13.5, -8, -.14]];       // front row 0,1 · back row 2,3
  const sandwich = k => { const s = SAND[k]; return { s: R32.shape('sandwich'), z: 8.4, p: [s[0], R32.surfaceY(s[0], s[1]) + 5.4 + (k > 1 ? 1.5 : 0), s[1]], r: R32.rot(s[2], .16, k & 1 ? -.05 : .05) }; };
  // what is always in the bowl (no fruit, no add-ons)
  function base(id, bare){ id = String(id).split('#')[0];
    if (id === 'NOF') return { dish: 'swirl', items: [] };
    if (id === 'SAN') return { dish: 'dish', items: bare ? [] : crumbs(70, BISC, 11, 4, 29) };
    if (id === 'BIS') return { dish: 'dish', items: [scoop(0, -2, 6)].concat([biscuit(14, 12, -13, -.5, -.9, .5), biscuit(4, 14, -18, .3, -1.05, .15)], crumbs(64, BISC, 7, 8, 30)) };
    if (id === 'ORE') return { dish: 'dish', items: [scoop(0, -2, 6)].concat([solid('oreo', 7.6, [15, 12, -13], R32.rot(-.5, .95, .3)), solid('oreo', 7.6, [2, 14.5, -19], R32.rot(.15, 1.1, -.1))], crumbs(74, OREO, 3, 8, 30)) };
    if (id === 'BAN'){ const b = { shape: 'banana', color: '#FFF0A8' }, out = [];
      for (let k = 0; k < 12; k++) out.push(lie(b, k / 12 * TAU + .2, 24.5, { tilt: .28 }));
      for (let k = 0; k < 7; k++) out.push(lie(b, k / 7 * TAU, 14.5, { tilt: .2, up: 2.6 }));
      out.push(scoop(0, 0, 9, 9));
      return { dish: 'dish', items: out, syrup: { t: 1, c: '#D9791E' } }; }
    return { dish: 'dish', items: [scoop(0, -2, 6)] }; }
  // the picture on the menu card: a full bowl with the fruit the shop has this round
  function full(id, looks){ const pcs = +(String(id).split('#')[1] || 4), key = String(id).split('#')[0], b = base(key);
    let items = b.items.slice();
    if (key === 'SAN') (pcs >= 4 ? [2, 3, 0, 1] : [0, 1]).forEach(k => items.push(sandwich(k)));
    const n = looks.length;
    if (n && key !== 'SAN' && key !== 'BAN' && key !== 'NOF'){
      // fruit in generous bunches round the front and sides; biscuits / Oreo keep the back
      const from = key === 'ORI' || !LOOKS[key] ? -.62 : .12, to = key === 'ORI' || !LOOKS[key] ? PI + .62 : PI + .5, step = (to - from) / n;
      looks.forEach((L, i) => { const c = from + step * (i + .5), w = step * .3;
        items.push(lie(L, c - w, 21.5), lie(L, c + w, 22.5, { side: -1, spin: .5 }), lie(L, c, 14.8, { up: 3, tilt: -.15, spin: 1 }));
        if (n <= 2) items.push(lie(L, c - w * 2.1, 22.5, { spin: .3 }), lie(L, c + w * 2.1, 21.5, { spin: .9 })); });
      if (key === 'ORI') looks.slice(0, 3).forEach((L, i) => items.push(lie(L, -PI / 2 + (i - 1) * .62, 20, { up: 3, tilt: -.1, spin: i })));
    }
    if (key === 'SAN') looks.slice(0, 2).forEach((L, i) => { items.push(lie(L, i ? .06 : PI - .06, 26)); if (pcs < 4) items.push(lie(L, i ? -.5 : PI + .5, 22), lie(L, i ? -1.1 : PI + 1.1, 19)); else items.push(lie(L, i ? 1.35 : 1.8, 28)); });
    return Object.assign({}, b, { items }); }
  return { base, full, lie, sandwich, scoop, kindOf, SIZE, crumbs, BISC, rnd };
};
const Bowls = BOWLS_SRC();
