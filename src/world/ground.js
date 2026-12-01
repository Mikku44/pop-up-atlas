// Pop-up Atlas — the PRINTED GROUND of one tile (owned by the `tiles` agent).
//
// The page is an atlas map. Everything that crosses a tile seam is a function of WORLD position only, so two
// neighbouring tiles print identical pixels along their shared edge and the seams vanish:
//   - washes: biome tints blended between tile centres through a world-space domain warp, plus world fbm mottle;
//   - the paper fibre pattern is multiplied in world-aligned (its repeat = 5 units, tile origins are multiples of 5);
//   - roads / rivers: torn-paper bands around layout.lines() centrelines whose edge jitter is world noise; the 3x3
//     neighbourhood's lines are all drawn (clipped by the canvas), so the fringe, grit and ripples match across seams;
//   - contour lines (hills) come from a world height field, graticule hairlines sit on world multiples of 20, the
//     book's gutter crease is a function of x (every 6 tiles).
// Biome decals (field patches, moss, tufts, cobbles, compass roses, trails) stay inside their own tile with a margin.
import { lines, distTo, ROAD_HALF, RIVER_HALF, BANK } from './layout.js';

export const GROUND_PPU = 32;
const G = 0.5;                          // wash grid spacing (world units): 21 x 21 nodes per tile, edges shared exactly
const GH = 0.25;                        // contour height grid (hills only)

