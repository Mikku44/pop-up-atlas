// Pop-up Atlas — TILE BUILDER (owned by the `tiles` agent).
//
// CONTRACT (stream.js calls this; keep it stable):
//   buildTile(cell, ctx) -> {
//     group,                 THREE.Group added to the scene by the caller; holds the flat ground print + every hinge group
//     pieces: [hinge...],    kit hinge() handles; each gets .size (0..1), .order (0 = rises first within the tile) and
//                            optional .swayAmp (wind 0..1). The stream sets them open/closed and steps them.
//     water(x, z) -> bool,   world coords: true where water blocks the walker
//     solids: [[x, z, r]],   round footprints that block the walker (world)
//     decks: [{ heightAt(x, z) -> y | null }]   walkable raised surfaces (world), e.g. a bridge deck over water
//     chimneys: [THREE.Object3D], lamps: [[x, y, z, k]], flowers: [[x, z]]   (optional, for life + lights)
//     onRoad(x, z) -> bool   on the printed road (the walker starts on one)
//     dispose()              free geometries / textures the tile owns (NOT shared variant prints)
//   }
//   cell = { i, j, tile: { edges: ['g'|'p'|'r' x4 (N E S W)], biome } }
//   ctx  = { THREE, P2, K (paperkit-3d), paper, S, seed, rng(i, j, salt), neighbour(i, j), variants(kind, rnd), lib,
//            landmarks (Blender glTF pieces: landmarks.kinds, landmarks.make(kind, rnd), see landmarks.js) }
//
// How a tile is made: the ground is printed per tile (ground.js: world-space washes, torn road / river continuous across
// seams, biome prints, atlas marks, the book gutter). Pieces are STAMPED from variants printed once (makeVariants: 23
// kinds x 2-5 variants; clone = shared geometry + materials). Placement: per-biome recipes, biggest first, each next
// piece tried near an earlier one (groups of different kinds, small ones in front), footprints as ellipses (crosses
// round, cards thin, houses deep), kept off the road / water and inside the tile, with noise clearings.
import { distTo, tileCenter, ROAD_HALF, RIVER_HALF, BANK } from './layout.js';
import { printGround, GROUND_PPU, fbm } from './ground.js';
import { makeTools, stamp } from './pieces/kit.js';
import { makeOak, makePine, makeFruitTree, makePoplar, makeBush, makeShrub, makeHill, makeRock, makeOutcrop, makeReeds, makeFlowers, makeMushrooms, makeLogs, makeTuft } from './pieces/flora.js';
import { makeFence, makeSignpost, makeWell, makeHaystack, makeLantern, makeScarecrow, makeSheep, makeGoose, makeBarrels, makeCrates, makeCart, makeBench, makeHens, makeFlowerBed } from './pieces/props.js';
import { makeCottage, makeWindmill } from './pieces/buildings.js';
import { buildBridge, preprintBridges } from './pieces/bridge.js';

const GLOW = 1.5;                       // emissive intensity of lit panes (windows, lanterns): lantern-lit, under clipping
let groundNormal = null;
const PSTAT = { ok: 0, fail: 0, byKind: {}, ms: [] };
if (typeof window !== 'undefined') window.__tilesPlace = PSTAT;

