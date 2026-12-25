// Convex lenses on the sphere. Every step is a monotone radial change of angular distance around a centre,
// so nothing folds; grid, land, city lines and dots all pass through the same warp(lon, lat) -> unit vector.
// Computed from whatever cities the data has: no per-city tuning.
const D2R = Math.PI / 180, KM = 6371;
const vec = (lo, la) => [Math.cos(la * D2R) * Math.sin(lo * D2R), Math.sin(la * D2R), Math.cos(la * D2R) * Math.cos(lo * D2R)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
const unit = a => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const basis = c => { const e = unit([c[2], 0, -c[0]]); return [e, [c[1] * e[2] - c[2] * e[1], c[2] * e[0] - c[0] * e[2], c[0] * e[1] - c[1] * e[0]]]; }; // east, north
// point at angle g from c, in the tangent direction (x east, y north)
const from = (c, [e, n], x, y, g) => { const s = Math.sin(g) / (Math.hypot(x, y) || 1), k = Math.cos(g); return [0, 1, 2].map(i => c[i] * k + (e[i] * x + n[i] * y) * s); };

// L.r0 set: flat core of radius r0 magnified to rho, then the ring rho..D squeezed back to identity (curve bends where).
// Without r0: a smooth bulge (for the spreading steps)
const ring = (s, a) => (1 - a) * s + a * s * s; // slope never below 1 - |a|
const bendOf = c => Math.sign(c) * (Math.abs(c) <= 1 ? .7 * Math.abs(c) : .7 + .27 * (Math.abs(c) - 1)); // stays below 1
function lens(p, L) {
  const t = angle(p, L.c);
  if (t >= L.D || t < 1e-9) return p;
  const g = !L.r0 ? t * (1 + (L.m - 1) * (1 - (t / L.D) ** 2) ** 2) : t <= L.r0 ? L.rho * t / L.r0 : L.rho + (L.D - L.rho) * ring(.7 * Math.log(t / L.r0) / Math.log(L.D / L.r0) + .3 * (t - L.r0) / (L.D - L.r0), bendOf(L.curve)); // mostly by scale, so near and far data both get room
  const k = Math.cos(t), s = Math.sin(g) / Math.sin(t), c = Math.cos(g);
  return [0, 1, 2].map(i => L.c[i] * c + (p[i] - L.c[i] * k) * s);
}

// Every number that shapes the distortion. These are the chosen values; ?tune (tune.js) only overrides them.
const PARAMS = {
  size: 13,      // bulge radius of the busiest city, degrees of arc
  byCount: .5,   // size ~ (recordings / most) ^ byCount; 0 = all the same
  smallest: .5,  // smallest bulge, as a fraction of size
  area: 1,       // real range that gets magnified, in multiples of the collected range R
  width: 4,      // outer edge of the squeezed ring, in bulge radii
  curve: 0,      // where the ring squeezes: >0 near the city, <0 near the outer edge, 0 even (-2..2)
  gap: 1,        // room between cities
};

// cities: { name: { lo, la, R (km, collected range), n (recordings) } }
function makeWarp(cities, params = {}) {
  const P = { ...PARAMS, ...params };
  const names = Object.keys(cities), most = Math.max(...names.map(g => cities[g].n));
  // ponytail: with many cities the bulges simply shrink; a real packing pass is the upgrade if they ever crowd
  // total bulge area is bounded, so "all cities the same size" or a large smallest size cannot overfill the globe
  const rel = names.map(g => Math.max(P.smallest, (cities[g].n / most) ** P.byCount));
  const size = P.size * Math.min(1, Math.sqrt(2 / rel.reduce((s, r) => s + r * r, 0))) * D2R;
  const list = names.map((g, i) => ({ g, ...cities[g], c: vec(cities[g].lo, cities[g].la), rho: size * rel[i] }));
  // cities only move to make room for short rings; a longer ring grows into open space instead, so places stay put
  const short = Math.min(P.width, 1.6);
  const need = (a, b) => Math.min(2.6, Math.max(P.gap * (a.rho + b.rho), short * a.rho + b.rho, short * b.rho + a.rho));
  // step 1: small lenses between the most crowded pair until no two bulges overlap
  const steps = [];
  for (let it = 0; it < 900; it++) {
    let worst = null, over = 1.001;
    for (const a of list) for (const b of list) {
      const d = angle(a.c, b.c), r = need(a, b) / d;
      if (a !== b && d > 1e-6 && r > over) { over = r; worst = [a, b, d]; }
    }
    if (!worst) break;
    const [a, b, d] = worst, L = { c: unit([0, 1, 2].map(i => a.c[i] + b.c[i])), m: Math.min(1.3, over * 1.02), D: Math.min(2.6, Math.max(.3, short / 2) * d * 2.2, 1.6) * (.7 + .9 * (it * .618 % 1)) }; // varied reach, so the squeeze does not pile up on one circle
    steps.push(L);
    for (const t of list) t.c = lens(t.c, L);
  }
  const spread = (lo, la) => steps.reduce(lens, vec(lo, la));
  // step 2, per city: the collected range keeps real proportions inside radius rho (area ~ count); a ring joins it to the outside at D
  for (const t of list) {
    const km = 1 / (KM * D2R), kx = km / Math.cos(t.la * D2R);
    const e = spread(t.lo + kx, t.la), n = spread(t.lo, t.la + km), [E, N] = t.axes = basis(t.c);
    t.A = [dot(e, E), dot(n, E), dot(e, N), dot(n, N)]; // tangent radians per real km
    // polar form of M = (A^-1)/KM: rotation, then stretches l1, l2 along axis phi
    const [a, b, c, d] = t.A, det = a * d - b * c, m = [d, -b, -c, a].map(v => v / det / KM);
    const turn = Math.atan2(m[2] - m[1], m[0] + m[3]), C = Math.cos(turn), S = Math.sin(turn);
    const p = C * m[0] + S * m[2], q = C * m[1] + S * m[3], r = -S * m[1] + C * m[3], h = Math.hypot((p - r) / 2, q);
    t.polar = [turn, Math.atan2(2 * q, p - r) / 2, (p + r) / 2 + h, (p + r) / 2 - h];
    // the ring is as long as asked, but shorter in the directions where a neighbour's bulge stands
    t.D = Math.min(3, t.rho * P.width); // a ring cannot reach past the far side of the globe
    t.blocks = list.filter(o => o !== t).map(o => { const d = angle(t.c, o.c), v = [dot(o.c, t.axes[0]), dot(o.c, t.axes[1])], n = Math.hypot(...v) || 1; return { x: v[0] / n, y: v[1] / n, to: Math.max(t.rho * 1.15, d - o.rho), from: Math.asin(Math.min(1, o.rho / d)) }; }).filter(b => b.to < t.D);
    t.Re = t.R * P.area;
  }
  // outer edge of city t's ring along tangent direction (x, y): continuous in the bearing
  function reach(t, x, y) {
    const n = Math.hypot(x, y) || 1;
    let D = t.D;
    for (const b of t.blocks) {
      const off = Math.acos(Math.max(-1, Math.min(1, (x * b.x + y * b.y) / n))), k = Math.max(0, Math.min(1, (off - b.from) / 1.3));
      D = Math.min(D, b.to + (t.D - b.to) * k * k * (3 - 2 * k));
    }
    return D;
  }
  // two injective moves: (a) undo the lens shear at the city, fading out slowly in log distance; (b) one radial lens
  function bulge(q, t, lo, la) {
    let d = angle(q, t.c);
    if (d >= t.D) return q;
    const [E, N] = t.axes, sx = dot(q, E), sy = dot(q, N), sn = Math.hypot(sx, sy) || 1, x = sx / sn * d, y = sy / sn * d;
    const D = reach(t, x, y);
    if (d >= D) return q;
    const [a, b, c, e] = t.A, det = a * e - b * c;
    let ux = (e * x - b * y) / det, uy = (a * y - c * x) / det; // km
    // near the city use real km offsets, so the shape is exactly the map's
    const rx = ((lo - t.lo + 540) % 360 - 180) * KM * D2R * Math.cos(t.la * D2R), ry = (la - t.la) * KM * D2R, mix = Math.log(Math.hypot(rx, ry) / t.Re) / Math.log(16); // eases in slowly, so it cannot fold
    if (mix < 1) { const m = Math.max(0, mix); ux = rx + (ux - rx) * m; uy = ry + (uy - ry) * m; }
    const v0 = Math.min(D * .9, d * t.Re / (Math.hypot(ux, uy) || 1e-9)), s = Math.min(1, Math.max(0, Math.log(d / v0) / Math.log(D / v0)));
    // M(s) goes from "tangent offset -> true offset" to the identity geometrically (rotation and stretches), which keeps it one-to-one
    const [turn, phi, l1, l2] = t.polar, k = 1 - s, cf = Math.cos(phi), sf = Math.sin(phi);
    const p1 = (cf * x + sf * y) * l1 ** k, p2 = (cf * y - sf * x) * l2 ** k, qx = cf * p1 - sf * p2, qy = sf * p1 + cf * p2;
    let wx = Math.cos(turn * k) * qx - Math.sin(turn * k) * qy, wy = Math.sin(turn * k) * qx + Math.cos(turn * k) * qy;
    // lens-based offsets are linear; add the small difference to the real ones near the city
    wx += (ux / KM - (e * x - b * y) / det / KM) * k; wy += (uy / KM - (a * y - c * x) / det / KM) * k;
    const r0 = t.Re / KM;
    return lens(from(t.c, t.axes, wx, wy, Math.hypot(wx, wy)), { c: t.c, r0, D: reach(t, wx, wy), rho: t.rho, curve: P.curve });
  }
  const warp = (lo, la) => [...list].reverse().reduce((q, t) => bulge(q, t, lo, la), spread(lo, la));
  warp.cities = Object.fromEntries(list.map(t => [t.g, t]));
  warp.steps = steps.length;
  return warp;
}
// How many samples of the warped surface are turned inside out (0 = no lines cross). Used by ?tune and test.html.
function folds(W, cities, area = 1, step = 6) {
  const J = (lo, la, h) => { const p = W(lo, la), e = W(lo + h / Math.cos(la * D2R), la), n = W(lo, la + h), [E, N] = basis(p); const u = [0, 1, 2].map(i => e[i] - p[i]), v = [0, 1, 2].map(i => n[i] - p[i]); return dot(u, E) * dot(v, N) - dot(u, N) * dot(v, E); };
  let bad = 0;
  // a kink can fool one step size, so a failure is retried finer
  const test = (lo, la) => { if (!(J(lo, la, 1e-6) > 0) && !(J(lo, la, 1e-7) > 0) && !(J(lo, la, -1e-7) > 0)) bad++; };
  for (let la = -84; la <= 84; la += step) for (let lo = -180; lo < 180; lo += step) test(lo + .137, la + .071);
  const n = step > 3 ? 7 : 12;
  for (const g in cities) { const c = cities[g], r = c.R / 111 * area * 4.2 / n; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) test(c.lo + i * r / Math.cos(c.la * D2R) + 1.7e-5, c.la + j * r + 1.3e-5); }
  return bad;
}
if (typeof module !== 'undefined') module.exports = { folds, makeWarp, PARAMS, vec, angle, basis, dot, KM };
