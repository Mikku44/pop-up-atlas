// Pop-up Atlas — the endless page: WFC cells -> built tiles -> hinges up ahead, folded flat behind (lead).
//
// Every tile within GEN_R cells is collapsed (WFC), within BUILD_R built (ground printed, pieces lying flat), within
// UP_R metres of the walker and not BEHIND him raised. "Behind" = more than BEHIND metres back along the way he has
// been walking (smoothed); hysteresis keeps a tile from flickering on the line. Far tiles are disposed once flat.
// Building is budgeted per frame (live); capture steps build everything at once (deterministic).
import { InfiniteWFC, cellRng } from './wfc.js';
import { S, tileCenter, tileOf } from './layout.js';
import { buildTile, makeVariants } from './tiles.js';
import { MOTION, pieceDelay, tileDelay, makeSpring } from './motion.js';
import { bakeTile as bake0, unbakeTile as unbake0 } from './bake.js';
import { createChunks } from './chunks.js';
import { buildAtlas } from './atlas.js';

const Q_ATLAS = typeof location === 'undefined' || !new URLSearchParams(location.search).has('noatlas');
export function createStream({ THREE, P2, K, paper, scene, seed = 7, sound = null, onTile = null, landmarks = null }) {
  const wfc = new InfiniteWFC({ seed });
  const chunks = createChunks(scene);
  const bakeTile = (rec, sc) => { const g = bake0(rec, sc, atlas); if (g) chunks.baked(rec); return g; };
  const unbakeTile = (rec) => { if (rec.baked) chunks.left(rec); unbake0(rec); };
  const tiles = new Map();                                  // key -> { cell, t: built tile, up, state }
  const ctx = { THREE, P2, K, paper, S, seed, scene, rng: (i, j, salt = 0) => cellRng(seed, i, j, salt), neighbour: (i, j) => wfc.get(i, j), landmarks };
  const lib = makeVariants(ctx);
  ctx.variants = (kind, rnd) => { const L = lib[kind]; if (!L) throw new Error('no variants for ' + kind); return L[Math.floor(rnd() * L.length) % L.length]; };
  ctx.lib = lib;
  const atlas = Q_ATLAS ? buildAtlas({ K, paper, lib }) : null;   // ?noatlas turns it off (A/B)
  ctx.atlas = atlas;
  const P = { GEN_R: 6.5, BUILD_R: 5.2, DROP_R: 6.4, buildMs: 5, swayR: 0 };   // swayR 0: sway runs in the shader, everything settled bakes
  const travel = new THREE.Vector2(0, -1), tv = new THREE.Vector2(0, -1); let moving = 0;
  let time = 0;

  function build(cell) {
    const t = buildTile(cell, ctx);
    t.group.traverse((o) => { if (o.isMesh && o.castShadow) o.layers.enable(1); });   // live casters: seen by the shadow camera (layer 1)
    scene.add(t.group);
    t.pieces.forEach((h, k) => {
      // the choreography's spring (motion.js) replaces the hinge's default one: same size, its own feel
      const sp = makeSpring(h.size ?? 0.4, (cell.i * 31 + cell.j * 17 + k) >>> 0);
      if (sp) h.spring = sp;
      h.reset(0);
      h.onStart = (hh) => sound?.flap({ size: hh.size ?? 0.4, up: hh.open === 1, key: `${cell.i},${cell.j}`, x: hh.x, z: hh.z });
    });
    const rec = { cell, t, up: false, key: `${cell.i},${cell.j}` };
    tiles.set(rec.key, rec); onTile?.(rec, 'built');
    return rec;
  }
  function setUp(rec, up, delay) {
    if (rec.up === up) return; rec.up = up; unbakeTile(rec); rec.calm = 0;
    for (const h of rec.t.pieces) h.ducked = false;
    // inside a tile: the piece lying on top of the flat stack (nearest the camera) rises first; folding is the reverse
    const n = rec.t.pieces.length;
    rec.t.pieces.forEach((h, k) => {
      const ord = h.order ?? k / Math.max(1, n);
      h.set(up ? 1 : 0, delay + pieceDelay(h, up, ord, n));
    });
  }
  /** One update: hero at (x, z); dt for the travel smoothing; budget false = build everything now (captures). */
  function update(x, z, dt, vx = 0, vz = 0, budget = true) {
    time += dt;
    const sp = Math.hypot(vx, vz);
    // the smoothed travel vector stays un-normalised (a reversal passes through zero and turns it round); travel is its unit copy
    if (sp > 0.5) { const a = 1 - Math.exp(-dt / 0.6); tv.x += (vx / sp - tv.x) * a; tv.y += (vz / sp - tv.y) * a; if (tv.length() > 0.05) travel.copy(tv).normalize(); moving = Math.min(1, moving + dt * 2); }
    else moving = Math.max(0, moving - dt * 0.25);
    MOTION.travel = travel; MOTION.time = time; MOTION.hero = { x, z };   // motion.js reads these (no capture-hook dependency)
    const [ti, tj] = tileOf(x, z), ci = x / S, cj = z / S;
    wfc.ensure(ci, cj, P.GEN_R);
    // build: nearest first, within the budget
    const want = [];
    for (let i = ti - Math.ceil(P.BUILD_R); i <= ti + Math.ceil(P.BUILD_R); i++) for (let j = tj - Math.ceil(P.BUILD_R); j <= tj + Math.ceil(P.BUILD_R); j++) {
      const d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj); if (d > P.BUILD_R || tiles.has(`${i},${j}`)) continue;
      want.push([d, i, j]);
    }
    want.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now();
    for (const [, i, j] of want) { if (budget && performance.now() - t0 > P.buildMs) break; build(wfc.get(i, j)); }
    // raise / fold
    for (const rec of tiles.values()) {
      const [cx, cz] = tileCenter(rec.cell.i, rec.cell.j), dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz);
      const back = -(dx * travel.x + dz * travel.y);       // metres behind him along his way
      const lim = MOTION.behind + (rec.up ? 0 : MOTION.hysteresis);
      const up = (MOTION.upFor ? MOTION.upFor(dx, dz, rec.up) : d < MOTION.upRadius + (rec.up ? 3 : 0)) && !(moving > 0.5 && back > lim);
      if (up !== rec.up) setUp(rec, up, tileDelay(d, up));
    }
    // bake settled tiles (one mesh per material); near the walker tiles stay live so their foliage sways
    let baked = 0;
    for (const rec of tiles.values()) {
      if (rec.baked) { if (P.swayR && rec.up && Math.hypot((rec.cell.i + 0.5) * S - x, (rec.cell.j + 0.5) * S - z) < P.swayR - 2) unbakeTile(rec); continue; }
      const settled = rec.t.pieces.every((h) => !h.pending && h.spring.atRest !== false && (h.p <= 0.001 || h.p >= 0.999));
      rec.calm = settled ? (rec.calm || 0) + dt : 0;
      const near = rec.up && P.swayR && Math.hypot((rec.cell.i + 0.5) * S - x, (rec.cell.j + 0.5) * S - z) < P.swayR;
      if (settled && !near && (rec.calm > 0.25 || !budget) && (baked < 3 || !budget)) { if (rec.t.pieces.length) { for (const h of rec.t.pieces) { h.sway = 0; h.update(0); } bakeTile(rec, scene); } baked++; }
    }
    duckStep(dt, x, z);
    chunks.update(dt, true);   // always paced (captures too): only which meshes draw differs, never the image
    // dispose far, flat, settled tiles
    for (const [key, rec] of tiles) {
      const d = Math.hypot(rec.cell.i + 0.5 - ci, rec.cell.j + 0.5 - cj);
      if (d > P.DROP_R && !rec.up && rec.t.pieces.every((h) => h.p <= 0.001 && !h.pending)) { unbakeTile(rec); scene.remove(rec.t.group); rec.t.dispose(); tiles.delete(key); onTile?.(rec, 'dropped'); }
    }
  }
  function step(dt, swayFn) {
    for (const rec of tiles.values()) for (const h of rec.t.pieces) {
      if (rec.baked && !rec.live.includes(h)) continue;
      h.update(dt);
      if (h.swayAmp) h.sway = swayFn(h.x, h.z) * h.swayAmp;
    }
  }
  // ---- occlusion duck: a piece standing between the camera and the walker, tall enough to hide him, folds flat
  // (paper pressed down by the page turning past it, never a fade) and springs back once he is clear of it ----
  const view = { x: 0, z: 1, slope: Math.tan(54 * Math.PI / 180) };   // page direction from him to the camera; rise per metre
  let duckT = 0; const _box = new THREE.Box3();
  function setView(cx, cz, hx, hz, pitchDeg) { const l = Math.hypot(cx - hx, cz - hz) || 1; view.x = (cx - hx) / l; view.z = (cz - hz) / l; view.slope = Math.tan(pitchDeg * Math.PI / 180); }
  function duckStep(dt, x, z) {
    duckT -= dt; if (duckT > 0) return; duckT = 0.1;
    for (const rec of tiles.values()) {
      if (!rec.up) continue;
      const cx = (rec.cell.i + 0.5) * S - x, cz = (rec.cell.j + 0.5) * S - z;
      if (Math.hypot(cx, cz) > 22 || cx * view.x + cz * view.z < -8) continue;
      for (const h of rec.t.pieces) {
        if (h.size == null && !h.x) continue;
        if (h._hh == null) { if (h.p < 0.95) continue; _box.setFromObject(h.group); h._hh = _box.max.y; h._hw = Math.max(_box.max.x - _box.min.x, _box.max.z - _box.min.z) * 0.5; }
        const px = h.x - x, pz = h.z - z, t = px * view.x + pz * view.z, lat = Math.abs(px * view.z - pz * view.x);
        const need = 2.0 + view.slope * t;                         // the sightline to his chest at distance t toward the lens
        const hide = t > 0.4 && t < 14 && lat < h._hw * 0.75 + 0.9 && h._hh > need;
        const clear = !(t > 0.1 && t < 14.5 && lat < h._hw * 0.75 + 1.4 && h._hh > need - 0.6);
        if (hide && !h.ducked) { unbakeTile(rec); rec.calm = 0; h.ducked = true; h.set(0, 0); }
        else if (h.ducked && clear) { unbakeTile(rec); rec.calm = 0; h.ducked = false; h.set(1, 0.15); }
      }
    }
  }

  /** Walk queries (world). */
  function tileAt(x, z) { const [i, j] = tileOf(x, z); return tiles.get(`${i},${j}`) || null; }
  function deckY(x, z) { const r = tileAt(x, z); if (!r) return null; let y = null; for (const d of r.t.decks) { const h = d.heightAt(x, z); if (h != null && (y == null || h > y)) y = h; } return y; }
  const extra = [];                                       // solids outside tiles (area banners)
  const solid = (x, z, r) => extra.push([x, z, r]);
  function blocked(x, z, r = 0.5) {
    const rec = tileAt(x, z); if (!rec) return true;      // the world is not built there yet
    for (const [sx, sz, sr] of extra) if (Math.hypot(x - sx, z - sz) < sr + r) return true;
    if (rec.t.water(x, z) && deckY(x, z) == null) return true;
    const [ti, tj] = tileOf(x, z);
    for (let i = ti - 1; i <= ti + 1; i++) for (let j = tj - 1; j <= tj + 1; j++) {
      const q = tiles.get(`${i},${j}`); if (!q || !q.up) continue;
      for (const [sx, sz, sr] of q.t.solids) if (Math.hypot(x - sx, z - sz) < sr + r) return true;
    }
    return false;
  }
  function reset() {
    for (const rec of tiles.values()) { unbakeTile(rec); scene.remove(rec.t.group); rec.t.dispose(); }
    chunks.reset(); tiles.clear(); wfc.reset(); extra.length = 0; travel.set(0, -1); tv.set(0, -1); moving = 0; time = 0;
  }
  function stats() {
    let pieces = 0, up = 0, moving = 0, baked = 0;
    for (const rec of tiles.values()) { pieces += rec.t.pieces.length; if (rec.up) up++; if (rec.baked) baked++; for (const h of rec.t.pieces) if (h.p > 0.01 && h.p < 0.99) moving++; }
    return { tiles: tiles.size, up, baked, pieces, movingHinges: moving, wfc: wfc.verify() };
  }
  return { wfc, tiles, update, step, setView, solid, blocked, deckY, tileAt, reset, stats, P, ctx, travel, atlas };
}