// ---- per-biome recipes: [kind, min, max]; big kinds first ---------------------------------------------------------
const RECIPE = {
  forest: [['pine', 1, 3], ['oak', 1, 2], ['poplar', 0, 1], ['fruit', 0, 1], ['bush', 1, 2], ['shrub', 1, 1], ['mushrooms', 1, 2], ['rock', 0, 1], ['logs', 0, 1], ['flowers', 1, 1], ['tuft', 2, 3]],
  meadow: [['oak', 1, 2], ['poplar', 0, 1], ['bush', 1, 2], ['shrub', 1, 2], ['flowers', 1, 2], ['rock', 1, 1], ['logs', 0, 1], ['sheep', 0, 2], ['goose', 0, 1], ['mushrooms', 0, 1], ['tuft', 2, 4]],
  village: [['fruit', 0, 1], ['oak', 0, 1], ['hens', 0, 1], ['flowerbed', 0, 1], ['fence', 1, 1], ['bush', 1, 2], ['flowers', 1, 2], ['goose', 1, 2], ['shrub', 0, 1], ['logs', 0, 1], ['tuft', 1, 2]],
  fields: [['poplar', 0, 1], ['haystack', 1, 2], ['scarecrow', 0, 1], ['fence', 1, 2], ['shrub', 1, 2], ['sheep', 0, 1], ['flowers', 1, 1], ['bush', 1, 1], ['rock', 0, 1], ['tuft', 2, 3]],
  orchard: [['fruit', 2, 3], ['oak', 0, 1], ['poplar', 0, 1], ['bush', 1, 2], ['flowers', 2, 3], ['fence', 0, 1], ['goose', 0, 2], ['shrub', 0, 1], ['mushrooms', 1, 1], ['tuft', 3, 4]],
  hills: [['hill', 1, 2], ['pine', 1, 1], ['outcrop', 1, 1], ['rock', 1, 2], ['sheep', 0, 1], ['shrub', 1, 1], ['bush', 0, 1], ['flowers', 0, 1], ['tuft', 2, 3]],
};
const SWAY = { oak: 0.6, pine: 0.45, fruit: 0.55, poplar: 0.65, bush: 0.5, shrub: 0.5, reeds: 0.7, flowers: 0.6, tuft: 0.6, hill: 0.12, haystack: 0.1 };
const SIZE = { oak: 0.75, pine: 0.8, fruit: 0.62, poplar: 0.72, bush: 0.35, shrub: 0.35, hill: 0.9, rock: 0.3, outcrop: 0.5, reeds: 0.2, flowers: 0.15, tuft: 0.1, mushrooms: 0.12, logs: 0.2, fence: 0.25, signpost: 0.35, well: 0.5, haystack: 0.4, lantern: 0.38, scarecrow: 0.42, sheep: 0.22, goose: 0.15, barrels: 0.25, crates: 0.25, cart: 0.35, bench: 0.2, hens: 0.12, flowerbed: 0.15, cottage: 0.82, windmill: 0.95 };