// ---- world-space noise (deterministic, seedable) ----------------------------------------------------------------
function h2(x, z, s = 0) { let h = (x * 374761393 + z * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
export function vnoise(x, z, s = 0) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = h2(xi, zi, s), b = h2(xi + 1, zi, s), c = h2(xi, zi + 1, s), d = h2(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, s = 0, oct = 3) { let t = 0, a = 0.5, f = 1, n = 0; for (let k = 0; k < oct; k++) { t += a * vnoise(x * f + k * 17.3, z * f - k * 9.7, s + k); n += a; a *= 0.5; f *= 2.03; } return t / n; }
export const hashAt = (x, z, s = 0) => h2(Math.round(x * 97), Math.round(z * 97), s);

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };

// Washes per biome: pale and muted (the pieces carry the colour), a step bluer / greyer than wanted (the grade warms).
const WASH = {   // a light, neutral cream-sage page: the pieces carry the colour
  meadow: hex('#d8dbc0'), forest: hex('#cad3b8'), hills: hex('#dcd7bf'), village: hex('#e0dac4'), fields: hex('#dfd8bb'), orchard: hex('#d3d8bd'),
};
const WASH2 = hex('#e4e2cf'), MOTTLE = hex('#cfcfb8');
const C = {
  road: '#f7efdc', roadPale: '#faf1dc', roadDark: '#b9a47a', grit: '#9c8660',
  bank: '#ebdfbe', bankPale: '#f8efda', water: '#5f9a93', waterLip: '#2f5d59', channel: '#4a847e', deep: '#3d716d', foam: '#dcece2',
  ink: '#5b4630', moss: '#9fae84', mossD: '#7f9468', field: ['#e3ad5a', '#d69a48', '#dcb46a', '#b9b06a', '#a8ae70'],
};

/** Print a tile's ground. Returns { canvas, water(x, z), onRoad(x, z), roads, rivers, pond }. */
export function printGround(cell, ctx) {
  const { i, j, tile } = cell, S = ctx.S, seed = ctx.seed || 7, ppu = GROUND_PPU, W = S * ppu;
  const x0 = i * S, z0 = j * S;
  const nb = (di, dj) => (di || dj ? ctx.neighbour(i + di, j + dj) : cell);
  const biomeAt = (ti, tj) => (ctx.neighbour(ti, tj) || cell).tile.biome;
  const roads = lines(i, j, tile.edges, 'p'), rivers = lines(i, j, tile.edges, 'r');
  const nr = tile.edges.filter((e) => e === 'r').length;
  const pond = nr === 1 ? { x: x0 + S / 2, z: z0 + S / 2, r: 2.7 } : nr >= 3 ? { x: x0 + S / 2, z: z0 + S / 2, r: 3.7 } : null;

  const cv = makeCanvas(W, W), g = cv.getContext('2d');

  // ---- 1. washes: a 41 x 41 world grid, upscaled bilinearly (edge nodes are shared by both tiles) -------------------
  const N = Math.round(S / G) + 1, img = new ImageData(N, N), d = img.data;
  const bcache = new Map(), bw = (ti, tj) => { const k = ti + ',' + tj; let v = bcache.get(k); if (!v) { v = WASH[biomeAt(ti, tj)]; bcache.set(k, v); } return v; };
  const hillW = new Float32Array(N * N);
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
    const x = x0 + b * G, z = z0 + a * G;
    // domain warp: biome borders wander (torn, organic), never along the tile grid
    const wx = x + (fbm(x * 0.11, z * 0.11, seed + 11) - 0.5) * 7.5, wz = z + (fbm(x * 0.11 + 40, z * 0.11, seed + 12) - 0.5) * 7.5;
    const fx = wx / S - 0.5, fz = wz / S - 0.5, ti = Math.floor(fx), tj = Math.floor(fz);
    let u = fx - ti, v = fz - tj;
    u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
    const c00 = bw(ti, tj), c10 = bw(ti + 1, tj), c01 = bw(ti, tj + 1), c11 = bw(ti + 1, tj + 1);
    const w00 = (1 - u) * (1 - v), w10 = u * (1 - v), w01 = (1 - u) * v, w11 = u * v;
    let r = c00[0] * w00 + c10[0] * w10 + c01[0] * w01 + c11[0] * w11;
    let gg = c00[1] * w00 + c10[1] * w10 + c01[1] * w01 + c11[1] * w11;
    let bb = c00[2] * w00 + c10[2] * w10 + c01[2] * w01 + c11[2] * w11;
    hillW[a * N + b] = (biomeAt(ti, tj) === 'hills') * w00 + (biomeAt(ti + 1, tj) === 'hills') * w10 + (biomeAt(ti, tj + 1) === 'hills') * w01 + (biomeAt(ti + 1, tj + 1) === 'hills') * w11;
    // watercolour blooms: pale page showing through + darker pooled pigment, at two scales
    const m1 = fbm(x * 0.07, z * 0.07, seed + 3), m2 = fbm(x * 0.33, z * 0.33, seed + 5);
    const pale = Math.max(0, m1 - 0.5) * 0.6, pool = Math.max(0, 0.42 - m2) * 0.18;
    r += (WASH2[0] - r) * pale + (MOTTLE[0] - r) * pool; gg += (WASH2[1] - gg) * pale + (MOTTLE[1] - gg) * pool; bb += (WASH2[2] - bb) * pale + (MOTTLE[2] - bb) * pool;
    // the book's gutter: a soft fold valley every 6 tiles (x = 60 k); the slope facing the key (west) a touch lit
    const gd = x - 60 * Math.round(x / 60), k = 1 - 0.075 * Math.exp(-((gd / 1.6) ** 2)) - 0.03 * Math.exp(-(((gd + 2.2) / 2.0) ** 2)) + 0.025 * Math.exp(-(((gd - 2.6) / 2.2) ** 2));
    const o = (a * N + b) * 4; d[o] = r * k; d[o + 1] = gg * k; d[o + 2] = bb * k * 0.985; d[o + 3] = 255;
  }
  const small = makeCanvas(N, N); small.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low';
  g.drawImage(small, -G * ppu / 2, -G * ppu / 2, N * G * ppu, N * G * ppu);

  // from here on draw in WORLD units (x right, z down the canvas)
  g.setTransform(ppu, 0, 0, ppu, -x0 * ppu, -z0 * ppu);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const px = 1 / ppu, rnd = ctx.rng(i, j, 41);

  // ---- 2. atlas marks under everything: graticule hairlines (world multiples of 20), gutter crease line ------------
  g.strokeStyle = rgba('#7a6040', 0.12); g.lineWidth = 1.1 * px;
  for (let gx = Math.ceil(x0 / 20) * 20; gx <= x0 + S; gx += 20) { if (gx % 60 === 0) continue; g.beginPath(); g.moveTo(gx, z0 - 0.1); g.lineTo(gx, z0 + S + 0.1); g.stroke(); }
  for (let gz = Math.ceil(z0 / 20) * 20; gz <= z0 + S; gz += 20) { g.beginPath(); g.moveTo(x0 - 0.1, gz); g.lineTo(x0 + S + 0.1, gz); g.stroke(); }
  g.fillStyle = rgba('#7a6040', 0.16);   // tick marks along the graticule every 2 units (world-placed)
  for (let gx = Math.ceil(x0 / 20) * 20; gx <= x0 + S; gx += 20) if (gx % 60 !== 0) for (let t = Math.ceil(z0 / 2) * 2; t <= z0 + S; t += 2) g.fillRect(gx - 0.12, t - 0.02, 0.24, 0.04);
  for (let gz = Math.ceil(z0 / 20) * 20; gz <= z0 + S; gz += 20) for (let t = Math.ceil(x0 / 2) * 2; t <= x0 + S; t += 2) g.fillRect(t - 0.02, gz - 0.12, 0.04, 0.24);

  // ---- 3. hills: printed contour lines of a world height field (marching squares on the wash grid) -----------------
  let hasHill = false; for (let k = 0; k < hillW.length; k++) if (hillW[k] > 0.05) { hasHill = true; break; }
  if (hasHill) {
    const M = Math.round(S / GH) + 1, H = new Float32Array(M * M), HW = new Float32Array(M * M);
    for (let a = 0; a < M; a++) for (let b = 0; b < M; b++) {
      const x = x0 + b * GH, z = z0 + a * GH; H[a * M + b] = fbm(x * 0.06, z * 0.06, seed + 21, 3) * 10;
      const fa = a * GH / G, fb = b * GH / G, ia = Math.min(N - 2, Math.floor(fa)), ib = Math.min(N - 2, Math.floor(fb)), ta = fa - ia, tb = fb - ib;
      HW[a * M + b] = (hillW[ia * N + ib] * (1 - tb) + hillW[ia * N + ib + 1] * tb) * (1 - ta) + (hillW[(ia + 1) * N + ib] * (1 - tb) + hillW[(ia + 1) * N + ib + 1] * tb) * ta;
    }
    const P = (a, b) => [x0 + b * GH, z0 + a * GH];
    for (let lev = 2.5; lev < 8; lev += 0.55) {
      const major = Math.abs(lev / 0.55 - Math.round(lev / 0.55 / 4) * 4) < 0.01;
      const segs = [];
      for (let a = 0; a < M - 1; a++) for (let b = 0; b < M - 1; b++) {
        const w = (HW[a * M + b] + HW[a * M + b + 1] + HW[(a + 1) * M + b] + HW[(a + 1) * M + b + 1]) / 4; if (w < 0.08) continue;
        const v = [H[a * M + b], H[a * M + b + 1], H[(a + 1) * M + b + 1], H[(a + 1) * M + b]];
        if ((v[0] < lev) === (v[1] < lev) && (v[1] < lev) === (v[2] < lev) && (v[2] < lev) === (v[3] < lev)) continue;
        const c = [P(a, b), P(a, b + 1), P(a + 1, b + 1), P(a + 1, b)], pts = [];
        for (let e = 0; e < 4; e++) { const e1 = (e + 1) % 4, A = v[e] - lev, B = v[e1] - lev; if ((A < 0) !== (B < 0)) { const t = A / (A - B); pts.push([c[e][0] + (c[e1][0] - c[e][0]) * t, c[e][1] + (c[e1][1] - c[e][1]) * t]); } }
        if (pts.length >= 2) segs.push([pts[0], pts[1], w]);
        if (pts.length === 4) segs.push([pts[2], pts[3], w]);
      }
      for (const [p, q, w] of segs) { g.strokeStyle = rgba('#7b5a36', (major ? 0.42 : 0.26) * Math.min(1, w * 1.4)); g.lineWidth = (major ? 2.0 : 1.3) * px; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    }
    g.lineWidth = 1.2 * px;
    for (let a = 1; a < M - 1; a += 3) for (let b = 1; b < M - 1; b += 3) {
      const w = HW[a * M + b]; if (w < 0.3) continue;
      const gx = (H[a * M + b + 1] - H[a * M + b - 1]) / (2 * GH), gz = (H[(a + 1) * M + b] - H[(a - 1) * M + b]) / (2 * GH), s = Math.hypot(gx, gz);
      if (s < 0.9 || hashAt(x0 + b * GH, z0 + a * GH, seed) > 0.55) continue;
      const [x, z] = P(a, b), L = 0.28;
      g.strokeStyle = rgba('#7b5a36', 0.3 * w); g.beginPath(); g.moveTo(x, z); g.lineTo(x - gx / s * L, z - gz / s * L); g.stroke();
    }
  }

  // ---- 4. biome decals inside this tile ---------------------------------------------------------------------------
  const free = (x, z, m) => (!roads.length || distTo(roads, x, z) > ROAD_HALF + m) && (!rivers.length || distTo(rivers, x, z) > RIVER_HALF + BANK + m) && (!pond || Math.hypot(x - pond.x, z - pond.z) > pond.r + 0.6 + m);
  const inTile = (x, z, m) => x > x0 + m && x < x0 + S - m && z > z0 + m && z < z0 + S - m;
  const biome = tile.biome;
  if (biome === 'fields') fieldPatches(g, rnd, x0, z0, S, px);
  if (biome === 'forest') { mossPatches(g, rnd, x0, z0, S, px); litter(g, rnd, x0, z0, S, px, free); }
  if (biome === 'orchard') orchardRows(g, rnd, x0, z0, S, px, free);
  tufts(g, rnd, x0, z0, S, px, free, { meadow: 64, orchard: 44, hills: 36, village: 30, fields: 30, forest: 24 }[biome] || 30);
  if (biome === 'village' && roads.length) cobbles(g, rnd, x0, z0, S, px, roads, inTile);
  if ((biome === 'meadow' || biome === 'hills' || biome === 'fields') && rnd() < 0.42) trail(g, rnd, x0, z0, S, px, free, inTile);
  if (rnd() < 0.16 && biome !== 'forest') {
    for (let t = 0; t < 12; t++) { const x = x0 + 2 + rnd() * (S - 4), z = z0 + 2 + rnd() * (S - 4); if (free(x, z, 1.6)) { compass(g, x, z, 0.75 + rnd() * 0.3, rnd() * 0.4, px); break; } }
  }

  // ---- 5. water and roads from the 3x3 neighbourhood (identical across seams) --------------------------------------
  const near = [];
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const c = nb(di, dj); if (c) near.push(c); }
  const allRivers = [], allRoads = [];
  for (const c of near) { allRivers.push(...lines(c.i, c.j, c.tile.edges, 'r')); allRoads.push(...lines(c.i, c.j, c.tile.edges, 'p')); }
  const dens = (polys) => polys.map((P) => densify(P, 0.1));
  const rv = dens(allRivers), rd = dens(allRoads);
  const ends = (polys) => { const e = []; for (const P of polys) { e.push(P[0], P[P.length - 1]); } return e; };
  const ponds = [];
  for (const c of near) { const n = c.tile.edges.filter((e) => e === 'r').length; if (n === 1 || n >= 3) ponds.push({ x: (c.i + 0.5) * S, z: (c.j + 0.5) * S, r: n === 1 ? 2.7 : 3.7 }); }
  // roads first (a river crossing shows water under the bridge), centre discs where lines end at a tile centre
  if (rd.length) {
    const hubs = ends(rd).filter(([x, z]) => Math.abs(((x / S) % 1 + 1) % 1 - 0.5) < 1e-6 && Math.abs(((z / S) % 1 + 1) % 1 - 0.5) < 1e-6);
    const path = (half) => { const L = []; for (const P of rd) { const T = new Path2D(); bandPath(g, P, half, 0.1, seed + 31, T); L.push(T); } for (const [x, z] of hubs) { const T = new Path2D(); discPath(g, x, z, half, 0.1, seed + 31, T); L.push(T); } return L; };
    // the road: a cut cream paper layer glued on the page (short warm shadow, crisp dark cut line, pale lit-side lip)
    cutPaper(g, (grow) => path(ROAD_HALF + grow), C.road);
    // worn wheel ruts and a printed dotted centre (an atlas road)
    g.strokeStyle = rgba(C.roadDark, 0.09); g.lineWidth = 0.3;
    for (const P of rd) for (const s of [-0.48, 0.48]) { g.beginPath(); P.forEach(([x, z], k) => { const [nx, nz] = normalAt(P, k); k ? g.lineTo(x + nx * s, z + nz * s) : g.moveTo(x + nx * s, z + nz * s); }); g.stroke(); }
    gritAlong(g, rd, x0, z0, S, 0, ROAD_HALF - 0.2, seed + 35, 1);
  }
  if (rv.length || ponds.length) {
    const hubs = ends(rv).filter(([x, z]) => Math.abs(((x / S) % 1 + 1) % 1 - 0.5) < 1e-6 && Math.abs(((z / S) % 1 + 1) % 1 - 0.5) < 1e-6);
    const layer = (half, amp, col, pk = 1) => { g.fillStyle = col; for (const P of rv) bandPath(g, P, half, amp, seed + 51); for (const [x, z] of hubs) discPath(g, x, z, half, amp, seed + 51); for (const p of ponds) discPath(g, p.x, p.z, p.r * pk + (half - RIVER_HALF), amp * 1.5, seed + 53); };
    const path = (half, pk = 1, amp = 0.1) => { const L = [], nw = () => { const T = new Path2D(); L.push(T); return T; }; for (const P of rv) bandPath(g, P, half, amp, seed + 51, nw()); for (const [x, z] of hubs) discPath(g, x, z, half, amp, seed + 51, nw()); for (const p of ponds) discPath(g, p.x, p.z, p.r * pk + (half - RIVER_HALF), amp * 1.5, seed + 53, nw()); return L; };
    // the bank: a raised cut cream layer; the water lies BELOW it (the bank's lit-side edge shades the water)
    cutPaper(g, (grow) => path(RIVER_HALF + BANK + grow), C.bank, { shadow: 0.26 });
    gritAlong(g, rv, x0, z0, S, RIVER_HALF + 0.12, RIVER_HALF + BANK - 0.06, seed + 57, 1);
    const W0 = path(RIVER_HALF, 1, 0.08);
    g.fillStyle = rgba('#3e2614', 0.6); fillAll(g, path(RIVER_HALF + 0.035, 1, 0.08));
    g.fillStyle = C.water; fillAll(g, W0);
    litLip(g, W0, C.water, rgba('#1e3c3a', 0.32), 0.12);   // the bank's shadow on the water along its lit-side edge
    layer(RIVER_HALF * 0.55, 0.16, rgba(C.channel, 0.85), 0.62);
    layer(RIVER_HALF * 0.22, 0.12, rgba(C.deep, 0.75), 0.3);
    ripples(g, rv, ponds, seed + 59, px);
  }
  // ---- 6. paper: the fibre sheet multiplied in, world-aligned (5-unit repeat) ------------------------------------------
  const sheet = ctx.paper.sheet;
  if (sheet) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'multiply';
    const pat = g.createPattern(sheet, 'repeat'), k = (5 * ppu) / sheet.width;
    pat.setTransform(new DOMMatrix().scaleSelf(k, k));
    g.fillStyle = pat; g.fillRect(0, 0, W, W);
    g.globalCompositeOperation = 'source-over';
  }
  const water = (x, z) => (rivers.length > 0 && distTo(rivers, x, z) < RIVER_HALF + 0.15) || (!!pond && Math.hypot(x - pond.x, z - pond.z) < pond.r + 0.15);
  const onRoad = (x, z) => roads.length > 0 && distTo(roads, x, z) < ROAD_HALF * 0.6;
  return { canvas: cv, water, onRoad, roads, rivers, pond, free };
}

