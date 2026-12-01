// Pop-up Atlas — the walkable timber bridge (tiles agent; papercraft mechanisms.md section 14: a plank deck between two
// leaning side cards, built open). Construction, all hinge rotation:
//   - two SIDE cards (one per edge of the deck), hinged on the page along the road axis, folding outward; each is the
//     bridge's side elevation: the arch opening over the water cut down to the base, a railing of fat balusters with
//     the gaps cut through (holes), a cap rail; printed timber, braces and nail heads;
//   - the DECK: two chains of plank segments, one from each bank, each segment hinged on the previous; at p = 0 every
//     segment lies flat on the page, at p = 1 they reach the crown (absolute pitch angles ANG). The deck's hinge does
//     not turn (flat = rest = 0); it only drives the chain through userData.follow(p).
// heightAt(x, z) (world) follows the same profile, so the walker's feet sit on the planks.
import { PAL, T, EW, foot } from './kit.js';

const ANG = [0.5, 0.4, 0.3, 0.2, 0.11, 0.03];               // absolute pitch of the 3 segments of each half, bank -> crown
const DECK_HALF = 1.2, RAIL_H = 0.9;
const cache = new Map();                      // prints keyed by the half-span (quantised): shared, never disposed

function profile(hl) {
  const cs = ANG.reduce((s, a) => s + Math.cos(a), 0), l = hl / cs, pts = [[0, 0]];
  let x = 0, y = 0; for (const a of ANG) { x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push([x, y]); }
  return { l, pts, crown: y };               // pts: from the bank end (u = 0) to the middle (u = hl)
}
/** y of the deck top at distance s from the bank end (0..hl); symmetric. */
function yAt(prof, s) {
  const P = prof.pts;
  for (let k = 1; k < P.length; k++) if (s <= P[k][0] + 1e-9) { const t = (s - P[k - 1][0]) / (P[k][0] - P[k - 1][0]); return P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t; }
  return P[P.length - 1][1];
}

