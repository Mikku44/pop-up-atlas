// Pop-up Atlas — infinite Wave Function Collapse over a square grid of map tiles.
//
// Every tile has four edge sockets (N = -z, E = +x, S = +z, W = -x), each one of
//   'g'  plain ground   'p'  road (centred on the edge)   'r'  river (centred on the edge)
// and a biome. Two neighbours connect when the shared edge carries the same socket, so roads and rivers always run on
// across tile seams. The tileset holds EVERY socket combination (3^4 = 81 shapes), so any set of collapsed neighbours
// can always be satisfied: the solver never meets a contradiction and never backtracks. Weights (not the tileset)
// make rivers long and rare, roads common, junctions and dead ends rare.
//
// Observation: lowest Shannon entropy first (ties broken by distance to the walker, then a seeded hash); propagation:
// a cell's domain is filtered by its collapsed neighbours and cached, re-filtered when a neighbour collapses. Biomes
// are a soft constraint: a neighbour's biome multiplies the weights (same biome x3.2, kin x1.6).
// Deterministic: the collapse of (i, j) uses a hash of (seed, i, j) and the domain it sees.

export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // N E S W as (di, dj); j runs along +z
export const OPP = [2, 3, 0, 1];
export const BIOMES = ['meadow', 'forest', 'hills', 'village', 'fields', 'orchard'];
const BIOME_W = { meadow: 1.0, forest: 0.9, hills: 0.55, village: 0.6, fields: 0.6, orchard: 0.45 };
const KIN = { meadow: ['fields', 'orchard', 'forest'], forest: ['hills', 'meadow'], hills: ['forest', 'meadow'], village: ['fields', 'orchard', 'meadow'], fields: ['village', 'meadow'], orchard: ['village', 'meadow'] };

