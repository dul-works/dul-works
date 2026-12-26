'use strict';
const $ = s => document.querySelector(s);
// Everything on screen is computed from this one file (swap it for a Notion export later).
const DATA_URL = 'data/archive.json';
// Video/audio addresses in the data. A name with '?v=' is a real file (scripts/import-newborn-space-archive.mjs --real-media) and comes from
// external storage (needs CORS); any other name is the synthetic test material in test/. So archive.json alone decides, per file.
const MEDIA_BASE = 'test/', REAL_MEDIA_BASE = 'https://media.dul-works.com/newborn-space-archive/media/';
const D = Math.PI / 180;
const media = p => new URL(p, p.includes('?v=') ? REAL_MEDIA_BASE : new URL(MEDIA_BASE, document.baseURI)).href;
const TURN = 0.003; // idle turn, degrees per ms (one full turn in 2 minutes)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, attrs = {}, ...kids) => { const e = Object.assign(document.createElement(tag), attrs); e.append(...kids); return e; };
const svg = (tag, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const dist = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * D));
const NAME = { 'Toulon': 'Toulon · Hyères' }; // display names only
const label = g => NAME[g] || g;
const plural = n => `${n} recording${n === 1 ? '' : 's'}`;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// recorded_at carries the local offset, so its own digits are the local date and time
const day = x => x.recorded_at ? `${+x.recorded_at.slice(8, 10)} ${MONTH[x.recorded_at.slice(5, 7) - 1]} ${x.recorded_at.slice(0, 4)}` : '';
const clock = x => x.recorded_at ? x.recorded_at.slice(11, 16) : '';
// name of the local time; a place not listed here falls back to its offset, e.g. UTC+08:00
const zone = x => { const o = x.recorded_at.slice(19); return { '+01:00': 'CET', '+02:00': 'CEST', '+09:00': x.city === 'Tokyo' ? 'JST' : 'KST' }[o] || (o ? 'UTC' + o : ''); };

let byTake = {}, groups = {}, CITY = {}, ORDER = [];