function makePrints({ K, P2, paper }, hl, water) {
  const key = hl.toFixed(1) + ':' + water.toFixed(1);
  if (cache.has(key)) return cache.get(key);
  const { shade, rgba } = P2, prof = profile(hl), wood = '#b98450', dark = '#5a3622';
  const top = (u) => yAt(prof, hl - Math.abs(u));          // u in [-hl, hl], 0 = the middle
  // side elevation: an OPEN truss, not a slab. The stringer band runs under the deck line (underside = deck - 0.32),
  // posts come down to the page (the fold line) at the ends, at both banks and a pier in the middle; everything else
  // below the stringer is cut away so the water and the page show under the bridge
  const a = water + 0.15, pw = 0.32, under = (u) => Math.max(0, top(u) - 0.34);
  const posts = [[-hl, -hl + 0.45], [-a - pw, -a], [-0.16, 0.16], [a, a + pw], [hl - 0.45, hl]];
  const pts = [];
  let u = -hl;
  for (const [u0, u1] of posts) {
    for (; u < u0; u += 0.12) pts.push([u, under(u)]);
    pts.push([u0, under(u0)], [u0, 0], [u1, 0], [u1, under(u1)]); u = u1 + 0.12;
  }
  for (let k = 0; k <= 40; k++) { const uu = hl - (2 * hl) * k / 40; pts.push([uu, top(uu) + RAIL_H * Math.min(1, (hl - Math.abs(uu)) / 0.6 + 0.25)]); }
  for (let k = pts.length - 1; k > 0; k--) if (Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]) < 1e-4) pts.splice(k, 1);
  const holes = [];
  const bw = 0.24, gap = 0.36;
  for (let u = -hl + 0.9; u + gap < hl - 0.9; u += bw + gap) {
    const u1 = u + gap, h0 = (x) => top(x) + 0.14, h1 = (x) => top(x) + RAIL_H * Math.min(1, (hl - Math.abs(x)) / 0.6 + 0.25) - 0.2;
    if (h1(u) - h0(u) < 0.25 || h1(u1) - h0(u1) < 0.25) continue;
    holes.push([[u, h0(u)], [u1, h0(u1)], [u1, h1(u1)], [u, h1(u)]]);
  }
  const sidePaint = (P) => {
    const { box } = P;
    P.gradient(shade(wood, 0.1), shade(wood, -0.14), 0.5); P.felt(0.15);
    P.draw((g) => { g.strokeStyle = rgba(shade(wood, -0.4), 0.45); g.lineWidth = 1.6 * P.px; for (let y = 0.15; y < box.y1; y += 0.22) { g.beginPath(); g.moveTo(box.x0, y); g.lineTo(box.x1, y + 0.03); g.stroke(); } });
    // the deck stringer: a darker band just under the walking line
    P.layer((g) => { g.beginPath(); for (let k = 0; k <= 40; k++) { const u = -hl + 2 * hl * k / 40; k ? g.lineTo(u, top(u) + 0.12) : g.moveTo(u, top(u) + 0.12); } for (let k = 40; k >= 0; k--) { const u = -hl + 2 * hl * k / 40; g.lineTo(u, top(u) - 0.24); } g.closePath(); g.fill(); }, dark, { lip: 0.9 });
    // cap rail
    P.layer((g) => { g.beginPath(); for (let k = 0; k <= 40; k++) { const u = -hl + 2 * hl * k / 40, y = top(u) + RAIL_H * Math.min(1, (hl - Math.abs(u)) / 0.6 + 0.25); k ? g.lineTo(u, y + 0.05) : g.moveTo(u, y + 0.05); } for (let k = 40; k >= 0; k--) { const u = -hl + 2 * hl * k / 40, y = top(u) + RAIL_H * Math.min(1, (hl - Math.abs(u)) / 0.6 + 0.25); g.lineTo(u, y - 0.2); } g.closePath(); g.fill(); }, PAL.terra, { lip: 1, rim: 0.25 });
    // bank posts and cross braces in the spandrels (the ornament: an X brace each side)
    P.layer((g) => { for (const [u0, u1] of posts) g.fillRect(u0, 0, u1 - u0, top((u0 + u1) / 2) + 0.1); }, dark, { lip: 0.8 });
    P.draw((g) => { g.fillStyle = rgba(PAL.ink, 0.75); for (let u = -hl + 0.5; u < hl - 0.3; u += 0.6) { g.beginPath(); g.arc(u, top(u) - 0.06, 0.035, 0, 7); g.fill(); } });
    P.draw((g) => { g.fillStyle = rgba(PAL.moss, 0.6); for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * (a + pw * 0.5), 0.12, 0.3, 0.1, 0, 0, 7); g.fill(); } });
    P.innerShade('#2e1608', { alpha: 0.25, blurPx: 8 });
  };
  const side = K.makeCard(pts, { paper, paint: sidePaint, holes, thickness: T, edgeWidth: EW, pxPerUnit: 44, back: 'mirror', seed: 3000 });
  side.userData = {};
  const deckPaint = (P) => {
    const { box, r } = P, n = Math.max(3, Math.round(box.w / 0.3)), pw2 = box.w / n;
    P.fill(shade(wood, -0.5));
    P.layer((g) => { for (let i = 0; i < n; i++) { g.fillStyle = [shade(wood, 0.12), wood, shade(wood, -0.08)][(i * 7) % 3]; g.beginPath(); g.roundRect(box.x0 + i * pw2 + 0.02, box.y0 + 0.04 + (r() - 0.5) * 0.05, pw2 - 0.05, box.h - 0.08, 0.03); g.fill(); } }, wood, { lip: 0.8, depth: 0.6 });
    P.draw((g) => { g.fillStyle = rgba(PAL.ink, 0.7); for (let i = 0; i < n; i++) for (const y of [box.y0 + 0.22, box.y1 - 0.22]) { g.beginPath(); g.arc(box.x0 + (i + 0.5) * pw2, y, 0.03, 0, 7); g.fill(); } g.strokeStyle = rgba(shade(wood, -0.35), 0.4); g.lineWidth = 1.4 * P.px; for (let i = 0; i < n; i++) { const x = box.x0 + (i + 0.3 + r() * 0.4) * pw2; g.beginPath(); g.moveTo(x, box.y0 + 0.3); g.quadraticCurveTo(x + 0.04, (box.y0 + box.y1) / 2, x, box.y1 - 0.3); g.stroke(); } });
  };
  const segPts = [[0, -DECK_HALF + 0.02], [prof.l + 0.04, -DECK_HALF + 0.02], [prof.l + 0.04, DECK_HALF - 0.02], [0, DECK_HALF - 0.02]];
  const seg = K.makeCard(segPts, { paper, paint: deckPaint, thickness: T, edgeWidth: EW, pxPerUnit: 44, back: 'kraft', seed: 3100, folds: ['left'] });
  seg.userData = {};
  const out = { side, seg, prof };
  cache.set(key, out);
  return out;
}