function hash(a, b, c) {   // 32-bit integer hash
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return h >>> 0;
}
export function cellRng(seed, i, j, salt = 0) {   // mulberry32 seeded per cell
  let s = hash(seed + salt * 7919, i, j) || 1;
  return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const count = (edges, s) => edges.reduce((n, e) => n + (e === s), 0);
const straight = (edges, s) => (edges[0] === s && edges[2] === s) || (edges[1] === s && edges[3] === s);

function shapeWeight(edges) {
  const r = count(edges, 'r'), p = count(edges, 'p');
  let w = 1;
  // rivers: long and winding, never ending mid-page unless in a pond (1) or a lake (3, 4)
  w *= [1, 0.02, 0, 0.012, 0.004][r];
  if (r === 2) w *= straight(edges, 'r') ? 0.55 : 0.42;
  // roads: common, mostly through-roads; forks and crossroads now and then; dead ends end at a house or a well
  w *= [1, 0.05, 0, 0.05, 0.01][p];     // dead ends (a homestead, a well) now and then; forks rare
  if (p === 2) w *= straight(edges, 'p') ? 0.36 : 0.3;   // round 2: roads took ~40 % of the sharp band
  if (r && p) w *= (r === 2 && p === 2 && straight(edges, 'r') && straight(edges, 'p')) ? 0.55 : 0.05;   // a bridge
  return w;
}
function biomeOk(edges, biome) {
  const r = count(edges, 'r'), p = count(edges, 'p');
  if (biome === 'village' && p === 0) return false;              // houses stand by a road
  if (biome === 'hills' && r > 0 && p > 0) return false;
  if (biome === 'fields' && r > 2) return false;
  return true;
}

export function buildTileset() {
  const S = ['g', 'p', 'r'], tiles = [];
  for (let a = 0; a < 81; a++) {
    const edges = [0, 1, 2, 3].map((k) => S[Math.floor(a / 3 ** k) % 3]);
    const w0 = shapeWeight(edges);
    for (const biome of BIOMES) {
      if (!biomeOk(edges, biome)) continue;
      let w = w0 * BIOME_W[biome];
      if (w0 === 0) w = 1e-6;                                       // every shape exists: no contradiction is possible
      tiles.push({ id: tiles.length, edges, biome, w, key: edges.join('') + ':' + biome });
    }
  }
  return tiles;
}

export class InfiniteWFC {
  constructor({ seed = 1 } = {}) {
    this.seed = seed; this.tiles = buildTileset(); this.cells = new Map(); this.domains = new Map(); this.order = 0;
  }
  reset() { this.cells.clear(); this.domains.clear(); this.order = 0; }
  k(i, j) { return i + ',' + j; }
  get(i, j) { return this.cells.get(this.k(i, j)) || null; }
  /** The tiles still possible at (i, j): filtered by the collapsed neighbours' facing sockets (cached). */
  domain(i, j) {
    const key = this.k(i, j); let d = this.domains.get(key);
    if (d) return d;
    const need = DIRS.map(([di, dj], e) => { const n = this.get(i + di, j + dj); return n ? n.tile.edges[OPP[e]] : null; });
    d = this.tiles.filter((t) => need.every((s, e) => s === null || t.edges[e] === s));
    this.domains.set(key, d); return d;
  }
  entropy(i, j) {
    const d = this.domain(i, j); let W = 0, WL = 0;
    for (const t of d) { W += t.w; WL += t.w * Math.log(t.w); }
    return Math.log(W) - WL / W;
  }
  collapse(i, j) {
    const d = this.domain(i, j), rnd = cellRng(this.seed, i, j, 1);
    const nb = DIRS.map(([di, dj]) => this.get(i + di, j + dj)).filter(Boolean);
    const weights = d.map((t) => {
      let w = t.w;
      for (const n of nb) { if (n.tile.biome === t.biome) w *= 3.2; else if (KIN[n.tile.biome].includes(t.biome)) w *= 1.6; }
      return w;
    });
    let x = rnd() * weights.reduce((a, b) => a + b, 0), pick = d[d.length - 1];
    for (let n = 0; n < d.length; n++) { x -= weights[n]; if (x <= 0) { pick = d[n]; break; } }
    const cell = { i, j, tile: pick, order: this.order++ };
    this.cells.set(this.k(i, j), cell); this.domains.delete(this.k(i, j));
    for (const [di, dj] of DIRS) this.domains.delete(this.k(i + di, j + dj));   // propagate: neighbours re-filter
    return cell;
  }
  /** Collapse every cell within radius R (cells) of (ci, cj), lowest entropy first. Returns the new cells. */
  ensure(ci, cj, R, max = Infinity) {
    const out = [], open = [];
    for (let i = Math.floor(ci - R); i <= Math.ceil(ci + R); i++) for (let j = Math.floor(cj - R); j <= Math.ceil(cj + R); j++)
      if (Math.hypot(i + 0.5 - ci, j + 0.5 - cj) <= R && !this.get(i, j)) open.push([i, j]);
    while (open.length && out.length < max) {
      let best = -1, bestE = Infinity;
      for (let n = 0; n < open.length; n++) {
        const [i, j] = open[n];
        const touching = DIRS.some(([di, dj]) => this.get(i + di, j + dj));
        // cells next to collapsed ones first (a growing front); the very first one: the nearest to the walker
        const e = (touching || this.cells.size === 0 ? this.entropy(i, j) : 50) + Math.hypot(i + 0.5 - ci, j + 0.5 - cj) * 0.02 + (hash(this.seed, i, j) % 1000) * 1e-6;
        if (e < bestE) { bestE = e; best = n; }
      }
      const [i, j] = open.splice(best, 1)[0];
      out.push(this.collapse(i, j));
    }
    return out;
  }
  /** Socket mismatches between collapsed neighbours (should always be 0). */
  verify() {
    let bad = 0, pairs = 0;
    for (const c of this.cells.values()) for (let e = 1; e <= 2; e++) {
      const [di, dj] = DIRS[e], n = this.get(c.i + di, c.j + dj); if (!n) continue;
      pairs++; if (c.tile.edges[e] !== n.tile.edges[OPP[e]]) bad++;
    }
    return { bad, pairs, cells: this.cells.size };
  }
  /** Drop far cells (memory): only those with no live neighbour inside keepR survive... kept simple: by distance. */
  forget(ci, cj, R) { for (const [key, c] of this.cells) if (Math.hypot(c.i + 0.5 - ci, c.j + 0.5 - cj) > R) { this.cells.delete(key); } this.domains.clear(); }
}