// the three lines above the city list: recordings, cities, first month – last month (the local digits of recorded_at)
function facts(items) {
  const days = items.map(x => x.recorded_at?.slice(0, 10)).filter(Boolean).sort();
  const month = d => `${MONTH[d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const period = days.length ? `${month(days[0])} – present` : ''; // still in progress, so no end month
  const rows = [['recordings', items.length], ['cities', new Set(items.map(x => x.city)).size], ['period', period]];
  $('#facts').replaceChildren(...rows.filter(r => r[1]).map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, String(v)))));
}

// cities, their centres, ranges and the previous/next chain all come from the items
function digest(items) {
  byTake = Object.fromEntries(items.map(x => [x.take, x]));
  const by = {};
  for (const x of items) (by[x.city] ||= []).push(x);
  for (const [g, list] of Object.entries(by)) {
    const lons = list.map(x => x.lon), lats = list.map(x => x.lat);
    const lo = (Math.min(...lons) + Math.max(...lons)) / 2, la = (Math.min(...lats) + Math.max(...lats)) / 2;
    const far = Math.max(...list.map(x => Math.hypot((x.lon - lo) * 111.32 * Math.cos(la * D), (x.lat - la) * 110.57)));
    CITY[g] = { lo, la, R: Math.max(.7, far * 1.12), n: list.length };
    const rest = [...list], chain = [rest.shift()];
    while (rest.length) {
      const last = chain[chain.length - 1];
      let k = 0; rest.forEach((x, i) => { if (dist(last, x) < dist(last, rest[k])) k = i; });
      chain.push(...rest.splice(k, 1));
    }
    groups[g] = chain;
  }
  ORDER = Object.keys(groups).sort((a, b) => CITY[a].lo - CITY[b].lo);
}

/* ---- city line data. Missing city: land outline only ---- */
const GEO = {};
const loadGeo = () => fetch('geo/index.json').then(r => r.json()).catch(() => []).then(have => Promise.all(ORDER.filter(g => have.includes(g)).map(async g => {
  try { GEO[g] = await (await fetch('geo/' + encodeURIComponent(g) + '.json')).json(); } catch {}
})));

/* ---- front page: convex lenses on a globe (warp.js). Another entrance only needs its own home() ---- */
let tuned = {}, WARP, BOX, DOTS, RING, LAYERS = [], HOME = [70, 25];
const wrap = d => ((d % 360) + 540) % 360 - 180;
const ll = v => [Math.atan2(v[0], v[2]) / D, Math.asin(clamp(v[1], -1, 1)) / D];
// bend one [lon, lat] line, adding points where it curves
function bend(line, depth = 12) {
  const out = [];
  const add = (a, A, b, B, n) => {
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], M = WARP(...m);
    const mid = [0, 1, 2].map(i => (A[i] + B[i]) / 2), len = Math.hypot(...mid) || 1;
    if (n && (Math.hypot(...mid.map((c, i) => c / len - M[i])) > .003 || Math.hypot(...A.map((c, i) => c - B[i])) > .06)) { add(a, A, m, M, n - 1); add(m, M, b, B, n - 1); }
    else out.push(B);
  };
  let A = WARP(...line[0]); out.push(A);
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = [a[0] + wrap(line[i][0] - a[0]), line[i][1]], B = WARP(...b); // take the short way across ±180
    add(a, A, b, B, depth); A = B;
  }
  return out;
}
// each line remembers where it is, so a zoomed-in paint can skip everything off screen
const boxed = v => {
  const mid = v[v.length >> 1];
  return { v, mid, r: Math.max(...v.map(q => Math.hypot(q[0] - mid[0], q[1] - mid[1], q[2] - mid[2]))) };
};
// min / max: the zoom range in which a layer is drawn
const layer = (color, width, lines, min = 0, max = Infinity) => ({ color, width, lines: lines.map(boxed), min, max });
const FINE = 3; // zoom from which the unthinned city lines take over
const circleOf = b => Array.from({ length: 48 }, (_, i) => { const t = i / 24 * Math.PI, [e, n] = basis(b.c); return [0, 1, 2].map(k => b.c[k] * Math.cos(b.rho) + (e[k] * Math.cos(t) + n[k] * Math.sin(t)) * Math.sin(b.rho)); });

/* ---- the drawing by scale: OSM inside the collected range R, map tiles to 3R, 10R, 40R (scripts/make_rings.py), Natural Earth beyond ---- */
const DATA = { land: [], rings: {} };
const BANDS = [1, 3, 10, 40];
// nearest city in units of its R, and the distance in km. Same rule as make_rings.py, so no line is drawn twice
function near(p) {
  let q = 1e9, who = null, km = 0;
  for (const g in CITY) {
    const c = CITY[g], d = Math.hypot(wrap(p[0] - c.lo) * 111.32 * Math.cos(c.la * D), (p[1] - c.la) * 110.57);
    if (d / c.R < q) { q = d / c.R; who = g; km = d; }
  }
  return { q, who, km };
}
// water and coast fade from a dark grey deep inside a city to the pale coast grey far away. All the numbers to tune are here.
const FADE = {
  from: .3, to: 1.3,            // screen distance (angle from the city centre after the warp, in units of its rho): darkest up to `from`, palest from `to`, smooth between
  ink: [58, 63, 62],            // darkest line colour (#3A3F3E)
  far: [196, 200, 199],         // pale colour of far coast and rings
  width: [.55, .45],            // line width: darkest -> palest
  road: [.5, 2.2],              // roads start to fade at the first number and are gone (white) at the second
  roadInk: [201, 205, 204],     // road colour inside a city (#C9CDCC)
};
const STEPS = 14;
const INK = Array.from({ length: STEPS }, (_, i) => `rgb(${[0, 1, 2].map(k => Math.round(FADE.ink[k] + (FADE.far[k] - FADE.ink[k]) * i / (STEPS - 1))).join()})`);
// shade by how far the point is from a city ON SCREEN, not by real distance: the squeezed ring holds a wide real distance, so real distance would pile dark lines into it
const seen = v => { let s = 1e9; for (const g of ORDER) { const b = BOX[g]; s = Math.min(s, Math.acos(clamp(v[0] * b.c[0] + v[1] * b.c[1] + v[2] * b.c[2], -1, 1)) / b.rho); } return s; };
const smooth = t => t * t * (3 - 2 * t);
const shade = v => Math.round(smooth(clamp((seen(v) - FADE.from) / (FADE.to - FADE.from), 0, 1)) * (STEPS - 1));
const ROADS = 10, roadShade = v => Math.round(smooth(clamp((seen(v) - FADE.road[0]) / (FADE.road[1] - FADE.road[0]), 0, 1)) * ROADS);
const mixWhite = k => `rgb(${FADE.roadInk.map(v => Math.round(v + (255 - v) * k / ROADS)).join()})`;
// cut each line where its shade changes
function byBucket(lines, n, fn) {
  const out = Array.from({ length: n }, () => []);
  for (const line of lines) {
    let from = 0, at = fn(line[0]);
    for (let i = 1; i < line.length; i++) {
      const next = fn(line[i]);
      if (next !== at || i === line.length - 1) { out[at].push(line.slice(from, i + 1)); from = i; at = next; }
    }
  }
  return out;
}
function sources() {
  const water = [], road = [];
  for (const g of ORDER) {
    water.push(...GEO[g]?.water || []); road.push(...GEO[g]?.road || []);
    for (const band of Object.values(DATA.rings[g] || {})) { water.push(...band.water); road.push(...band.road); }
  }
  // Natural Earth only where no finer data exists (a new city without files keeps its coastline)
  const keep = p => { const n = near(p); return n.q > BANDS[3] || (!DATA.rings[n.who] && (n.q > 1 || !GEO[n.who]?.water.length)); };
  for (const line of DATA.land) {
    let part = [];
    const end = () => { if (part.length > 1) water.push(part); part = []; };
    for (let i = 0; i < line.length; i++) {
      const a = line[i - 1] || line[i], b = line[i], m = near(b), dx = wrap(b[0] - a[0]);
      const n = Math.ceil(Math.hypot(dx * 111 * Math.cos(b[1] * D), (b[1] - a[1]) * 111) / Math.max(CITY[m.who].R * .5, m.km * .15)) || 1;
      for (let j = 1; j <= n; j++) {
        const p = [a[0] + dx * j / n, a[1] + (b[1] - a[1]) * j / n];
        if (keep(p)) part.push(p); else end();
      }
    }
    end();
  }
  return { water, road };
}
// drop what would only pile up on screen: points closer than `gap` rad, specks, and lines running over an already drawn one
function thin(v, gap, taken, id, cell = .007, least = 2.5) {
  const out = [];
  let part = [v[0]];
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const end = () => { if (part.length > 1 && part.reduce((s, p, i) => s + (i ? far(p, part[i - 1]) : 0), 0) > gap * least) out.push(part); part = []; };
  for (let i = 1; i < v.length; i++) {
    const p = v[i];
    if (part.length && i < v.length - 1 && far(p, part[part.length - 1]) < gap) continue;
    if (taken) {
      const key = p.map(c => Math.round(c / cell)).join(), by = taken.get(key);
      if (by !== undefined && by !== id) { end(); continue; }
      taken.set(key, id);
    }
    part.push(p);
  }
  end();
  return out;
}
// zoomed out, many lines run over each other. Instead of cutting them into pieces, keep whole lines: longest first, and drop a line only when most of it lies on lines already kept
function pick(lines, gap, taken, cell, least, share = .6) {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const len = v => v.reduce((s, p, i) => s + (i ? far(p, v[i - 1]) : 0), 0);
  const parts = lines.flatMap(l => thin(l, gap, null, 0, cell, least)).map(v => [len(v), v]).sort((a, b) => b[0] - a[0]);
  const out = [];
  for (const [, v] of parts) {
    const keys = v.map(p => p.map(c => Math.round(c / cell)).join());
    if (keys.filter(k => taken.has(k)).length > keys.length * share) continue;
    keys.forEach(k => taken.set(k, 1));
    out.push(v);
  }
  return out;
}
let SRC = null;
function rebuild(params = {}, coarse = false) {
  WARP = makeWarp(CITY, params);
  BOX = WARP.cities;
  // one spot per coordinate: recordings made at the same point share it, in chain order
  SPOTS = ORDER.flatMap(g => {
    const at = new Map();
    for (const x of groups[g]) { const k = x.lat + ',' + x.lon; if (!at.has(k)) at.set(k, []); at.get(k).push(x); }
    return [...at.values()].map(items => ({ g, items, v: WARP(items[0].lon, items[0].lat) }));
  });
  RING = Object.fromEntries(ORDER.map(g => [g, circleOf(BOX[g])]));
  const grid = [];
  for (let lo = -180; lo < 180; lo += 10) grid.push(bend(Array.from({ length: 33 }, (_, i) => [lo, i * 5 - 80])));
  for (let la = -80; la <= 80; la += 10) grid.push(bend(Array.from({ length: 73 }, (_, i) => [i * 5 - 180, la])));
  frameViews();
  // deepest zoom: the two closest points end up 16 px apart
  let gap = Infinity;
  SPOTS.forEach((a, i) => { for (let j = i + 1; j < SPOTS.length; j++) { const b = SPOTS[j]; gap = Math.min(gap, Math.hypot(a.v[0] - b.v[0], a.v[1] - b.v[1], a.v[2] - b.v[2])); } });
  magMax = clamp(16 / (gap * 300), 8, 6000);
  LAYERS = [layer('#E6E8E7', .6, grid, 0, 20)];
  if (SRC) {
    let id = 0;
    const bent = lines => lines.map(l => {
      if (coarse && l.length > 4) l = l.filter((_, i) => i % 5 === 0 || i === l.length - 1);
      return bend(l, coarse ? 2 : 10);
    });
    const draw = (lines, ...how) => lines.flatMap(l => thin(l, how[0], how[1], id++, how[2], how[3]));
    const roads = new Map(), waters = new Map();
    const lines = byBucket(bent(SRC.water), STEPS, shade);
    // the thinning, minimum length and width change a little with each shade, so the edge of a city does not show as a seam
    const water = lines.flatMap((l, i) => {
      // zoomed out, lines running over each other are reduced to one whole line (pick), so a city reads as a clean network
      const f = i / (STEPS - 1), mix = (a, b) => a + (b - a) * f, w = mix(...FADE.width);
      const thin = layer(INK[i], w, pick(l, mix(.0012, .0045), waters, mix(.003, .03), mix(2, 10), mix(.6, .1)), 0, coarse || i > 4 ? Infinity : FINE);
      return coarse || i > 4 ? [thin] : [thin, layer(INK[i], w, draw(l, 2e-6, null), FINE)];
    });
    if (!coarse) {
      byBucket(bent(SRC.road), ROADS + 1, roadShade).forEach((road, k) => {
        if (k === ROADS) return;
        // the inner steps switch to every line when zoomed in (FINE); the fading steps keep the picked lines at any zoom, so the ring stays light instead of piling up
        const picked = pick(road, .0025 + .002 * k / ROADS, roads, .006 + .012 * k / ROADS, 2, .6 - .35 * k / ROADS);
        if (k > 3) LAYERS.push(layer(mixWhite(k), .6, picked));
        else LAYERS.push(layer(mixWhite(k), .6, picked, 0, FINE), layer(mixWhite(k), .7, draw(road, 2e-6, null), FINE));
      });
      
    }
    LAYERS.push(...water.reverse());
  }
  paint();
}
function frameViews() {
  // the globe faces the middle of the cities
  const sum = [0, 1, 2].map(i => ORDER.reduce((s, g) => s + BOX[g].c[i] * Math.sqrt(CITY[g].n), 0));
  const c = ll(sum.map(v => v / (Math.hypot(...sum) || 1)));
  HOME = [c[0], clamp(c[1], -35, 35) - 8];
}
function build() {
  rebuild();
  rot = [...HOME];
}

const cv0 = $('#globe'), ctx = cv0.getContext('2d');
let rot = [...HOME], spin = [0, 0], mag = 1, magMax = 8, fly = null, hover = null, screen = {}, shown = [], size = [0, 0, 0], labels = [];
let SPOTS = [], pinSize = 55, opened = null; // px; opened = the city whose recordings are listed
let turn = [1, 0, 1, 0]; // cos/sin of the globe rotation, set once per paint
const LAT = 85;
function scaleFor(m) { // px per radian
  const W = cv0.clientWidth, H = cv0.clientHeight;
  return (Math.min(W, H) / 2 - 4) * m;
}
function aim() { turn = [Math.cos(rot[0] * D), Math.sin(rot[0] * D), Math.cos(rot[1] * D), Math.sin(rot[1] * D)]; }
function project(v) {
  const X = v[0] * turn[0] - v[2] * turn[1], z = v[0] * turn[1] + v[2] * turn[0];
  return [size[0] / 2 + X * size[2], size[1] / 2 - (v[1] * turn[2] - z * turn[3]) * size[2], v[1] * turn[3] + z * turn[2]];
}
// is any part of this line on screen?
function near2(l) {
  const [W, H, k] = size;
  const q = project(l.mid), r = l.r * k;
  return q[2] > -l.r && q[0] > -r && q[0] < W + r && q[1] > -r && q[1] < H + r;
}
const PIN = new Path2D('M24 58C20 50 0 42 0 24a24 24 0 1 1 48 0C48 42 28 50 24 58Z'); // 48 x 58, tip at (24, 58)
// every orb comes from one small sheet (scripts/make_web.py); an item missing from it loads its own picture
const orbs = new Map();
let ATLAS = null, again = 0, hitOrder = [];
const repaint = () => { cancelAnimationFrame(again); again = requestAnimationFrame(paint); };
function atlas({ src, tile, cols, takes }) {
  const img = new Image();
  img.onload = () => {
    const c = el('canvas', { width: img.width, height: img.height }), g = c.getContext('2d');
    g.beginPath(); // cut the circles once, so drawing a pin needs no clipping
    takes.forEach((_, i) => { const x = (i % cols + .5) * tile, y = (Math.floor(i / cols) + .5) * tile; g.moveTo(x + tile / 2, y); g.arc(x, y, tile / 2, 0, 2 * Math.PI); });
    g.clip(); g.drawImage(img, 0, 0);
    ATLAS = { img: c, tile, at: new Map(takes.map((t, i) => [t, [i % cols * tile, Math.floor(i / cols) * tile]])) };
    paint();
  };
  img.src = src;
}
function drawPin(x, y, px, item) {
  const k = px / 48, at = ATLAS?.at.get(item.take);
  ctx.save(); ctx.translate(x - 24 * k, y - 58 * k); ctx.scale(k, k);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / k; ctx.stroke(PIN); ctx.fillStyle = '#000'; ctx.fill(PIN);
  ctx.beginPath(); ctx.arc(24, 24, 21, 0, 2 * Math.PI); ctx.fillStyle = '#F1F2F2'; ctx.fill();
  if (at) ctx.drawImage(ATLAS.img, ...at, ATLAS.tile, ATLAS.tile, 3, 3, 42, 42);
  else if (ATLAS) {
    let img = orbs.get(item.orb);
    if (!img) { orbs.set(item.orb, img = new Image()); img.onload = repaint; img.src = item.orb; }
    if (img.complete && img.naturalWidth) { ctx.clip(); ctx.drawImage(img, 3, 3, 42, 42); }
  }
  ctx.restore();
}
// small on the whole globe, growing with the zoom up to Pin size
const pinNow = () => Math.min(pinSize, 15 + Math.max(0, pinSize - 15) * Math.log(mag) / Math.log(8));
function paint() {
  const W = cv0.clientWidth, H = cv0.clientHeight, dpr = Math.min(devicePixelRatio, 2);
  if (!W || !H || !WARP) return;
  if (cv0.width !== Math.round(W * dpr) || cv0.height !== Math.round(H * dpr)) { cv0.width = Math.round(W * dpr); cv0.height = Math.round(H * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  size = [W, H, scaleFor(mag)]; aim();
  if (size[2] < 4 * Math.hypot(W, H)) { ctx.beginPath(); ctx.arc(W / 2, H / 2, size[2], 0, 2 * Math.PI); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke(); }
  for (const { color, width, lines, min, max } of LAYERS) {
    if (mag < min || mag >= max) continue;
    ctx.beginPath();
    for (const l of lines) {
      if (mag > 1.5 && !near2(l)) continue;
      const v = l.v;
      let on = false;
      for (let i = 0; i < v.length; i++) {
        const s = project(v[i]);
        if (s[2] <= 0) { on = false; continue; }
        on ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]); on = true;
      }
    }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }
  screen = {};
  for (const g of ORDER) {
    const c = project(BOX[g].c);
    if (c[2] <= .12) continue;
    const ring = RING[g].map(v => project(v)), xs = ring.map(q => q[0]), ys = ring.map(q => q[1]);
    screen[g] = { c, dots: [], ring, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  }
  // every spot on the facing side gets a pin; lower ones lie in front
  const px = pinNow();
  shown = [];
  for (const s of SPOTS) {
    const q = project(s.v);
    if (q[2] <= 0 || q[0] < -px || q[0] > W + px || q[1] < -px || q[1] > H + px * 2) continue;
    const spot = { s, q };
    shown.push(spot);
    screen[s.g]?.dots.push(spot);
  }
  hitOrder = shown.slice().sort((a, b) => a.q[1] - b.q[1]);
  for (const { s, q } of hitOrder) drawPin(q[0], q[1], px, s.items[0]);
  drawLabels(W, H);
  const h = hover?.spot && shown.find(p => p.s === hover.spot);
  if (h) drawPin(h.q[0], h.q[1], Math.max(34, px * 1.5), hover.item || h.s.items[0]);
  $('#whole').hidden = mag <= 1.01;
}
// name and count next to each bulge, without covering other text or points
function drawLabels(W, H) {
  labels = [];
  ctx.textBaseline = 'top';
  for (const g of [...ORDER].sort((a, b) => groups[b].length - groups[a].length)) {
    const s = screen[g];
    if (!s || s.c[0] < 0 || s.c[0] > W || s.c[1] < 0 || s.c[1] > H) continue;
    const name = label(g), num = String(groups[g].length);
    ctx.font = "500 13px Archivo,sans-serif"; const a = ctx.measureText(name).width;
    ctx.font = "12px Archivo,sans-serif"; const w = a + 6 + ctx.measureText(num).width + 6, h = 18, [x0, y0, x1, y1] = s.box, cx = s.c[0], cy = s.c[1];
    const spots = [0, 12, 26, 44, 70].flatMap(k => [[cx - w / 2, y1 + 4 + k], [cx - w / 2, y0 - h - 4 - k], [x1 + 4 + k, cy - h / 2], [x0 - w - 4 - k, cy - h / 2], [x1 + k, y1 + k], [x0 - w - k, y1 + k], [x1 + k, y0 - h - k], [x0 - w - k, y0 - h - k]])
      .map(([x, y]) => [clamp(x, 0, W - w), clamp(y, 0, H - h)]);
    const half = pinNow() / 2;
    const cost = ([x, y]) => labels.filter(l => x < l[0] + l[2] && l[0] < x + w && y < l[1] + l[3] && l[1] < y + h).length * 1000
      + shown.filter(d => d.q[0] + half > x && d.q[0] - half < x + w && d.q[1] > y && d.q[1] - half * 2.42 < y + h).length;
    let best = spots[0], low = cost(best);
    for (const p of spots) { if (!low) break; const c = cost(p); if (c < low) { best = p; low = c; } }
    labels.push([best[0], best[1], w, h, g]);
    const on = hover?.g === g;
    ctx.fillStyle = on ? '#000' : '#fff'; ctx.fillRect(best[0], best[1], w, h);
    ctx.font = "500 13px Archivo,sans-serif"; ctx.fillStyle = on ? '#fff' : '#000'; ctx.fillText(name, best[0] + 3, best[1] + 2);
    ctx.font = "12px Archivo,sans-serif"; ctx.fillStyle = on ? '#fff' : '#666B6A'; ctx.fillText(num, best[0] + a + 9, best[1] + 3);
  }
}

/* ---- moving: rotate, zoom towards the pointer, fly to a city ---- */
// turn the globe so that the thing under (x, y) stays there at the new zoom
function zoomAt(k, x = cv0.clientWidth / 2, y = cv0.clientHeight / 2) {
  const W = cv0.clientWidth, H = cv0.clientHeight, was = scaleFor(mag), next = clamp(mag * k, 1, magMax);
  if (next === mag) return;
  const now = scaleFor(next), dx = x - W / 2, dy = y - H / 2;
  if (next === 1) rot = [rot[0], clamp(rot[1], -70, 70)];
  else {
    const X = dx / was, Y = -dy / was, w2 = 1 - X * X - Y * Y;
    if (w2 > 0) { // closed-form: the sphere point under the pointer, then the rotation that puts it back there
      aim();
      const w = Math.sqrt(w2), z = w * turn[2] - Y * turn[3];
      const P = [X * turn[0] + z * turn[1], Y * turn[2] + w * turn[3], -X * turn[1] + z * turn[0]];
      const Xn = dx / now, Yn = -dy / now, A = Math.hypot(P[0], P[2]) || 1e-9, phi = Math.atan2(P[2], P[0]);
      const c = Math.acos(clamp(Xn / A, -1, 1));
      const lon = [c - phi, -c - phi].map(a => rot[0] + wrap(a / D - rot[0])).sort((a, b) => Math.abs(a - rot[0]) - Math.abs(b - rot[0]))[0];
      const zn = P[0] * Math.sin(lon * D) + P[2] * Math.cos(lon * D), wn = Math.sqrt(Math.max(0, P[1] * P[1] + zn * zn - Yn * Yn));
      rot = [lon, clamp((Math.atan2(P[1], zn) - Math.atan2(Yn, wn)) / D, -LAT, LAT)];
    }
  }
  mag = next; spin = [0, 0]; fly = null; paint();
}
// the view that has this point of the warped globe in the middle at zoom m
function viewOf(v, m) {
  const [lo, la] = ll(v);
  return { rot: [rot[0] + wrap(lo - rot[0]), clamp(la, -LAT, LAT)], mag: m };
}
function flyTo(to) {
  spin = [0, 0]; tip(); hover = null;
  fly = { from: { rot: [...rot], mag }, to, t0: performance.now(), ms: isStill() ? 0 : 600 };
}
function cityView(g) {
  const W = cv0.clientWidth, H = cv0.clientHeight, rho = BOX[g].rho, unit = scaleFor(1);
  const m = .4 * Math.min(W, H) / (Math.sin(Math.min(rho, 1.2)) * unit);
  return viewOf(BOX[g].c, clamp(m, 1, magMax));
}
const whole = () => flyTo({ rot: [rot[0] + wrap(HOME[0] - rot[0]), HOME[1]], mag: 1 });
// globe: inertia after dragging, a slow steady turn when left alone
let last = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(now - last, 50); last = now;
  if (cur || document.hidden) return;
  if (fly) {
    const t = fly.ms ? clamp((now - fly.t0) / fly.ms, 0, 1) : 1, k = t * t * (3 - 2 * t), { from, to } = fly;
    mag = from.mag * Math.pow(to.mag / from.mag, k);
    // the middle moves in step with the zoom, so the target does not swing off screen on the way in
    const m = from.mag === to.mag ? k : (1 - from.mag / mag) / (1 - from.mag / to.mag);
    rot = from.rot.map((a, i) => a + (to.rot[i] - a) * m);
    if (t === 1) fly = null;
    paint();
  } else if (!pointers.size && Math.hypot(...spin) > .002 / mag) {
    rot = [rot[0] + spin[0] * dt, clamp(rot[1] + spin[1] * dt, -LAT, LAT)];
    spin = spin.map(v => v * .95); paint();
  } else if (!pointers.size && !hover && !isStill() && mag === 1) {
    rot[0] -= TURN * dt; paint(); // always the same way, like the earth: the surface moves to the right
  }
}
const inPoly = (ring, x, y) => ring.reduce((inside, p, i) => { const q = ring[(i + 1) % ring.length]; return (p[1] > y) !== (q[1] > y) && x < p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0]) ? !inside : inside; }, false);
// what a click at (x, y) means: the nearest point, a city name, or a city not yet zoomed into
function hit(x, y, reach = 12) {
  const l = labels.find(l => x >= l[0] && x <= l[0] + l[2] && y >= l[1] && y <= l[1] + l[3]);
  if (l) return { g: l[4] };
  // judged on the drawn pin, not its tip: the frontmost picture under the pointer, else the nearest one
  const px = pinNow(), r = px / 2, hy = px * 34 / 48; // head radius, head centre above the tip
  let spot = null, best = reach;
  for (let i = hitOrder.length - 1; i >= 0; i--) {
    const p = hitOrder[i], dx = x - p.q[0], dy = p.q[1] - y, head = Math.hypot(dx, dy - hy) - r;
    if (head <= 0 || (dy >= 0 && dy < hy && Math.abs(dx) <= r * dy / hy)) return { g: p.s.g, spot: p.s };
    if (head <= best) { best = head; spot = p.s; }
  }
  if (spot) return { g: spot.g, spot };
  for (const g of ORDER) if (screen[g] && inPoly(screen[g].ring, x, y) && mag < cityView(g).mag * .7) return { g };
  return null;
}
const at = e => { const b = cv0.getBoundingClientRect(); return [e.clientX - b.x, e.clientY - b.y]; };
function tip(spot, cx, cy) {
  const t = $('#tip');
  if (!spot) { t.hidden = true; return; }
  const x = spot.items[0], n = spot.items.length;
  t.replaceChildren(el('div', {}, x.place), el('small', {}, day(x)), ...n > 1 ? [el('small', {}, `${n} recordings here`)] : []);
  t.hidden = false;
  t.style.left = clamp(cx + pinSize * .8, 4, innerWidth - 192) + 'px'; t.style.top = clamp(cy - 40, 4, innerHeight - t.offsetHeight - 4) + 'px';
}
const pointers = new Map();
let moved = 0;
// a finger that starts outside the globe's circle scrolls the page (the canvas has touch-action:none, so do it by hand)
let pageDrag = null;
const outside = e => { const r = cv0.getBoundingClientRect(); return mag <= 1.01 && Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) > size[2]; };
cv0.onpointerdown = e => { if (e.pointerType === 'touch' && !pointers.size && outside(e)) { pageDrag = e.clientY; cv0.setPointerCapture(e.pointerId); return; } cv0.setPointerCapture(e.pointerId); if (!pointers.size) moved = 0; pointers.set(e.pointerId, e); spin = [0, 0]; fly = null; };
cv0.onpointermove = e => {
  if (pageDrag !== null) { scrollBy(0, pageDrag - e.clientY); pageDrag = e.clientY; return; }
  const p = pointers.get(e.pointerId);
  if (!p) {
    hover = hit(...at(e)); cv0.style.cursor = hover ? 'pointer' : 'grab';
    tip(hover?.spot, e.clientX, e.clientY); paint(); return;
  }
  if (pointers.size === 2) {
    const two = () => [...pointers.values()], span = () => { const [a, b] = two(); return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); };
    const was = span(); pointers.set(e.pointerId, e); moved = 99;
    const [a, b] = two().map(at);
    zoomAt(span() / (was || 1), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return;
  }
  const dx = e.clientX - p.clientX, dy = e.clientY - p.clientY;
  moved += Math.abs(dx) + Math.abs(dy); pointers.set(e.pointerId, e);
  const k = 57.3 / (size[2] || 1), kx = k / Math.max(.2, turn[2]);
  rot = [rot[0] - dx * kx, clamp(rot[1] + dy * k, -LAT, LAT)]; spin = isStill() || mag > 1.5 ? [0, 0] : [-dx * kx / 16, dy * k / 16];
  paint();
};
cv0.onpointerup = e => {
  if (pageDrag !== null) { pageDrag = null; return; }
  pointers.delete(e.pointerId);
  if (moved >= 8 || pointers.size) return;
  const h = hit(...at(e), e.pointerType === 'mouse' ? 12 : 24);
  if (h?.spot) openViewer(h.spot.items[0].take, true);
  else if (h) go(h.g);
};
cv0.onpointercancel = e => { pageDrag = null; pointers.delete(e.pointerId); };
cv0.onpointerleave = () => { hover = null; tip(); paint(); };
cv0.ondblclick = e => { if (!hit(...at(e))) zoomAt(2.5, ...at(e)); };
cv0.addEventListener('wheel', e => {
  e.preventDefault(); tip(); zoomAt(Math.exp(-clamp(e.deltaY, -100, 100) * .003), ...at(e)); }, { passive: false });
$('#whole').onclick = whole;

/* ---- city names: turn and zoom to the city, and list its recordings in place ---- */
function go(g, toggle) {
  opened = toggle && opened === g ? null : g;
  home();
  if (opened) flyTo(cityView(g)); else whole();
  // beside the globe the list scrolls to the city; on a phone the page stays where it is
  if (opened && innerWidth > 900) $('#cities').scrollTop += $(`#cities [data-g="${g}"]`).getBoundingClientRect().top - $('#cities').getBoundingClientRect().top;
}
function rows(g) {
  const places = new Map();
  for (const x of groups[g]) { if (!places.has(x.place)) places.set(x.place, []); places.get(x.place).push(x); }
  return el('div', { className: 'rows' }, ...[...places].flatMap(([place, m]) => [el('h2', {}, place), ...m.map(x => {
    const b = el('button', { className: 'row' }, el('img', { src: x.orb, alt: '', loading: 'lazy' }), el('span', {}, x.place, el('small', {}, [day(x), clock(x) && `${clock(x)} ${zone(x)}`].filter(Boolean).join(' · '))));
    b.dataset.take = x.take;
    b.onclick = () => openViewer(x.take, true);
    // lighting the same pin as pointing at it on the map; touch taps leave nothing behind
    const on = e => { if (e.pointerType === 'touch' || (e.type === 'focus' && !b.matches(':focus-visible'))) return; hover = { g, spot: SPOTS.find(s => s.items.includes(x)), item: x }; paint(); };
    b.onpointerenter = b.onfocus = on;
    b.onpointerleave = b.onblur = () => { hover = null; paint(); };
    return b;
  })]));
}
function home() {
  const focused = document.activeElement?.dataset?.g;
  $('#cities').replaceChildren(...ORDER.flatMap((g, i) => {
    const b = el('button', { className: 'city' }, el('span', {}, el('kbd', {}, i < 9 ? i + 1 + '  ' : ''), label(g)), el('small', {}, String(groups[g].length)));
    b.dataset.g = g;
    b.setAttribute('aria-expanded', opened === g);
    b.onclick = () => go(g, true);
    b.onpointerenter = b.onfocus = () => { hover = { g }; paint(); };
    b.onpointerleave = b.onblur = () => { hover = null; paint(); };
    return opened === g ? [b, rows(g)] : [b];
  }));
  if (focused) $(`#cities [data-g="${focused}"]`)?.focus({ preventScroll: true });
  paint();
}