// ---- helpers ------------------------------------------------------------------------------------------------------
let _mk = null;
function makeCanvas(w, h) { if (typeof OffscreenCanvas !== 'undefined' && _mk !== false) { try { return new OffscreenCanvas(w, h); } catch { _mk = false; } } const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function densify(P, step) {
  const out = [P[0]];
  for (let k = 1; k < P.length; k++) {
    const [ax, az] = P[k - 1], [bx, bz] = P[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let s = 1; s <= n; s++) out.push([ax + (bx - ax) * s / n, az + (bz - az) * s / n]);
  }
  return out;
}
const SEAM = 10;   // layout S: an end point on a tile edge gets the normal ALONG that edge, so both tiles' bands meet flush
function normalAt(P, k) {
  const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
  let nx = -dz / L, nz = dx / L;
  if (k === 0 || k === P.length - 1) {
    const [x, z] = P[k], onX = Math.abs(x / SEAM - Math.round(x / SEAM)) < 1e-6, onZ = Math.abs(z / SEAM - Math.round(z / SEAM)) < 1e-6;
    if (onX && !onZ) { nx = 0; nz = Math.sign(nz) || 1; } else if (onZ && !onX) { nz = 0; nx = Math.sign(nx) || 1; }
  }
  return [nx, nz];
}
// torn edge offset at a world point: a slow wander plus a fine tooth (world noise: the same on both sides of a seam)
const tear = (x, z, s, amp) => amp * ((vnoise(x * 0.9, z * 0.9, s) - 0.5) * 1.8 + (vnoise(x * 3.1, z * 3.1, s + 1) - 0.5) * 0.45);
const TEAR = new WeakMap();
function tearOf(P, s) {   // per polyline: normals and two unit tear fields per side (world noise at the centreline)
  let t = TEAR.get(P); if (t && t.s === s) return t;
  const n = P.length, N = new Float32Array(n * 2), A = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    const [x, z] = P[k], [nx, nz] = normalAt(P, k); N[k * 2] = nx; N[k * 2 + 1] = nz;
    A[k * 4] = tear(x + nx, z + nz, s, 1); A[k * 4 + 1] = tear(x + nx * 1.7 + 3.1, z + nz * 1.7, s + 2, 1);
    A[k * 4 + 2] = tear(x - nx, z - nz, s, 1); A[k * 4 + 3] = tear(x - nx * 1.7 + 3.1, z - nz * 1.7, s + 2, 1);
  }
  t = { s, N, A }; TEAR.set(P, t); return t;
}
function bandPath(g, P, half, amp, s, T = null) {
  const L = [], R = [], { N, A } = tearOf(P, s), ca = Math.cos(half * 3.7), sa = Math.sin(half * 3.7);
  for (let k = 0; k < P.length; k++) {
    const [x, z] = P[k], nx = N[k * 2], nz = N[k * 2 + 1];
    const l = half + amp * (A[k * 4] * ca + A[k * 4 + 1] * sa), r = half + amp * (A[k * 4 + 2] * ca + A[k * 4 + 3] * sa);
    L.push([x + nx * l, z + nz * l]); R.push([x - nx * r, z - nz * r]);
  }
  const q = T || (g.beginPath(), g);
  q.moveTo(L[0][0], L[0][1]);
  for (let k = 1; k < L.length; k++) q.lineTo(L[k][0], L[k][1]);
  for (let k = R.length - 1; k >= 0; k--) q.lineTo(R[k][0], R[k][1]);
  q.closePath(); if (!T) g.fill();
}
// the key comes from -x and +z (toward the camera): a raised paper layer is lit on that side and drops its short warm
// shadow the other way. All parts are fills of grown / shifted copies of the same outline (seam-safe, union-safe).
const TO_KEY = [-0.75, 0.66];
// pathAt(grow) returns a LIST of Path2D (one per band / disc): every fill paints them one by one, so overlapping parts
// union (one Path2D with mixed windings would punch holes where they overlap)
const fillAll = (g, list) => { for (const p of list) g.fill(p); };
function cutPaper(g, pathAt, body, { lip = '#fffbf0', lipA = 0.85, line = 0.7, shadow = 0.32, lift = 0.09 } = {}) {
  const P0 = pathAt(0);
  for (const [k, a] of [[1.6, 0.45], [1, 1]]) { g.save(); g.translate(-TO_KEY[0] * lift * k, -TO_KEY[1] * lift * k); g.fillStyle = rgba('#6a3c18', shadow * a); fillAll(g, pathAt(0.015 * k)); g.restore(); }
  g.fillStyle = rgba('#3e2614', line); fillAll(g, pathAt(0.035));
  g.fillStyle = body; fillAll(g, P0);
  litLip(g, P0, body, rgba(lip, lipA), 0.045);
}
/** Inside each part: paint `c`, then the union shifted away from the key in `body`: what stays is the lit-side sliver. */
function litLip(g, P0, body, c, d) {
  for (const S of P0) { g.save(); g.clip(S); g.fillStyle = c; g.fill(S); g.translate(-TO_KEY[0] * d, -TO_KEY[1] * d); g.fillStyle = body; fillAll(g, P0); g.restore(); }
}
function discPath(g, cx, cz, rad, amp, s, T = null) {
  const n = Math.max(24, Math.round(rad * 18)), q = T || (g.beginPath(), g);
  for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad, rr = rad + tear(x, z, s, amp); k ? q.lineTo(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr) : q.moveTo(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr); }
  q.closePath(); if (!T) g.fill();
}
/** Pale fibres pulled out across a torn edge (world-hashed along the line). */
function fibres(g, polys, half, col, s, px) {
  g.strokeStyle = col; g.lineWidth = 1.3 * px;
  g.beginPath();
  for (const P of polys) for (let k = 0; k < P.length; k++) {
    const [x, z] = P[k], [nx, nz] = normalAt(P, k);
    for (const sd of [-1, 1]) {
      const h = hashAt(x, z, s + (sd > 0 ? 1 : 2)); if (h > 0.55) continue;
      const ex = x + nx * sd * half, ez = z + nz * sd * half, len = 0.05 + h * 0.22, a = (h - 0.27) * 1.6;
      const ox = nx * sd * Math.cos(a) - nz * sd * Math.sin(a), oz = nz * sd * Math.cos(a) + nx * sd * Math.sin(a);
      g.moveTo(ex - ox * 0.04, ez - oz * 0.04); g.lineTo(ex + ox * len, ez + oz * len);
    }
  }
  g.stroke();
}
/** Grit: dots scattered along polylines between offsets v0..v1 from the centreline (both sides), world-hashed. */
function gritAlong(g, polys, x0, z0, S, v0, v1, s, per) {
  const dark = new Path2D(), light = new Path2D();
  for (const P of polys) for (let k = 0; k < P.length; k++) {
    const [x, z] = P[k]; if (x < x0 - 2 || x > x0 + S + 2 || z < z0 - 2 || z > z0 + S + 2) continue;
    const [nx, nz] = normalAt(P, k);
    for (let q = 0; q < per; q++) {
      const h = hashAt(x, z, s + q * 7); if (h > 0.6) continue;
      const side = v0 > 0 ? (hashAt(x, z, s + q * 7 + 1) < 0.5 ? -1 : 1) : 1, off = side * (v0 + (v1 - v0) * (v0 > 0 ? hashAt(x, z, s + q * 7 + 2) : (hashAt(x, z, s + q * 7 + 2) * 2 - 1)));
      const jx = x + nx * off, jz = z + nz * off, r = 0.025 + h * 0.07;
      const D = h < 0.35 ? dark : light; D.moveTo(jx + r * 1.3, jz); D.ellipse(jx, jz, r * 1.3, r, h * 9, 0, Math.PI * 2);
    }
  }
  g.fillStyle = rgba('#8e7752', 0.42); g.fill(dark);
  g.fillStyle = rgba('#fff6e2', 0.6); g.fill(light);
}
function ripples(g, rv, ponds, s, px) {
  // light-ink lens slivers in staggered rows along the current; a few darker ones
  for (const P of rv) {
    let acc = 0;
    for (let k = 1; k < P.length - 1; k++) {
      acc += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
      const [x, z] = P[k], h = hashAt(x, z, s);
      if (h > 0.2) continue;
      const [nx, nz] = normalAt(P, k), off = (hashAt(x, z, s + 1) - 0.5) * 2 * RIVER_HALF * 0.8, tx = nz, tz = -nx;
      const cx = x + nx * off, cz = z + nz * off, L = 0.25 + hashAt(x, z, s + 2) * 0.35, pale = hashAt(x, z, s + 3) > 0.25;
      g.strokeStyle = pale ? rgba(C.foam, 0.8) : rgba(C.deep, 0.6); g.lineWidth = (pale ? 2.4 : 1.8) * px;
      g.beginPath(); g.moveTo(cx - tx * L, cz - tz * L); g.quadraticCurveTo(cx + nx * 0.07, cz + nz * 0.07, cx + tx * L, cz + tz * L); g.stroke();
    }
  }
  for (const p of ponds) {
    for (let k = 0; k < 26; k++) {
      const a = hashAt(p.x + k, p.z, s + 5) * Math.PI * 2, rr = Math.sqrt(hashAt(p.x, p.z + k, s + 6)) * p.r * 0.85, x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
      const L = 0.22 + hashAt(x, z, s) * 0.3;
      g.strokeStyle = rgba(C.foam, 0.75); g.lineWidth = 2.2 * px; g.beginPath(); g.moveTo(x - L, z); g.quadraticCurveTo(x, z - 0.08, x + L, z); g.stroke();
    }
    for (let k = 0; k < 6; k++) {   // lily pads with a cream flower now and then
      const a = hashAt(p.x, p.z + k * 3, s + 7) * Math.PI * 2, rr = p.r * (0.55 + 0.3 * hashAt(p.x + k, p.z, s + 8)), x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr, pr = 0.22 + 0.1 * hashAt(x, z, s);
      g.fillStyle = '#6f8a5a'; g.beginPath(); g.moveTo(x, z); g.arc(x, z, pr, a, a + 5.6); g.closePath(); g.fill();
      g.strokeStyle = rgba('#3f5a3c', 0.5); g.lineWidth = 1.2 * px; g.stroke();
      if (k % 3 === 0) { g.fillStyle = '#f3e3c8'; g.beginPath(); g.arc(x + pr * 0.25, z - pr * 0.2, pr * 0.32, 0, 7); g.fill(); }
    }
  }
}
function tornPts(pts, rnd, amp) {
  const out = [], n = pts.length;
  for (let k = 0; k < n; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % n], L = Math.hypot(bx - ax, bz - az), m = Math.max(2, Math.ceil(L / 0.12)), nx = (bz - az) / L, nz = -(bx - ax) / L;
    for (let s = 0; s < m; s++) { const t = s / m, d = (rnd() - 0.5) * amp * 0.3 + Math.sin((k * 7 + s) * 0.45) * amp * 0.6; out.push([ax + (bx - ax) * t + nx * d, az + (bz - az) * t + nz * d]); }
  }
  return out;
}
function polyPath(pts, grow = 0) {
  let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x / pts.length; cz += z / pts.length; }
  const T = new Path2D();
  pts.forEach(([x, z], k) => { const dx = x - cx, dz = z - cz, L = Math.hypot(dx, dz) || 1, X = x + dx / L * grow, Z = z + dz / L * grow; k ? T.lineTo(X, Z) : T.moveTo(X, Z); });
  T.closePath(); return T;
}
function tornPoly(g, pts, rnd, amp) {
  g.beginPath();
  const n = pts.length;
  for (let k = 0; k < n; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % n], L = Math.hypot(bx - ax, bz - az), m = Math.max(2, Math.ceil(L / 0.12)), nx = (bz - az) / L, nz = -(bx - ax) / L;
    for (let s = 0; s < m; s++) { const t = s / m, d = (rnd() - 0.5) * amp * 0.35 + Math.sin((k * 7 + s) * 0.45) * amp * 0.6, x = ax + (bx - ax) * t + nx * d, z = az + (bz - az) * t + nz * d; k || s ? g.lineTo(x, z) : g.moveTo(x, z); }
  }
  g.closePath(); g.fill();
}
function fieldPatches(g, rnd, x0, z0, S, px) {
  // torn ochre patches, each with its own furrow angle; pale fibre fringe under each
  const n = 3 + Math.floor(rnd() * 3);
  for (let k = 0; k < n; k++) {
    const w = 2.4 + rnd() * 2.2, dd = 1.8 + rnd() * 1.6, a = (rnd() - 0.5) * 0.9;
    const ex = Math.abs(w / 2 * Math.cos(a)) + Math.abs(dd / 2 * Math.sin(a)) + 0.35, ez = Math.abs(w / 2 * Math.sin(a)) + Math.abs(dd / 2 * Math.cos(a)) + 0.35;
    const cx = x0 + ex + rnd() * Math.max(0, S - 2 * ex), cz = z0 + ez + rnd() * Math.max(0, S - 2 * ez);
    const ca = Math.cos(a), sa = Math.sin(a), corner = ([u, v]) => [cx + u * ca - v * sa, cz + u * sa + v * ca];
    const quad = [[-w / 2, -dd / 2], [w / 2, -dd / 2], [w / 2, dd / 2], [-w / 2, dd / 2]].map(corner);
    const col = C.field[Math.floor(rnd() * C.field.length)];
    const tp = tornPts(quad, rnd, 0.12);
    cutPaper(g, (grow) => [polyPath(tp, grow)], col, { lipA: 0.55, shadow: 0.3 });   // a raised cut ochre layer
    g.save(); g.translate(cx, cz); g.rotate(a);
    g.strokeStyle = rgba('#8a5f2a', 0.32); g.lineWidth = 0.13;
    const fa = rnd() < 0.5 ? 0 : Math.PI / 2, span = fa ? w : dd, len = fa ? dd : w;
    for (let t = -span / 2 + 0.35; t < span / 2 - 0.2; t += 0.42) {
      g.beginPath();
      if (fa) { g.moveTo(t, -len / 2 + 0.3); g.lineTo(t + 0.06, len / 2 - 0.3); } else { g.moveTo(-len / 2 + 0.3, t); g.lineTo(len / 2 - 0.3, t + 0.06); }
      g.stroke();
    }
    g.restore();
  }
}
function mossPatches(g, rnd, x0, z0, S, px) {
  // moss: a few low cut sage layers (crisp edge, short shadow), not an airbrushed wash
  for (let k = 0; k < 4; k++) {
    const r = 0.8 + rnd() * 0.9, m = r * 1.4 + 0.2, cx = x0 + m + rnd() * (S - 2 * m), cz = z0 + m + rnd() * (S - 2 * m), pts = [];
    for (let a = 0; a < 28; a++) { const t = a / 28 * Math.PI * 2, rr = r * (0.82 + 0.2 * Math.sin(t * 3 + k) + 0.06 * Math.sin(t * 7 + k * 2)); pts.push([cx + Math.cos(t) * rr, cz + Math.sin(t) * rr * 0.8]); }
    cutPaper(g, (grow) => [polyPath(pts, grow)], k % 2 ? '#b7c39a' : '#a9b78e', { lipA: 0.45, shadow: 0.22, line: 0.45 });
  }
}
function litter(g, rnd, x0, z0, S, px, free) {
  const cols = ['#c9643a', '#d99a46', '#a8452a', '#e8b864'];
  for (let k = 0; k < 45; k++) {
    const x = x0 + 0.3 + rnd() * (S - 0.6), z = z0 + 0.3 + rnd() * (S - 0.6); if (!free(x, z, 0.1)) continue;
    g.fillStyle = rgba(cols[k % 4], 0.45); g.beginPath(); g.ellipse(x, z, 0.12, 0.06, rnd() * 3, 0, 7); g.fill();
  }
}
function tufts(g, rnd, x0, z0, S, px, free, n) {
  // grass ticks and tiny flowers gathered in drifts around a few centres
  const centres = Array.from({ length: 4 }, () => [x0 + 1 + rnd() * (S - 2), z0 + 1 + rnd() * (S - 2)]);
  for (let k = 0; k < n; k++) {
    const [cx, cz] = centres[k % 4], x = cx + (rnd() - 0.5) * 3.6, z = cz + (rnd() - 0.5) * 2.8;
    if (x < x0 + 0.3 || x > x0 + S - 0.3 || z < z0 + 0.3 || z > z0 + S - 0.3 || !free(x, z, 0.1)) continue;
    if (rnd() < 0.72) {   // a printed grass tick: 3 fat tapered blades in a dark olive ink (reads at the focus band)
      g.fillStyle = rgba(rnd() < 0.5 ? '#4f5c34' : '#66763f', 0.85);
      for (let b = -1; b <= 1; b++) { const a = -Math.PI / 2 + b * 0.45 + (rnd() - 0.5) * 0.2, L = 0.2 + rnd() * 0.12, w = 0.035, bx = x + b * 0.04; g.beginPath(); g.moveTo(bx - w, z); g.quadraticCurveTo(bx + Math.cos(a) * L * 0.5 - w * 0.5, z + Math.sin(a) * L * 0.5, bx + Math.cos(a) * L, z + Math.sin(a) * L); g.quadraticCurveTo(bx + Math.cos(a) * L * 0.5 + w * 0.5, z + Math.sin(a) * L * 0.5, bx + w, z); g.closePath(); g.fill(); }
    } else {
      g.fillStyle = rnd() < 0.55 ? '#f6ead2' : '#c9643a';
      for (let q = 0; q < 5; q++) { const t = q / 5 * 6.283; g.beginPath(); g.arc(x + Math.cos(t) * 0.075, z + Math.sin(t) * 0.075, 0.055, 0, 7); g.fill(); }
      g.fillStyle = '#7a4a1c'; g.beginPath(); g.arc(x, z, 0.035, 0, 7); g.fill();
    }
  }
}
function orchardRows(g, rnd, x0, z0, S, px, free) {
  // the atlas orchard symbol: rows of small circles
  g.strokeStyle = rgba('#6f7f4c', 0.38); g.lineWidth = 1.6 * px;
  const off = rnd() * 0.8;
  for (let z = z0 + 1 + off; z < z0 + S - 0.6; z += 1.5) for (let x = x0 + 0.8 + ((z - z0) % 3 < 1.5 ? 0 : 0.6); x < x0 + S - 0.6; x += 1.2) {
    if (!free(x, z, 0.3) || rnd() < 0.25) continue;
    g.beginPath(); g.arc(x, z, 0.16, 0, 7); g.stroke();
  }
}
function cobbles(g, rnd, x0, z0, S, px, roads, inTile) {
  // worn cobbled ground by the village road: rounded stones in three pale tones
  const tones = ['#e2d3b0', '#d3c19a', '#efe3c6'];
  for (let k = 0; k < 220; k++) {
    const x = x0 + 0.2 + rnd() * (S - 0.4), z = z0 + 0.2 + rnd() * (S - 0.4), d = distTo(roads, x, z);
    if (d < ROAD_HALF - 0.2 || d > ROAD_HALF + 1.4 || !inTile(x, z, 0.2) || rnd() * 1.4 < d - ROAD_HALF) continue;
    const r = 0.09 + rnd() * 0.07;
    g.fillStyle = tones[k % 3]; g.beginPath(); g.ellipse(x, z, r * 1.3, r, rnd() * 3, 0, 7); g.fill();
    g.strokeStyle = rgba('#8e7752', 0.35); g.lineWidth = 1 * px; g.stroke();
  }
}
function trail(g, rnd, x0, z0, S, px, free, inTile) {
  // a dotted footpath across open ground (an atlas trail): dots along a gentle curve, skipping roads and water
  const a = [x0 + 1 + rnd() * 2, z0 + 1 + rnd() * (S - 2)], b = [x0 + S - 1 - rnd() * 2, z0 + 1 + rnd() * (S - 2)], c = [x0 + S / 2 + (rnd() - 0.5) * 4, z0 + S / 2 + (rnd() - 0.5) * 4];
  g.fillStyle = rgba('#6b4f33', 0.42);
  for (let t = 0; t <= 1; t += 0.022) {
    const u = 1 - t, x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], z = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1];
    if (!free(x, z, 0.2) || !inTile(x, z, 0.3)) continue;
    g.beginPath(); g.arc(x, z, 0.055, 0, 7); g.fill();
  }
}
function compass(g, x, z, R, rot, px) {
  // a small compass-rose ornament: ring, 8 points, half of each point inked (no letters)
  g.save(); g.translate(x, z); g.rotate(rot);
  g.strokeStyle = rgba('#6b4f33', 0.38); g.lineWidth = 1.4 * px;
  g.beginPath(); g.arc(0, 0, R * 0.62, 0, 7); g.stroke();
  g.beginPath(); g.arc(0, 0, R * 0.7, 0, 7); g.stroke();
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2, L = k % 2 ? R * 0.6 : R, w = k % 2 ? R * 0.1 : R * 0.15, ca = Math.cos(a), sa = Math.sin(a);
    g.fillStyle = rgba('#c9643a', 0.35);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(ca * L, sa * L); g.lineTo(-sa * w, ca * w); g.closePath(); g.fill();
    g.fillStyle = rgba('#5a3f28', 0.4);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(ca * L, sa * L); g.lineTo(sa * w, -ca * w); g.closePath(); g.fill();
  }
  g.fillStyle = rgba('#f3e6c8', 0.9); g.beginPath(); g.arc(0, 0, R * 0.08, 0, 7); g.fill();
  g.restore();
}