/**
 * Build a bridge centred at (cx, cz) along the unit direction (dx, dz), spanning water of half-width `water` (world).
 * Returns { pieces: [hinge...], deck: { heightAt }, solids: [] } with every hinge already in `group`.
 */
export function buildBridge(ctx, group, { cx, cz, dx, dz, water }) {
  const { THREE, K } = ctx;
  const wq = Math.max(1.5, Math.min(4, Math.ceil(water * 2) / 2)), hl = spanFor(wq);
  const { side, seg, prof } = makePrints(ctx, hl, wq);
  const yaw = Math.atan2(-dz, dx), nx = -dz, nz = dx;          // card X axis = (dx, dz); its face normal = (nx, nz)
  const pieces = [];
  // the two side cards: faces turned inward, so each folds OUTWARD onto the bank / water; a small outward lean
  for (const sd of [1, -1]) {
    const m = side.clone(); m.castShadow = m.receiveShadow = true;
    const h = K.hinge(m, { at: new THREE.Vector3(cx + nx * sd * (DECK_HALF + 0.06), 0.02, cz + nz * sd * (DECK_HALF + 0.06)), yaw: sd > 0 ? yaw + Math.PI : yaw, open: 0, size: 0.6, rest: -0.12 });
    h.size = 0.6; h.x = cx + nx * sd * DECK_HALF; h.z = cz + nz * sd * DECK_HALF; h.swayAmp = 0;
    group.add(h.group); pieces.push(h);
  }
  // the deck: two plank chains from the banks; one hinge drives both (its pivot never turns)
  const deck = new THREE.Group(), joints = [];
  for (const sd of [-1, 1]) {
    const root = new THREE.Group(); root.position.set(sd * hl, sd > 0 ? 0.045 : 0.03, 0); root.rotation.y = sd > 0 ? Math.PI : 0;   // the +u half grows back toward -u
    deck.add(root);
    let frame = root, prev = 0;
    ANG.forEach((a, k) => {
      const j = new THREE.Group(); if (k) j.position.x = prof.l; frame.add(j);
      const m = seg.clone(); m.castShadow = m.receiveShadow = true; m.rotation.x = -Math.PI / 2; j.add(m);
      joints.push([j, a - prev]); prev = a; frame = j;
    });
  }
  deck.userData.follow = (p) => { const e = Math.min(1, Math.max(0, p)); for (const [j, da] of joints) j.rotation.z = da * e; };
  deck.userData.follow(0);
  const dh = K.hinge(deck, { at: new THREE.Vector3(cx, 0, cz), yaw, open: 0, size: 0.55, flat: 0, rest: 0 });
  dh.size = 0.55; dh.x = cx; dh.z = cz; dh.swayAmp = 0;
  group.add(dh.group); pieces.push(dh);
  const heightAt = (x, z) => {
    const ux = x - cx, uz = z - cz, u = ux * dx + uz * dz, v = ux * nx + uz * nz;
    if (Math.abs(v) > DECK_HALF - 0.05 || Math.abs(u) > hl) return null;
    return yAt(prof, hl - Math.abs(u)) + T * 0.5 + 0.02;
  };
  return { pieces, deck: { heightAt }, hl, crown: prof.crown };
}
const spanFor = (wq) => Math.max(3.2, Math.min(4.9, wq + 1.4));
/** Print the bridge cards for every quantised water width up front (no print stalls while streaming). */
export function preprintBridges(ctx) { for (let wq = 1.5; wq <= 4; wq += 0.5) makePrints(ctx, spanFor(wq), wq); }
export { DECK_HALF };
void foot; void PAL;