/* ---- 360 viewer ---- */
const cv = $('#gl'), gl = cv.getContext('webgl2');
let glLost = false, tex = null, texW = 0, texH = 0, texMips = false, uView, uYaw, uPitch, uShift;
let cur = null, yaw = 0, pitch = 0, fov = 75, soundOn = true, ac = null, opener = null, aniso = null;
const RAD = Math.PI / 180;
function initGL() {
  tex = null; texW = 0;
  const prog = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, `#version 300 es
    out vec2 q; void main(){ q = vec2(gl_VertexID==1 ? 3.0 : -1.0, gl_VertexID==2 ? 3.0 : -1.0); gl_Position = vec4(q,0,1); }`],
  [gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; in vec2 q; out vec4 o;
    uniform sampler2D tex; uniform vec2 view; uniform float yaw, pitch, shift;
    void main(){
      vec3 r = vec3(q * view, -1.0);
      r = vec3(r.x, r.y*cos(pitch) + sin(pitch), r.y*sin(pitch) - cos(pitch));
      r = normalize(vec3(r.x*cos(yaw) - r.z*sin(yaw), r.y, r.x*sin(yaw) + r.z*cos(yaw)));
      vec2 uv = vec2(atan(r.x, -r.z)/6.28318530718 + 0.5 + shift, 0.5 - asin(r.y)/3.14159265359);
      vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5); // no mip jump at the seam
      o = textureGrad(tex, uv, dx, dy);
    }`]]) {
    const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const U = n => gl.getUniformLocation(prog, n);
  uView = U('view'); uYaw = U('yaw'); uPitch = U('pitch'); uShift = U('shift');
}
if (gl) initGL();
// the GPU may take the context away (too many/big textures); put everything back when it returns
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); glLost = true; });
cv.addEventListener('webglcontextrestored', () => {
  glLost = false; initGL();
  const c = cur;
  if (!c) return;
  if (c.video?.readyState >= 2) upload(c.video, c.x.roll); else if (c.img) upload(c.img, c.x.roll, true);
  c.fresh = true; c.lastT = -1;
});
// roll: extra horizontal turn (deg) for media that was not rolled when it was made
// A fresh texture whenever size or kind (still with mipmaps / video without) changes, so a still's mip chain never lingers under video frames;
// otherwise the frame is copied into the existing texture (no re-allocation of a 4K texture 60+ times a second).
function upload(src, roll = 0, mips = false) {
  if (!gl || glLost) return;
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  let w = src.videoWidth || src.width, h = src.videoHeight || src.height;
  if (w > max) { const c = el('canvas', { width: max, height: max / 2 }); c.getContext('2d').drawImage(src, 0, 0, max, max / 2); src = c; w = max; h = max / 2; }
  gl.uniform1f(uShift, roll / 360);
  if (!tex || w !== texW || h !== texH || mips !== texMips) {
    freeTex();
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    // REPEAT across longitude; stills get mipmaps and anisotropy, video frames stay linear
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, mips ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    texW = w; texH = h; texMips = mips;
  } else {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGB, gl.UNSIGNED_BYTE, src);
  }
}
function freeTex() { if (gl && tex && !glLost) gl.deleteTexture(tex); tex = null; texW = 0; }

// the sound clock leads. Returns video - sound in seconds, loop-aware
function drift() {
  const c = cur, v = c?.video;
  if (!c?.audio || !v || !v.duration || ac?.state !== 'running') return null; // a suspended context has a frozen clock
  const len = c.buffer.duration;
  const t = (((ac.currentTime - c.t0 - (ac.outputLatency || 0)) % len) + len) % len;
  const d = v.duration, target = t % d;
  return { diff: ((v.currentTime - target + d * 1.5) % d) - d / 2, target };
}
window.__av = () => drift()?.diff ?? null;

function frame() {
  if (!cur) return;
  requestAnimationFrame(frame);
  const w = Math.round(cv.clientWidth * Math.min(devicePixelRatio, 2)), h = Math.round(cv.clientHeight * Math.min(devicePixelRatio, 2));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl?.viewport(0, 0, w, h); }
  const v = cur.video;
  if (v && v.readyState >= 2 && !v.seeking && !glLost && (cur.rvfc ? cur.fresh : v.currentTime !== cur.lastT)) { upload(v, cur.x.roll); cur.fresh = false; cur.lastT = v.currentTime; }
  const s = drift();
  if (s && !v.seeking && !v.paused && Math.abs(s.diff) > 0.08) v.currentTime = s.target;
  if (ac) setListener(ac, yaw * RAD, pitch * RAD);
  if (!gl || glLost || !cur.shown) return;
  const t = Math.tan(fov * RAD / 2);
  gl.uniform2f(uView, t * w / h, t); gl.uniform1f(uYaw, yaw * RAD); gl.uniform1f(uPitch, pitch * RAD);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function status(msg) {
  const x = cur.x, i = $('#info');
  if (!gl) msg = 'This browser cannot show 360° views'; // never covered by loading / failure messages
  const line = (...p) => el('div', {}, p.filter(Boolean).join(' · '));
  const here = groups[x.city].filter(o => o.lat === x.lat && o.lon === x.lon);
  i.replaceChildren(el('div', { className: 't' }, x.place), line(label(x.city)), line(`${x.lat.toFixed(5)}, ${x.lon.toFixed(5)}`),
    line(day(x), clock(x) && `${clock(x)} ${zone(x)}`));
  const all = groups[x.city];
  $('#count').textContent = here.length > 1 ? `${here.indexOf(x) + 1} of ${here.length} here` : `${all.indexOf(x) + 1} of ${all.length} in ${label(x.city)}`;
  if (msg) i.append(el('div', { className: 'st' }, msg));
}
function stopSound() { cur?.audio?.stop(); if (cur) cur.audio = null; }
function release() {
  if (!cur) return;
  stopSound();
  cur.abort.abort();
  if (cur.video) { cur.video.pause(); cur.video.removeAttribute('src'); cur.video.load(); cur.video.remove(); }
  if (cur.url) URL.revokeObjectURL(cur.url);
  freeTex();
  cur = null;
}
const get = async (url, c) => { const r = await fetch(url, { signal: c.abort.signal }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };

async function startSound() {
  const c = cur;
  if (!c?.x.audio || ac?.state !== 'running' || c.audio || c.loadingSound) return; // the sound never waits for the video (~76 MB): it starts at once and the video joins it later; a blocked (suspended) context waits for its first gesture
  c.loadingSound = true;
  try {
    c.buffer ||= await ac.decodeAudioData(await c.raw());
    if (c !== cur || !soundOn) return;
    const at = (c.video?.currentTime || 0) % c.buffer.duration;
    c.audio = binaural(ac, c.buffer, true, playbackGain(c.buffer), 0.5);
    window.__gain = 20 * Math.log10(playbackGain(c.buffer));
    c.t0 = ac.currentTime - at + (ac.outputLatency || 0);
    c.audio.src.start(0, at);
  } catch (e) {
    if (c === cur) { console.error(e); status('Sound could not be loaded'); }
  } finally { c.loadingSound = false; }
}
function soundButton() {
  const b = $('#snd'), on = soundOn && ac?.state === 'running'; // wanted AND really sounding; while the browser blocks audio the button shows off
  b.disabled = !cur.x.audio;
  b.title = b.disabled ? 'no sound yet' : on ? 'turn sound off' : 'turn sound on';
  b.setAttribute('aria-pressed', on);
}
// The AudioContext must be made/resumed inside a user gesture. Opening by click does it in openViewer; opening by address or reload has no gesture,
// so the first click/key anywhere unlocks it, and when it starts running the sound starts (synced to the video by startSound).
const GESTURES = ['pointerdown', 'pointerup', 'keydown'];
let pending = false, pendingTimer = 0; // the gesture that unlocks may itself be the click on the sound button: then it must switch on, not toggle
function audioUp() {
  if (!ac && navigator.userActivation?.hasBeenActive !== false) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} // iOS: sound even with the silent switch on
    ac = new AudioContext({ sampleRate: 48000 });
    ac.onstatechange = () => { if (cur) soundButton(); if (ac.state === 'running' && soundOn) startSound(); };
  }
  ac?.resume().catch(() => {});
}
function unlock() {
  if (!pending && !pendingTimer) { pending = soundOn && ac?.state !== 'running'; pendingTimer = setTimeout(() => { pending = false; pendingTimer = 0; }, 1500); }
  audioUp();
}
GESTURES.forEach(t => addEventListener(t, unlock, true)); // kept for good: the context can be suspended again later (interruption, tab switch)
addEventListener('pageshow', () => cur && soundOn && audioUp());
document.addEventListener('visibilitychange', () => { if (!document.hidden && cur && soundOn) audioUp(); });
addEventListener('click', () => { pending = false; clearTimeout(pendingTimer); pendingTimer = 0; });
$('#snd').onclick = () => {
  if (pending) pending = false; else soundOn = !soundOn;
  if (soundOn) { audioUp(); startSound(); }
  else stopSound();
  soundButton();
};

// reads the body so the percentage can be shown
async function progress(r, c) {
  const total = +r.headers.get('content-length'), reader = r.body.getReader(), parts = [];
  for (let got = 0, shown = -1;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts, { type: 'video/mp4' });
    parts.push(value); got += value.length;
    const p = total ? Math.floor(got / total * 100) : 0;
    if (c === cur && p !== shown) { shown = p; status(`Loading video ${p}%`); }
  }
}
// push: a new history entry, so the browser's back button closes the view
async function openViewer(take, push) {
  const x = byTake[take];
  if (!x) return;
  audioUp(); // inside the click, before any await (Safari)
  if (!cur) { opener = document.activeElement; tip(); hover = null; spin = [0, 0]; fly = null; }
  release();
  const c = cur = { take, x, abort: new AbortController() };
  yaw = 0; pitch = 0; fov = innerHeight > innerWidth ? 95 : 75;
  $('#viewer').hidden = false; $('#app').inert = true; document.documentElement.classList.add('lock');
  if (!$('#viewer').contains(document.activeElement)) cv.focus();
  if (push) history.pushState({ viewer: 1 }, '', address(take)); else history.replaceState(history.state, '', address(take));
  soundButton();
  const note = () => !gl ? 'This browser cannot show 360° views' : x.video ? 'Loading video' : '';
  status(note());
  gl?.clear(gl.COLOR_BUFFER_BIT);
  requestAnimationFrame(frame);
  const img = new Image();
  img.onload = () => { if (c === cur) { c.img = img; if (!(c.video?.readyState >= 2)) { upload(img, x.roll, true); c.shown = 'still'; } } };
  img.onerror = () => { if (c === cur) status('Image could not be loaded'); };
  img.src = x.still;
  // the sound is a few MB and the video ~76 MB: fetch the sound first so the video does not slow it down, and never wait for the video
  let raw; c.raw = () => raw ||= get(media(x.audio), c).then(r => r.arrayBuffer());
  if (x.audio) c.raw().catch(() => {}); // a failure shows up in startSound
  if (soundOn) startSound();
  if (!x.video || !gl) return; // no video (or nothing to show it with): the sound loop plays alone over the still
  try {
    if (x.audio) await c.raw().catch(() => {});
    if (c !== cur) return;
    const blob = await progress(await get(media(x.video), c), c);
    if (c !== cur) return;
    const vid = el('video', { muted: true, loop: true, playsInline: true, tabIndex: -1 });
    // Mac WebKit gives WebGL a blank (black) frame from a video that is not in the DOM: keep it in the page, practically invisible
    vid.setAttribute('aria-hidden', 'true');
    vid.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
    $('#viewer').append(vid);
    c.url = URL.createObjectURL(blob);
    const show = () => { if (c === cur && c.shown !== 'video') { c.shown = 'video'; status(''); if (soundOn) startSound(); } };
    vid.onloadeddata = () => { if (!vid.requestVideoFrameCallback) show(); }; // otherwise the first real frame decides (the still stays until then)
    vid.src = c.url; c.video = vid;
    if (vid.requestVideoFrameCallback) { c.rvfc = true; const f = () => { c.fresh = true; if (c.shown !== 'video') show(); vid.requestVideoFrameCallback(f); }; vid.requestVideoFrameCallback(f); } // when the sound is already playing, frame() pulls the video to the sound's position (drift)
    await vid.play();
  } catch (e) {
    if (c === cur) { console.error(e); status('Video could not be loaded'); }
  }
}
['keydown', 'blur'].forEach(t => cv0.addEventListener(t, () => cv0.classList.remove('quiet')));
function closeViewer() {
  if (!cur) return;
  release(); // stops the sound; soundOn (the user's choice) stays for the next recording
  $('#viewer').hidden = true; $('#app').inert = false; document.documentElement.classList.remove('lock');
  const back = opener?.isConnected && opener !== document.body ? opener : cv0;
  if (back === cv0) cv0.classList.add('quiet');
  back.focus({ preventScroll: true });
  paint();
}
// closing by button or Escape is the same as going back
function shut() {
  if (history.state?.viewer) history.back();
  else { history.replaceState(null, '', address()); closeViewer(); }
}
function step(n) {
  const list = groups[cur.x.city], i = list.indexOf(cur.x);
  openViewer(list[(i + n + list.length) % list.length].take);
}
$('#prev').onclick = () => step(-1);
$('#next').onclick = () => step(1);
$('#close').onclick = shut;

function look(dx, dy) { yaw = (yaw + dx) % 360; pitch = clamp(pitch + dy, -50, 85); }
const zoom = d => fov = clamp(fov + d, 40, 105);
const touches = new Map();
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); touches.set(e.pointerId, e); };
cv.onpointerup = cv.onpointercancel = e => touches.delete(e.pointerId);
cv.onpointermove = e => {
  const p = touches.get(e.pointerId);
  if (!p) return;
  const span = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); };
  if (touches.size === 2) { const before = span(); touches.set(e.pointerId, e); zoom((before - span()) * 0.15); return; }
  const k = fov / cv.clientHeight;
  look(-(e.clientX - p.clientX) * k, (e.clientY - p.clientY) * k);
  touches.set(e.pointerId, e);
};
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY * 0.05); }, { passive: false });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (cur) shut(); else if (opened || mag > 1) { opened = null; home(); whole(); } return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const move = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
  if (!cur) {
    // keys 1-9 go to a city; on the globe itself the arrows turn it and + - zoom
    const n = +e.key;
    if (n >= 1 && n <= Math.min(9, ORDER.length)) return go(ORDER[n - 1]);
    if (e.target !== cv0) return;
    if (e.key === '+' || e.key === '=') zoomAt(1.6);
    else if (e.key === '-') zoomAt(1 / 1.6);
    else if (move) {
      rot = [rot[0] + move[0] / mag, clamp(rot[1] + move[1] / mag, -LAT, LAT)];
      paint();
    } else return;
  } else if (move) look(...move);
  else if (e.key === '+' || e.key === '=') zoom(-5);
  else if (e.key === '-') zoom(5);
  else return;
  e.preventDefault();
});
// addresses: #<take> opens a recording, #<city> the globe zoomed to it (the older #r=city&t=take still works)
const address = take => location.pathname + location.search + (take ? '#' + take : '');
function fromHash() {
  let h = location.hash.slice(1);
  try { h = decodeURIComponent(h); } catch {}
  const q = new URLSearchParams(h), take = byTake[h] ? h : byTake[q.get('t')] ? q.get('t') : null;
  if (take) { if (cur?.take !== take) openViewer(take); return; }
  if (cur) closeViewer();
  const g = q.get('r') || h;
  if (groups[g] && opened !== g) go(g);
}
let resize;
// caption in the lower left corner of the globe area only while it stays 12px clear of the circle; else under the globe (desktop one-screen layout only)
function placeCaption() {
  const st = $('#stage'), fit = matchMedia('(min-width:901px) and (min-height:720px)').matches;
  st.classList.toggle('capside', fit);
  if (!fit) return;
  const w = $('#world').getBoundingClientRect(), c = $('#cap').getBoundingClientRect(), r = w.width / 2 - 4;
  const dx = w.left + w.width / 2 - Math.min(Math.max(w.left + w.width / 2, c.left), c.right), dy = w.top + w.height / 2 - Math.min(Math.max(w.top + w.height / 2, c.top), c.bottom);
  if (Math.hypot(dx, dy) < r + 12) st.classList.remove('capside');
}
addEventListener('resize', () => { placeCaption(); clearTimeout(resize); resize = setTimeout(paint, 50); });
async function start() {
  const { items, atlas: sheet } = await (await fetch(DATA_URL)).json();
  if (sheet) atlas(sheet);
  digest(items);
  facts(items);
  build();
  placeCaption();
  home();
  document.fonts?.ready.then(() => { placeCaption(); paint(); });
  requestAnimationFrame(tick);
  const get = (url, none) => fetch(url).then(r => r.ok ? r.json() : none).catch(() => none);
  const [, l, r] = await Promise.all([loadGeo(), get('geo/land.json', { land: [] }), get('geo/rings.json', { cities: {} })]);
  DATA.land = l.land; DATA.rings = r.cities;
  SRC = sources();
  rebuild(tuned);
  addEventListener('popstate', fromHash);
  addEventListener('hashchange', fromHash);
  fromHash();
}
start().catch(e => { console.error(e); $('#cities').textContent = 'The archive data could not be loaded.'; });