export function buildTile(cell, ctx) {
  const tb0 = performance.now();
  const { THREE, K, S } = ctx, { i, j, tile } = cell, [cx, cz] = tileCenter(i, j), rnd = ctx.rng(i, j, 3);
  const x0 = i * S, z0 = j * S;
  const group = new THREE.Group(); group.name = `tile ${i},${j}`;
  // ---- the printed ground ----
  const gr = printGround(cell, ctx), { roads, rivers, pond } = gr;
  const tg = performance.now() - tb0;
  const tex = new THREE.CanvasTexture(gr.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const gmat = K.paperMaterial({ map: tex, normalMap: groundNormal, normalScale: 0.5 });
  const ground = new THREE.Mesh(sharedPlane(THREE, S), gmat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(cx, 0.005, cz); ground.receiveShadow = true; group.add(ground);

  const pieces = [], solids = [], decks = [], chimneys = [], lamps = [], flowers = [];
  const placed = [];   // footprints: { x, z, rx, rz }
  const add = (h, kind, v, x, z) => {
    h.size = SIZE[kind] ?? 0.4; h.swayAmp = SWAY[kind] ?? 0; h.x = x; h.z = z; h.kind = kind;
    h.order = Math.min(1, Math.max(0, (z0 + S - z) / S));
    group.add(h.group); pieces.push(h);
  };
  // ---- the bridge: where a road meets water at the tile centre ----
  if (roads.length && (rivers.length || pond)) {
    const dir = roadDir(roads, cx, cz);
    let water = 0; for (let s = 0; s < 5; s += 0.05) { if (gr.water(cx + dir[0] * s, cz + dir[1] * s) || gr.water(cx - dir[0] * s, cz - dir[1] * s)) water = s; }
    const b = buildBridge(ctx, group, { cx, cz, dx: dir[0], dz: dir[1], water });
    b.pieces.forEach((h) => add(h, 'bridge', null, h.x, h.z));
    for (const h of b.pieces) h.size = 0.6;
    decks.push(b.deck);
    placed.push({ x: cx, z: cz, rx: Math.abs(dir[0]) * b.hl + 1.4, rz: Math.abs(dir[1]) * b.hl + 1.4 });
  }
  // ---- placement helpers ----
  const lib = ctx.lib, used = new Map();
  const pick = (kind) => { const L = lib[kind], n = used.get(kind) || 0; const k = (Math.floor(rnd() * L.length) + n) % L.length; used.set(kind, n + 1); return L[k]; };
  const foot = (kind, v) => {
    if (v.house) return { rx: v.w / 2 + 0.15, rz: v.d / 2 + 0.2, oz: -v.d / 2, house: true };
    if (v.landmark) return { rx: v.w / 2 + 0.5, rz: v.w / 2 + 0.6, oz: -v.w / 2 + 0.3 };
    if (v.hill) return { rx: v.w / 2, rz: v.depth / 2 + 0.45, oz: v.depth / 2 };
    if (v.cross) return { rx: v.w * 0.42, rz: v.w * 0.42, oz: 0, cross: true, solid: v.solidR, tall: v.h > 4.5 };
    return v.h < 1.6 ? { rx: v.w / 2 + 0.05, rz: 0.25, oz: 0.1, low: true } : { rx: v.w / 2 + 0.1, rz: 0.45, oz: 0.15 };
  };
  const clearOf = (x, z, f) => {
    const fx = x, fz = z + f.oz;
    // inside the tile (crowns may overhang their tile edge a little), off road and water at 5 probe points
    const kk = f.cross ? 0.68 : f.house ? 0.8 : 0.85, kx = f.rx * kk, kz = f.rz * kk, mg = f.house ? 0.15 : 0.35;
    if (fx - kx < x0 + 0.15 || fx + kx > x0 + S - 0.15 || fz - kz < z0 + 0.15 || fz + kz > z0 + S - 0.15) return false;
    if (f.cross) {   // a crown may overhang road / water from BEHIND; in front of a road (camera side) a tall tree keeps clear, so the walker is never hidden
      if (!gr.free(fx, fz, (f.solid || 0.6) + 0.15)) return false;
      if (f.tall && roads.length) { const [, pz, d] = nearestOn(roads, fx, fz); if (fz > pz - 0.5 && d < ROAD_HALF + 3.2) return false; }
    }
    else for (const [px, pz] of [[fx, fz], [fx - f.rx, fz], [fx + f.rx, fz], [fx, fz - f.rz], [fx, fz + f.rz]]) if (!gr.free(px, pz, mg)) return false;
    // low pieces only meet a tree's trunk stalk near the ground (its crown starts ~2 units up)
    for (const q of placed) { const qx = f.low && q.trunk ? q.trunk : q.rx, qz = f.low && q.trunk ? q.trunk : q.rz, dx = (fx - q.x) / (f.rx + qx), dz = (fz - q.z) / (f.rz + qz); if (dx * dx + dz * dz < 1) return false; }
    return true;
  };
  const clearing = (x, z) => fbm(x * 0.16, z * 0.16, (ctx.seed || 7) + 77) > 0.8;
  const placeAt = (kind, v, x, z, yaw) => {
    const f = foot(kind, v);
    placed.push({ x, z: z + f.oz, rx: f.rx, rz: f.rz, trunk: kind === 'oak' || kind === 'fruit' || kind === 'poplar' ? 0.75 : 0 });
    const o = stamp(v);
    if (!v.house && !v.landmark && kind !== 'bridge') o.scale.setScalar(0.85 + rnd() * 0.3);
    const rest = (rnd() - 0.5) * 0.07;
    const h = K.hinge(o, { at: new THREE.Vector3(x, 0.02, z), yaw, open: 0, size: SIZE[kind] ?? 0.4, rest });
    add(h, kind, v, x, z);
    if (v.hill || v.fence) {   // a wall of discs along the card(s): the walker goes round, never through
      const s = o.scale.x, half = v.w / 2 * s - 0.5, zc = v.hill ? v.depth / 2 : 0, r = v.hill ? v.depth / 2 + 0.45 : 0.35, step = v.hill ? 1.3 : 0.6;
      for (let u = -half; u <= half + 1e-6; u += step) solids.push([x + Math.cos(yaw) * u + Math.sin(yaw) * zc, z - Math.sin(yaw) * u + Math.cos(yaw) * zc, r]);
    }
    if (v.solidR) solids.push(v.house || v.landmark ? [x - Math.sin(yaw) * f.rz * 0.9, z - Math.cos(yaw) * f.rz * 0.9, v.solidR] : [x, z, v.solidR]);
    if (v.house) { o.updateMatrixWorld(true); const c = o.getObjectByName('chimneyTop'); if (c) chimneys.push(c); }
    if (v.flower) flowers.push([x, z]);
    if (v.lampY) lamps.push([x, v.lampY, z, 1]);
    return h;
  };
  const yawFor = (kind, v) => (v.cross ? (rnd() < 0.5 ? -1 : 1) * (0.28 + rnd() * 0.25) : v.house ? (rnd() - 0.5) * 0.5 : v.hill ? (rnd() - 0.5) * 0.25 : (rnd() - 0.5) * 0.4);
  const tryPlace = (kind, near = null, tries = 40) => {
    const v = pick(kind), f = foot(kind, v);
    for (let t = 0; t < tries; t++) {
      let x, z;
      if (near && t < tries * 0.7) {   // beside an earlier piece: smaller ones in front (+z), to the sides
        const q = near[Math.floor(rnd() * near.length)], a = rnd() * Math.PI * 2, d = (q.rx + f.rx) * (0.9 + rnd() * 0.9);
        x = q.x + Math.cos(a) * d; z = q.z + Math.sin(a) * d * 0.8 - f.oz;
      } else { x = x0 + 0.5 + rnd() * (S - 1); z = z0 + 0.5 + rnd() * (S - 1) - f.oz; }
      if (clearing(x, z) && !v.house) continue;
      if (!clearOf(x, z, f)) continue;
      PSTAT.ok++; return placeAt(kind, v, x, z, yawFor(kind, v));
    }
    PSTAT.fail++; PSTAT.byKind[kind] = (PSTAT.byKind[kind] || 0) + 1;
    return null;
  };
  // ---- a Blender landmark (windmill on farmland, tower on hills / village greens): ~1 per 6-10 tiles, never adjacent ----
  const LMK = landmarkKind(i, j, tile.biome, ctx);
  if (LMK) { PSTAT.lmWant = (PSTAT.lmWant || 0) + 1;
    for (let t = 0; t < 24; t++) {
      const x = cx + (rnd() - 0.5) * 4, z = cz + 1.2 + (rnd() - 0.5) * 3.2, f = { rx: 3.6, rz: 2.4, oz: -1.3, house: true };
      if (!gr.free(x, z - 1.3, 2.2) || !gr.free(x - 2.2, z, 0.6) || !gr.free(x + 2.2, z, 0.6) || !clearOf(x, z, f)) continue;
      const L = ctx.landmarks.make(LMK, rnd); if (!L) break; PSTAT.lm = (PSTAT.lm || 0) + 1;
      const yaw = (rnd() - 0.5) * 0.4;
      L.node.userData.noBake = true;   // its own fold clip / turning sails stay live; the rest of the tile still bakes
      const h = K.hinge(L.node, { at: new THREE.Vector3(x, 0.02, z), yaw, open: 0, size: 0.8 });
      add(h, 'landmark', null, x, z); h.size = 0.95;
      placed.push({ x, z: z + f.oz, rx: f.rx, rz: f.rz });
      const [sx, sz, sr] = L.solid || [0, -1.3, L.solidR || 1.9];
      solids.push([x + Math.cos(yaw) * sx + Math.sin(yaw) * sz, z - Math.sin(yaw) * sx + Math.cos(yaw) * sz, sr]);
      break;
    }
  }
  // ---- hamlets: a BUILT focal cluster by the road (cottage with lit windows + 3-6 yard props around it). Every village
  // tile has 1-2; a third of the other road tiles on open land get one, so the road keeps passing lived-in moments ----
  const hamlet = tile.biome === 'village' ? 1 + (rnd() < 0.5 ? 1 : 0)
    : roads.length && !LMK && !rivers.length && !pond && (tile.biome === 'meadow' || tile.biome === 'fields' || tile.biome === 'orchard') && hashTile(i * 3 + 1, j * 5 + 2, ctx.seed) < 0.38 ? 1 : 0;
  for (let hh = 0; hh < hamlet; hh++) {
    const v = pick('cottage'), f = foot('cottage', v);
    for (let t = 0; t < 60; t++) {
      const x = x0 + 0.5 + rnd() * (S - 1), z = z0 + 0.5 + rnd() * (S - 1) - f.oz, d = distTo(roads, x, z + f.oz);
      if (d > ROAD_HALF + Math.max(f.rx, f.rz) + 2.5 || !clearOf(x, z, f)) continue;
      placeAt('cottage', v, x, z, yawFor('cottage', v));
      const home = [placed[placed.length - 1]], yard = ['fence', 'barrels', 'crates', 'cart', 'bench', 'hens', 'flowerbed', 'well', 'lantern', 'logs'];
      for (let q = yard.length - 1; q > 0; q--) { const w = Math.floor(rnd() * (q + 1)); [yard[q], yard[w]] = [yard[w], yard[q]]; }
      const n = 3 + Math.floor(rnd() * 4);
      for (let q = 0, got = 0; q < yard.length && got < n; q++) if (lib[yard[q]] && tryPlace(yard[q], home, 30)) got++;
      break;
    }
  }
  // ---- a windmill now and then on open farmland / hills ----
  // the coded windmill is only a fallback when the Blender landmarks did not load
  if (!ctx.landmarks?.kinds?.length && (tile.biome === 'fields' || tile.biome === 'hills' || tile.biome === 'meadow') && lib.windmill?.length && hashTile(i, j, ctx.seed) < (tile.biome === 'fields' ? 0.22 : 0.07)) tryPlace('windmill', null, 30);
  // ---- the recipe: big first, then each next piece beside an earlier one ----
  const list = [];
  for (const [kind, lo, hi] of RECIPE[tile.biome] || RECIPE.meadow) { const n = lo + Math.floor(rnd() * (hi - lo + 1)); for (let q = 0; q < n; q++) list.push(kind); }
  for (const kind of list) tryPlace(kind, placed.length && rnd() < 0.75 ? placed.slice() : null);
  // ---- by the water: reeds on the banks; by the roads: a lantern post (practical light) and now and then a signpost ----
  if (rivers.length || pond) {
    const n = 1 + Math.floor(rnd() * 3);
    for (let q = 0, t = 0; q < n && t < 40; t++) {
      const v = pick('reeds'), f = foot('reeds', v), x = x0 + 0.5 + rnd() * (S - 1), z = z0 + 0.5 + rnd() * (S - 1);
      const d = rivers.length ? distTo(rivers, x, z) : 9, dp = pond ? Math.hypot(x - pond.x, z - pond.z) - pond.r : 9;
      const nearW = Math.min(d - RIVER_HALF - BANK, dp - BANK);
      if (nearW < 0.35 || nearW > 1.3 || (roads.length && distTo(roads, x, z) < ROAD_HALF + 0.8)) continue;
      if (placed.some((p) => { const dx = (x - p.x) / (f.rx + p.rx), dz = (z + f.oz - p.z) / (f.rz + p.rz); return dx * dx + dz * dz < 1; })) continue;
      if (x - f.rx < x0 + 0.15 || x + f.rx > x0 + S - 0.15 || z < z0 + 0.4 || z > z0 + S - 0.4) continue;
      placeAt('reeds', v, x, z, (rnd() - 0.5) * 0.4); q++;
    }
  }
  if (roads.length) {
    const nRoad = tile.edges.filter((e) => e === 'p').length, lampP = tile.biome === 'village' ? 0.85 : 0.22, signP = nRoad >= 3 ? 0.45 : nRoad === 1 ? 0.3 : 0;
    for (const [kind, p] of [['lantern', lampP], ['signpost', signP]]) {
      if (rnd() > p) continue;
      for (let t = 0; t < 40; t++) {
        const v = pick(kind), f = foot(kind, v), x = x0 + 0.6 + rnd() * (S - 1.2), z = z0 + 0.6 + rnd() * (S - 1.2), d = distTo(roads, x, z);
        if (d < ROAD_HALF + 0.45 || d > ROAD_HALF + 1.1 || !gr.free(x, z, 0.3)) continue;
        if (placed.some((p2) => { const dx = (x - p2.x) / (f.rx + p2.rx), dz = (z + f.oz - p2.z) / (f.rz + p2.rz); return dx * dx + dz * dz < 1; })) continue;
        placeAt(kind, v, x, z, yawFor(kind, v)); break;
      }
    }
  }
  // fences along the road where it runs across the view (a fence along a road running away from the camera would be
  // seen edge-on): parallel to the road, just off its verge
  if (roads.length && (tile.biome === 'fields' || tile.biome === 'orchard' || tile.biome === 'village' || tile.biome === 'meadow') && rnd() < 0.6) {
    for (const P of roads) for (let t = 0; t < 6; t++) {
      const k = 2 + Math.floor(rnd() * (P.length - 4)), [ax, az] = P[k - 1], [bx, bz] = P[k + 1], L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L;
      if (Math.abs(dz) > 0.3) continue;
      const sd = rnd() < 0.6 ? 1 : -1, nx = -dz * Math.sign(dx), nz = Math.abs(dx);   // normal toward +z
      const x = P[k][0] + nx * sd * (ROAD_HALF + 0.75), z = P[k][1] + nz * sd * (ROAD_HALF + 0.75);
      const v = pick('fence'), f = foot('fence', v);
      if (!clearOf(x, z, f)) continue;
      placeAt('fence', v, x, z, Math.atan2(-dz * Math.sign(dx), Math.abs(dx))); break;
    }
  }
  // the verge: low fillers lining the road (they frame the leading line)
  if (roads.length) {
    const nv = 3 + Math.floor(rnd() * 3), kinds = ['tuft', 'flowers', 'shrub', 'rock', 'bush', 'fence', 'crates', 'flowerbed', 'barrels'];
    for (let q = 0, t = 0; q < nv && t < 30; t++) {
      const P = roads[Math.floor(rnd() * roads.length)], k = 1 + Math.floor(rnd() * (P.length - 2)), [ax, az] = P[k - 1], [bx, bz] = P[k + 1];
      const L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L, sd = rnd() < 0.5 ? -1 : 1;
      const kind = kinds[Math.floor(rnd() * kinds.length)], v = pick(kind), f = foot(kind, v), off = ROAD_HALF + 0.35 + Math.max(f.rz, 0.3) + rnd() * 0.5;
      const x = P[k][0] + nx * sd * off, z = P[k][1] + nz * sd * off - f.oz;
      if (!clearOf(x, z, f)) continue;
      placeAt(kind, v, x, z, yawFor(kind, v)); q++;
    }
  }
  // lamps to world (the lantern head sits at its local y; the hinge stands it at (x, z))
  const water = gr.water, onRoad = gr.onRoad;
  PSTAT.ms.push(performance.now() - tb0); PSTAT.g = (PSTAT.g || []); PSTAT.g.push(tg); if (PSTAT.g.length > 400) PSTAT.g.shift(); if (PSTAT.ms.length > 400) PSTAT.ms.shift();
  return { group, pieces, water, onRoad, solids, decks, chimneys, lamps, flowers,
    dispose() { tex.dispose(); gmat.dispose(); } };
}

/** Nearest point on polylines: [x, z, distance]. */
function nearestOn(polys, x, z) {
  let best = [x, z, Infinity];
  for (const P of polys) for (let k = 1; k < P.length; k++) {
    const [ax, az] = P[k - 1], [bx, bz] = P[k], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz); if (d < best[2]) best = [px, pz, d];
  }
  return best;
}
/** The road's direction at the tile centre (unit [dx, dz]): the polyline segment nearest the centre. */
function roadDir(roads, cx, cz) {
  let best = Infinity, dir = [1, 0];
  for (const P of roads) for (let k = 1; k < P.length; k++) {
    const [ax, az] = P[k - 1], [bx, bz] = P[k], d = Math.hypot((ax + bx) / 2 - cx, (az + bz) / 2 - cz);
    if (d < best) { best = d; const L = Math.hypot(bx - ax, bz - az) || 1; dir = [(bx - ax) / L, (bz - az) / L]; }
  }
  return dir;
}
const LM_RATE = { fields: ['windmill', 0.85], meadow: ['windmill', 0.35], hills: ['tower', 0.85], village: ['tower', 0.3] };
// a landmark needs room: no water, and at most a road along one side (0-1 road edges, or a corner bend)
function roomy(c) { const e = c.tile.edges, p = e.filter((s) => s === 'p').length; return !e.includes('r') && (p === 0 || p === 1 || (p === 2 && !((e[0] === 'p' && e[2] === 'p') || (e[1] === 'p' && e[3] === 'p')))); }
function landmarkRaw(i, j, biome, ctx) {
  const e = LM_RATE[biome]; if (!e || !ctx.landmarks?.kinds?.includes(e[0])) return null;
  return hashTile(i * 7 + 3, j * 13 + 5, (ctx.seed || 7) + 911) < e[1] ? e[0] : null;
}
/** Deterministic landmark choice for a cell; a neighbour with a landmark earlier in scan order wins (never adjacent). */
function landmarkKind(i, j, biome, ctx) {
  const self = ctx.neighbour(i, j); if (self && !roomy(self)) return null;
  const k = landmarkRaw(i, j, biome, ctx); if (!k) return null;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    if (!di && !dj) continue;
    const n = ctx.neighbour(i + di, j + dj); if (!n) continue;
    if ((dj < 0 || (dj === 0 && di < 0)) && landmarkRaw(i + di, j + dj, n.tile.biome, ctx) && roomy(n)) return null;
  }
  return k;
}
function hashTile(i, j, s = 7) { let h = (i * 73856093) ^ (j * 19349663) ^ (s * 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
let _plane = null;
function sharedPlane(THREE, S) { if (!_plane) _plane = new THREE.PlaneGeometry(S, S); return _plane; }

/** Variant library (printed once, stamped many times): kind -> [variant]. */
export function makeVariants(ctx) {
  const { THREE, P2, paper } = ctx, tools = makeTools(ctx), lib = {}, t0 = performance.now(), times = {};
  groundNormal = paper.normalMap ? paper.normalMap.clone() : null;
  if (groundNormal) { groundNormal.wrapS = groundNormal.wrapT = THREE.RepeatWrapping; groundNormal.repeat.set(2, 2); groundNormal.needsUpdate = true; }
  const KINDS = [
    ['oak', makeOak, 6], ['pine', makePine, 7], ['fruit', makeFruitTree, 6], ['poplar', makePoplar, 4],
    ['bush', makeBush, 6], ['shrub', makeShrub, 6], ['hill', makeHill, 5], ['rock', makeRock, 6], ['outcrop', makeOutcrop, 3],
    ['reeds', makeReeds, 4], ['flowers', makeFlowers, 7], ['mushrooms', makeMushrooms, 5], ['logs', makeLogs, 3], ['tuft', makeTuft, 8],
    ['fence', makeFence, 4], ['signpost', makeSignpost, 3], ['well', makeWell, 3], ['haystack', makeHaystack, 4],
    ['lantern', makeLantern, 4], ['scarecrow', makeScarecrow, 3], ['sheep', makeSheep, 5], ['goose', makeGoose, 5],
    ['barrels', makeBarrels, 4], ['crates', makeCrates, 4], ['cart', makeCart, 4], ['bench', makeBench, 3], ['hens', makeHens, 4], ['flowerbed', makeFlowerBed, 5],
    ['cottage', makeCottage, 4], ['windmill', makeWindmill, 2],
  ];
  KINDS.forEach(([kind, fn, n], ki) => {
    const t1 = performance.now();
    lib[kind] = Array.from({ length: n }, (_, k) => {
      const v = fn(tools, P2.rng(7001 + ki * 131 + k * 17), k, THREE);
      v.tpl.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.emissiveMap) m.emissiveIntensity = GLOW; });
      return v;
    });
    times[kind] = Math.round(performance.now() - t1);
  });
  { const t1 = performance.now(); preprintBridges(ctx); times.bridge = Math.round(performance.now() - t1); }
  lib._stats = { ms: Math.round(performance.now() - t0), times };
  if (typeof window !== 'undefined') window.__tilesLib = lib._stats;
  return lib;
}
export { GROUND_PPU };
