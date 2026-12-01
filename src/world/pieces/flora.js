// Pop-up Atlas — flora and landforms (tiles agent): the lantern-lit storybook atlas's own trees, shrubs, hill sails,
// rocks, reeds and ground cover. Every kind = makeX(tools, r, k) -> variant { tpl, rig?, h, w, solidR, ... }, printed once.
// Recipes: papercraft skill procedural-art.md section 3 (layered collage: 2-tone sheet + felt, cut layers with lip and
// short shadow, contrasting accents, one ornament, inner shade); silhouettes chunky, flat feet, hand-cut wobble.
import { PAL, rigCross, foot } from './kit.js';

const lerp = (a, b, t) => a + (b - a) * t;
/** fillLeaf's almond added to a Path2D (one fill = one layer for many leaves). */
export function leafPath(p, x, y, L, a, wf = 0.3) {
  const c = Math.cos(a), s = Math.sin(a), w = L * wf, tx = x + c * L, ty = y + s * L;
  p.moveTo(x, y);
  p.bezierCurveTo(x + c * L * 0.22 - s * w, y + s * L * 0.22 + c * w, x + c * L * 0.68 - s * w * 0.9, y + s * L * 0.68 + c * w * 0.9, tx, ty);
  p.bezierCurveTo(x + c * L * 0.68 + s * w * 0.9, y + s * L * 0.68 - c * w * 0.9, x + c * L * 0.22 + s * w, y + s * L * 0.22 - c * w, x, y);
  p.closePath();
}

// ---- broadleaf (crossed): a crown sheet, a glued paler inner panel, the branch tree, fat almond leaves in two
// contrasting accents at every twig tip and spread to the rim, an ornament (acorn-cream dots / fruit) ------------------
function paintCrown(P2, { leaf, inner, acc, trunk, fruit = null, fruitN = 0, leaves = 20, trunkTop = 0.3, dots = null }) {
  const { shade, mix, fillLimb, limbPoint, fillLeaf, rgba } = P2;
  return (P) => {
    const { box, r } = P, cy0 = box.y0 + box.h * trunkTop, cx = (box.x0 + box.x1) / 2, rx = box.w / 2, ry = (box.y1 - cy0) / 2, cy = cy0 + ry;
    const T = box.w * 0.14;
    P.gradient(shade(leaf, 0.18), shade(leaf, -0.2), 0.6); P.felt(0.15);
    // a paler inner panel (cut layer with an even pale edge): the big-piece read "outer band round a lighter panel"
    P.layer(P2.shape.radial(r, { cx: cx - rx * 0.04, cy: cy + ry * 0.05, rx: rx * 0.72, ry: ry * 0.7, lobes: 6, depth: 0.12 }), inner, { rim: 0.25, lip: 0.8, shadow: 0.8 });
    const tips = [], sx = cx + (r() - 0.5) * T * 0.3, sy = cy0 + ry * 0.3;
    P.layer((g) => {
      fillLimb(g, cx, box.y0 - box.h * 0.03, cx, (box.y0 + sy) / 2, sx, sy, T, T * 0.55);
      const n = 5;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1) - 0.5, a = t * 2.1 + (r() - 0.5) * 0.25, len = 0.72 + r() * 0.12;
        const ex = sx + Math.sin(a) * rx * len, ey = sy + Math.cos(a) * (cy + ry * 0.66 - sy) * len, mx = sx + (ex - sx) * 0.3, my = sy + (ey - sy) * 0.72;
        fillLimb(g, sx, sy, mx, my, ex, ey, T * 0.38, T * 0.11);
        const ea = Math.atan2(ey - my, ex - mx); tips.push([ex, ey, ea]);
        for (const f of [0.5 + r() * 0.1]) {
          const [bx, by] = limbPoint(sx, sy, mx, my, ex, ey, f), sd = a >= 0 ? 1 : -1, ta = ea + sd * (0.8 + r() * 0.2), tl = Math.min(rx, ry) * 0.3;
          const kx = bx + Math.cos(ta) * tl, ky = by + Math.sin(ta) * tl;
          fillLimb(g, bx, by, (bx + kx) / 2, (by + ky) / 2, kx, ky, T * 0.16, T * 0.07); tips.push([kx, ky, ta]);
        }
      }
    }, trunk, { lip: 0.8 });
    const Lb = box.w * 0.15, placed = [];
    for (const [x, y, a] of tips) placed.push({ x, y, a: a + (r() - 0.5) * 0.4, L: Lb * (0.9 + r() * 0.25) });
    for (let guard = 0; placed.length < leaves && guard < 900; guard++) {
      const ang = r() * Math.PI * 2, rr = Math.sqrt(r()) * 0.86, x = cx + Math.cos(ang) * rx * rr, y = cy + Math.sin(ang) * ry * rr;
      if (Math.abs(x - cx) < T * 0.7 && y < sy + ry * 0.15) continue;
      if (placed.some((q) => Math.hypot(q.x + Math.cos(q.a) * q.L * 0.5 - x, q.y + Math.sin(q.a) * q.L * 0.5 - y) < Lb * 0.95)) continue;
      const a = Math.atan2(y - sy, x - sx) + (r() - 0.5) * 1.3;
      placed.push({ x: x - Math.cos(a) * Lb * 0.5, y: y - Math.sin(a) * Lb * 0.5, a, L: Lb * (0.85 + r() * 0.3) });
    }
    const tones = [acc[0], acc[1], shade(leaf, -0.48)], toneOf = (k) => (k % 10 < 5 ? 0 : k % 10 < 8 ? 1 : 2);
    P.layer((g) => { placed.forEach((q, i) => { g.fillStyle = tones[toneOf(i)]; fillLeaf(g, q.x, q.y, q.L, q.a); }); }, acc[0], { lip: 0.65, depth: 0.85 });
    P.draw((g) => {
      g.lineWidth = Lb * 0.04; g.lineCap = 'round';
      placed.forEach((q, i) => { const c = Math.cos(q.a), s = Math.sin(q.a); g.strokeStyle = rgba(shade(tones[toneOf(i)], -0.35), 0.45); g.beginPath(); g.moveTo(q.x + c * q.L * 0.18, q.y + s * q.L * 0.18); g.lineTo(q.x + c * q.L * 0.8, q.y + s * q.L * 0.8); g.stroke(); });
    });
    if (fruit && fruitN) P.layer((g) => {
      for (let i = 0; i < fruitN; i++) {
        const q = placed[(i * 7 + 3) % placed.length], rad = box.w * (0.04 + r() * 0.012), x = q.x + Math.cos(q.a + 1.6) * Lb * 0.35, y = q.y + Math.sin(q.a + 1.6) * Lb * 0.35;
        g.fillStyle = i % 4 === 3 ? fruit[1] : fruit[0]; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      }
    }, fruit[0], { lip: 0.9, depth: 0.7 });
    if (dots) P.draw((g) => { g.fillStyle = rgba(dots, 0.85); for (let i = 0; i < 9; i++) { const q = placed[(i * 5 + 1) % placed.length]; g.beginPath(); g.arc(q.x + (r() - 0.5) * Lb * 0.8, q.y + (r() - 0.5) * Lb * 0.8, box.w * 0.014, 0, 7); g.fill(); } });
    P.innerShade(shade(leaf, -0.6), { alpha: 0.42, blurPx: 12 });
  };
}

const OAK_SETS = [
  { leaf: PAL.terra, inner: '#d9824a', acc: [PAL.gold, '#7a3a22'], dots: PAL.cream },
  { leaf: PAL.ochre, inner: '#e6b060', acc: [PAL.red, '#6f7a45'], dots: PAL.cream },
  { leaf: '#b5532f', inner: '#cf7442', acc: ['#e8b864', '#5f6e44'], dots: '#f3e4c4' },
  { leaf: PAL.gold, inner: '#efca7c', acc: [PAL.terra, '#7a6a35'], dots: PAL.red },
  { leaf: '#8c9a62', inner: '#a8b27a', acc: [PAL.gold, PAL.terra], dots: PAL.cream },
];
export function makeOak({ cross, P2 }, r, k) {
  const s = OAK_SETS[k % OAK_SETS.length], w = lerp(4.8, 5.8, r()), h = lerp(7.4, 8.8, r()), ry = (h * 0.7) / 2;
  const pts = foot(P2.roughen(P2.shape.radial(r, { cy: h - ry, rx: w / 2, ry, lobes: 6 + (k % 3), depth: 0.13, stalk: { w: w * 0.15, base: 0 } }), r));
  const tpl = cross(pts, paintCrown(P2, { ...s, trunk: PAL.bark, leaves: 20 + (k % 3) * 2 }), { seed: 300 + k, pxPerUnit: 38 });
  return { tpl, rig: rigCross(90), h, w, solidR: w * 0.17, cross: true };
}
const FRUIT_SETS = [
  { leaf: PAL.sage, inner: '#a3ae7c', acc: ['#55704f', '#c9b46a'], fruit: [PAL.terra, PAL.gold], lobes: 7, ar: 1.0 },
  { leaf: '#c98a3a', inner: '#e6b464', acc: ['#7a3a22', '#f3e4c4'], fruit: ['#a8452a', PAL.cream], lobes: 6, ar: 1.25 },   // crab apple, autumn leaf
  { leaf: '#8c9a62', inner: '#b3b884', acc: [PAL.moss, '#d9a65a'], fruit: [PAL.gold, PAL.terra], lobes: 9, ar: 0.85 },     // pear, wide
  { leaf: '#6f8a5e', inner: '#c9c08a', acc: ['#f0dcc8', '#47603f'], fruit: ['#e8b0a0', PAL.cream], lobes: 8, ar: 1.15 },  // late blossom
  { leaf: PAL.gold, inner: '#efd08c', acc: ['#55704f', PAL.red], fruit: [PAL.red, PAL.rust], lobes: 6, ar: 1.05 },        // golden quince
  { leaf: '#5f7a55', inner: '#8fa274', acc: [PAL.gold, '#c9643a'], fruit: [PAL.ochre, PAL.cream], lobes: 7, ar: 1.35 },   // tall plum
];
export function makeFruitTree({ cross, P2 }, r, k) {
  const s = FRUIT_SETS[k % FRUIT_SETS.length], w = lerp(3.8, 4.9, r()) / Math.sqrt(s.ar), h = lerp(5.2, 6.6, r()) * Math.sqrt(s.ar) * 0.95, ry = (h * 0.68) / 2;
  const pts = foot(P2.roughen(P2.shape.radial(r, { cy: h - ry, rx: w / 2, ry, lobes: s.lobes, depth: 0.08 + (k % 3) * 0.04, stalk: { w: w * 0.15, base: 0 } }), r));
  const tpl = cross(pts, paintCrown(P2, { ...s, trunk: k % 2 ? '#5e3a24' : PAL.bark, leaves: 16 + (k % 4) * 2, fruitN: 9 + (k % 3) * 3, trunkTop: 0.3 + (k % 3) * 0.03 }), { seed: 400 + k, pxPerUnit: 40 });
  return { tpl, rig: rigCross(90), h, w, solidR: w * 0.17, cross: true };
}
const POPLAR_SETS = [
  { leaf: PAL.gold, inner: '#efca7c', acc: [PAL.terra, '#6f7a45'], dots: PAL.cream },
  { leaf: PAL.ochre, inner: '#e8b864', acc: [PAL.red, '#55704f'], dots: PAL.cream },
  { leaf: '#c98a3a', inner: '#e0b060', acc: ['#f3e4c4', '#7a3a22'], dots: PAL.gold },
  { leaf: '#7f9468', inner: '#a8b27a', acc: [PAL.gold, PAL.rust], dots: PAL.cream },
];
export function makePoplar({ cross, P2 }, r, k) {
  // a tall, full columnar crown (8-10 lobes on a long oval) with the same layered collage as the broadleaf: a paler
  // inner panel, the branch tree, fat leaves in two contrasting accents (not a single pointed ellipse)
  const s = POPLAR_SETS[k % POPLAR_SETS.length], w = lerp(3.2, 3.8, r()), h = lerp(7.6, 8.8, r()), ry = (h * 0.78) / 2;
  const pts = foot(P2.roughen(P2.shape.radial(r, { cy: h - ry, rx: w / 2, ry, lobes: 9, depth: 0.12, stalk: { w: w * 0.17, base: 0 } }), r));
  const tpl = cross(pts, paintCrown(P2, { ...s, trunk: PAL.bark, leaves: 22, trunkTop: 0.22 }), { seed: 500 + k, pxPerUnit: 38 });
  return { tpl, rig: rigCross(90), h, w, solidR: 0.7, cross: true };
}
// ---- pine (crossed): 4-5 scalloped tiers laid from the bottom up, needle dashes, gold cones (ornament) ---------------
export function makePine({ cross, P2 }, r, k) {
  const { shade, mix, fillLeaf, rgba } = P2;
  const c = ['#55704f', '#3f6a5e', '#6a7a42', '#48623f', '#5f7a55', '#35584a', '#7a8a4a'][k % 7], h = lerp(6.4, 10, ((k * 0.37) % 1) * 0.7 + r() * 0.3), w = h * lerp(0.42, 0.56, r()), nt = 4 + (k % 3);
  const tiers = [];
  for (let t = 0; t < nt; t++) { const yb = h * (0.14 + 0.7 * t / nt), hw = (w / 2) * (1 - t / nt * 0.62) * (0.95 + r() * 0.1), top = t === nt - 1 ? h : h * (0.14 + 0.7 * (t + 1) / nt) + h * 0.12; tiers.push({ yb, hw, top }); }
  const tierPath = (g, { yb, hw, top }, grow = 0) => {
    const n = Math.max(3, Math.round(hw * 2 / 0.75)), sw = hw * 2 / n, dep = Math.min(sw * 0.32, 0.25);
    g.beginPath(); g.moveTo(-hw - grow, yb + dep);
    for (let i = 0; i < n; i++) { const x0 = -hw + i * sw; g.quadraticCurveTo(x0 + sw / 2, yb - dep * 1.4, x0 + sw, yb + dep); }
    g.quadraticCurveTo(hw * 0.3, (yb + top) / 2 + 0.2, 0, top); g.quadraticCurveTo(-hw * 0.3, (yb + top) / 2 + 0.2, -hw - grow, yb + dep); g.closePath(); g.fill();
  };
  const pts = foot(P2.roughen(P2.fromDrawing((g) => { g.fillRect(-w * 0.07, 0, w * 0.14, h * 0.2); for (const t of tiers) tierPath(g, t); }, { w: w * 1.08, h: h * 1.03, res: 28 }), r));
  const paint = (P) => {
    const { box, r: q } = P, pale = mix(c, '#f2e6a8', 0.7), dark = shade(c, -0.5), tones = [shade(c, 0.06), mix(c, '#c9c27a', 0.3)];
    P.fill(shade(c, -0.2)); P.felt(0.15);
    P.layer((g) => g.fillRect(-w * 0.08, -0.1, w * 0.16, h * 0.24), '#6b3f26', { lip: 0.6 });
    tiers.forEach((t, i) => {
      P.layer((g) => tierPath(g, t), tones[i % 2], { rim: 0.25, lip: 0.7, depth: 1 });
      P.draw((g) => {
        const nh = (Math.min(t.top, box.y1) - t.yb) * 0.5;
        for (const [col, m] of [[pale, 6], [dark, 4]]) { g.fillStyle = col; for (let j = 0; j < m; j++) { const u = (q() - 0.5) * 1.5, x = u * t.hw * 0.8, y = t.yb + 0.35 + q() * nh * 0.7; fillLeaf(g, x, y, nh * (0.3 + q() * 0.14), -Math.PI / 2 + u * 0.55, 0.16); } }
      });
    });
    P.layer((g) => { for (let j = 0; j < 5; j++) { const t = tiers[j % tiers.length], x = (q() - 0.5) * t.hw * 1.2, y = t.yb + 0.25 + q() * 0.4; g.beginPath(); g.ellipse(x, y, 0.13, 0.2, 0, 0, 7); g.fill(); } }, PAL.ochre, { lip: 0.9, depth: 0.6 });
    P.innerShade(shade(c, -0.6), { alpha: 0.32, blurPx: 10 });
    void rgba;
  };
  const tpl = cross(pts, paint, { seed: 600 + k, pxPerUnit: 36 });
  return { tpl, rig: rigCross(90), h, w, solidR: w * 0.2, cross: true };
}

// ---- shrubs (layered cards): a darker back body card + a lighter front card with the motifs ---------------------------
function bushPaint(P2, { body, inner, flower, berry, stem, grass = '#6f7f4a', front }) {
  const { shade, mix, fillLeaf, motif } = P2;
  return (P) => {
    const { box, r, U } = P, cx = (box.x0 + box.x1) / 2;
    P.gradient(shade(body, 0.12), shade(body, -0.14), 0.4); P.felt(0.15);
    if (!front) { P.layer(P2.shape.mound(r, { w: box.w * 0.8, h: box.h * 0.82, lobes: 5, depth: 0.14 }).map(([x, y]) => [x + cx + box.w * 0.08, y + box.y0]), shade(body, 0.1), { lip: 0.6, shadow: 0.8 }); P.innerShade(shade(body, -0.6), { alpha: 0.32, blurPx: 9 }); return; }
    const m = P2.shape.mound(r, { w: box.w * 0.72, h: box.h * 0.7, lobes: 5, depth: 0.12 }).map(([x, y]) => [x + cx, y + box.y0]);
    P.layer(m, inner, { rim: 0.25, lip: 0.8 });
    const n = 3, tipsXY = [];
    P.layer((g) => {
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n - 0.5, len = box.h * 0.55 * (0.85 + r() * 0.2), ang = -t * 1.0 + (r() - 0.5) * 0.15, x = cx + t * box.w * 0.2; motif.sprig(g, x, box.y0 + box.h * 0.04, len, ang, stem, r); tipsXY.push([x - Math.sin(ang) * len, box.y0 + box.h * 0.04 + Math.cos(ang) * len]); }
      g.fillStyle = berry; for (const [x, y] of tipsXY) motif.berries(g, x, y, U * 0.045, berry, r);
    }, stem, { lip: 0.6, shade: 0.4, depth: 0.67 });
    if (flower) {
      const nf = Math.max(2, Math.round(box.w / U * 1.1)), fl = Array.from({ length: nf }, (_, i) => [cx + box.w * 0.74 * ((i + 0.5) / nf - 0.5) + (r() - 0.5) * U * 0.1, box.y0 + box.h * (0.4 + r() * 0.35), U * (0.11 + r() * 0.03)]);
      P.layer((g) => { for (const [x, y, rad] of fl) motif.flower(g, x, y, rad, flower, null); }, flower, { lip: 0.6, depth: 0.75 });
      P.draw((g) => { for (const [x, y, rad] of fl) { g.fillStyle = PAL.ochre; g.beginPath(); g.arc(x, y, rad * 0.3, 0, 7); g.fill(); } });
    }
    P.layer((g) => { for (const [col, m, sp] of [[shade(grass, -0.1), 5, 1.0], [shade(grass, 0.16), 3, 0.7]]) { g.fillStyle = col; for (let i = 0; i < m; i++) { const u = (i + 0.5) / m - 0.5; fillLeaf(g, cx + u * box.w * 0.8 * sp, box.y0 - box.h * 0.04, box.h * (0.26 + r() * 0.1), Math.PI / 2 - u * 1.2 + (r() - 0.5) * 0.25, 0.18); } } }, grass, { lip: 0.7, depth: 0.75 });
    P.innerShade(shade(body, -0.6), { alpha: 0.3, blurPx: 9 });
    void mix;
  };
}
const BUSH_SETS = [
  { body: PAL.moss, inner: '#8fa274', flower: PAL.cream, berry: PAL.terra, stem: '#3f5236' },
  { body: '#5f7a55', inner: '#a2ae7c', flower: '#f0d08a', berry: PAL.red, stem: '#3f5236' },
  { body: PAL.sage, inner: '#b8bd8c', flower: null, berry: PAL.terra, stem: '#4a5e3e' },
  { body: '#4d6848', inner: '#7f9468', flower: PAL.cream, berry: PAL.gold, stem: '#2f4029' },
  { body: '#6c8458', inner: '#a9b47f', flower: '#e8a06a', berry: PAL.cream, stem: '#3f5236' },
];
const SHRUB_SETS = [
  { body: PAL.rust, inner: '#e0a05a', flower: null, berry: PAL.cream, stem: '#6b3a22', grass: '#7d8a4f' },
  { body: PAL.terra, inner: PAL.gold, flower: PAL.cream, berry: '#7a2e1c', stem: '#6b3a22', grass: '#7d8a4f' },
  { body: '#9c4a2c', inner: '#d99a46', flower: null, berry: PAL.gold, stem: '#5a2e1a', grass: '#6f7f4a' },
  { body: PAL.ochre, inner: '#efcd86', flower: PAL.terra, berry: PAL.red, stem: '#7a4a24', grass: '#6f7f4a' },
  { body: '#b9683a', inner: '#e8bf7a', flower: PAL.cream, berry: '#55704f', stem: '#6b3a22', grass: '#7d8a4f' },
];
function layeredBush({ card, P2, K }, r, k, set, wr, hr, seedBase) {
  const s = set[k % set.length], w = lerp(wr[0], wr[1], r()), h = w * lerp(hr[0], hr[1], r());
  const back = foot(P2.roughen(P2.shape.mound(r, { w: w * 1.08, h: h * 1.12, lobes: 6, depth: 0.16 }), r));
  const front = foot(P2.roughen(P2.shape.mound(r, { w: w * 0.92, h: h * 0.86, lobes: 5, depth: 0.15 }), r));
  void K;
  const a = card(back, bushPaint(P2, { ...s, front: false }), { seed: seedBase + k, pxPerUnit: 44 });
  const b = card(front, bushPaint(P2, { ...s, front: true }), { seed: seedBase + 50 + k, pxPerUnit: 44 });
  a.position.x = (r() - 0.5) * w * 0.12;
  b.position.z = 0.32;
  return { a, b, w, h };
}
export function makeBush(tools, r, k, THREE) {
  const { a, b, w, h } = layeredBush(tools, r, k, BUSH_SETS, [2.8, 3.8], [0.55, 0.7], 700);
  const tpl = new THREE.Group(); tpl.add(a, b);
  return { tpl, h, w, solidR: w * 0.2 };
}
export function makeShrub(tools, r, k, THREE) {
  const { a, b, w, h } = layeredBush(tools, r, k, SHRUB_SETS, [2.6, 3.6], [0.5, 0.62], 760);
  const tpl = new THREE.Group(); tpl.add(a, b);
  return { tpl, h, w, solidR: w * 0.2 };
}

// ---- hill sails: 4 nested curved cards (back tallest), each nearer one lower and lighter, crest band, printed contour
// hairlines (the atlas twist: the hill still carries its map print) and tiny tree symbols on the back sail -------------
const HILL_SETS = [
  ['#6f8a62', '#8a9d6a', '#b3ad6e', '#d2b878', '#e0c88c'],
  ['#a8603a', '#c47a44', '#d49a52', '#e2b66a', '#ecca86'],
  ['#5f7a55', '#7f9468', '#a8a56a', '#cdb06e', '#dcc184'],
  ['#8a6a48', '#a88456', '#c4a062', '#d8b878', '#e6cc90'],
  ['#55704f', '#6f8a5e', '#94a06a', '#bfb070', '#d8c080'],
];
export function makeHill({ card, P2 }, r, k, THREE) {
  // 3-5 nested CURVED sails: rounded crests (one or two domes), each nearer sail lower and ~12 % lighter, set ~0.14 H
  // apart so the gaps read as soft shadow bands; prints are calm (two tones, one glued crest band, a few map symbols)
  const { shade, mix } = P2, base = HILL_SETS[k % HILL_SETS.length][0], W = lerp(7.0, 9.0, r()), H = lerp(3.8, 4.8, r());
  const tpl = new THREE.Group(), n = 3 + (k % 3), gap = 0.14 * H;
  const sail = (w, h, rr) => {
    const c1 = 0.3 + rr() * 0.4, s1 = 0.22 + rr() * 0.1, two = rr() < 0.6, c2 = c1 < 0.5 ? c1 + 0.3 + rr() * 0.1 : c1 - 0.3 - rr() * 0.1, s2 = 0.16 + rr() * 0.08, a2 = 0.55 + rr() * 0.25;
    const top = [];
    for (let q = 0; q <= 64; q++) {
      const u = q / 64, d1 = Math.exp(-(((u - c1) / s1) ** 2)), d2 = two ? a2 * Math.exp(-(((u - c2) / s2) ** 2)) : 0;
      const y = h * Math.max(d1, d2, 0.18) * Math.pow(Math.sin(Math.PI * u), 0.45);
      top.push([-w / 2 + u * w, Math.max(0, y)]);
    }
    return [[-w / 2, 0], ...top.slice(1, -1), [w / 2, 0]];
  };
  for (let i = 0; i < n; i++) {
    const w = W * (1 - i * 0.07), h = H * (1 - i * (0.55 / n)), c = mix(shade(base, 0.12 * i), '#e2c486', 0.1 * i);
    const pts = foot(sail(w, h, r));
    const paint = (P) => {
      const { pts: pp, box, U } = P;
      P.gradient(shade(c, 0.1), shade(c, -0.12), 0); P.felt(0.15);
      // one glued crest band: the same rounded crest, offset down, paler (a lit fold)
      P.layer((g) => { g.beginPath(); let first = true; for (const [x, y] of pp) { if (y < box.y0 + 1e-6) continue; first ? g.moveTo(x, y) : g.lineTo(x, y); first = false; } for (let q = pp.length - 1; q >= 0; q--) { const [x, y] = pp[q]; if (y < box.y0 + 1e-6) continue; g.lineTo(x, Math.max(0, y - U * 0.16)); } g.closePath(); g.fill(); }, shade(c, 0.22), { lip: 0.6, shadow: 0.6, shade: 0 });
      if (i === 0) P.layer((g) => {   // little map tree symbols along the back ridge (the ornament)
        for (let m = 0; m < 5; m++) { const q = pp[Math.floor(pp.length * (0.2 + 0.6 * m / 5))]; if (q[1] < box.h * 0.45) continue; const x = q[0], y = q[1] - U * 0.45; g.fillStyle = m % 2 ? '#3f5a3a' : PAL.terra; g.beginPath(); g.arc(x, y + U * 0.12, U * 0.09, 0, 7); g.fill(); g.fillRect(x - U * 0.02, y - U * 0.04, U * 0.04, U * 0.12); }
      }, '#3f5a3a', { lip: 0.6, depth: 0.6 });
      if (i === n - 1) P.layer((g) => {   // the nearest sail: a few printed grass fans at its foot
        for (let m = 0; m < 5; m++) { const x = box.x0 + box.w * (0.12 + 0.76 * m / 4) + (P.r() - 0.5) * 0.3; for (let b = -1; b <= 1; b++) P2.fillLeaf(g, x + b * 0.06, box.y0 - 0.02, U * 0.22, Math.PI / 2 - b * 0.45, 0.2); }
      }, shade(c, -0.3), { lip: 0.5, depth: 0.5 });
      P.innerShade(shade(c, -0.55), { alpha: 0.28, blurPx: 14, dy: -0.06 });
    };
    const m = card(pts, paint, { seed: 800 + k * 10 + i, pxPerUnit: 30, back: 'kraft' });
    m.position.set((r() - 0.5) * 1.4, 0, i * gap);
    m.rotation.y = [0, 0.09, -0.07, 0.13, -0.1][i] * (k % 2 ? -1 : 1);
    tpl.add(m);
  }
  return { tpl, h: H, w: W, solidR: 0, hill: true, depth: gap * (n - 1) };
}

// ---- rocks: a lit face and a darker folded facet, speckle, a moss cap; a hidden T half for depth ----------------------
function rockPaint(P2, c, moss) {
  const { shade } = P2;
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(c, 0.14), shade(c, -0.06), 0.6); P.felt(0.15);
    const line = (x) => [[x, box.y1 + 1], [x + box.w * 0.12, box.y0 + box.h * 0.62], [x + box.w * 0.2, box.y0 + box.h * 0.34], [x + box.w * 0.3, box.y0 - 1]];
    const a0 = box.x0 + box.w * (0.38 + r() * 0.1), b0 = a0 + box.w * (0.14 + r() * 0.05);
    P.layer([...line(b0), [box.x1 + 1, box.y0 - 1], [box.x1 + 1, box.y1 + 1]], shade(c, -0.1), { lip: 0, shadow: 0, shade: 0.3, felt: 0 });
    P.layer([...line(a0), ...line(b0).reverse()], shade(c, -0.3), { lip: 0, shadow: 0.5, shade: 0.3, felt: 0 });
    P.marks('dot', { color: shade(c, -0.5), alpha: 0.5, size: 0.03, density: 0.5 });
    P.marks('dot', { color: shade(c, 0.45), alpha: 0.45, size: 0.025, density: 0.3 });
    if (moss) P.layer(P2.shape.mound(r, { w: box.w * 0.6, h: box.h * 0.24, lobes: 6, depth: 0.25 }).map(([x, y]) => [x + box.x0 + box.w * 0.36, box.y1 - box.h * 0.22 + y]), moss, { rim: 0.25 });
    P.innerShade(shade(c, -0.65), { alpha: 0.32, blurPx: 10 });
  };
}
const STONES = ['#b9a98e', '#a99a86', '#c2ad8c', '#9f9283', '#b3a083'];
export function makeRock({ cross, P2 }, r, k) {
  const c = STONES[k % 5], w = lerp(2.2, 3.2, r()), h = w * lerp(0.55, 0.75, r());
  const pts = foot(P2.roughen(P2.shape.mound(r, { w, h, lobes: 3, depth: 0.08 }).map(([x, y], i, a) => [x, y * (1 + 0.15 * Math.sin(i / a.length * 9))]), r, { amp: w * 0.02 }));
  const tpl = cross(pts, rockPaint(P2, c, k % 2 ? '#8d9a5a' : null), { seed: 900 + k, pxPerUnit: 44, halves: 'back', back: 'kraft', second: { scale: 0.7 } });
  return { tpl, rig: rigCross(90), h, w, solidR: w * 0.32 };
}
export function makeOutcrop({ card, P2 }, r, k, THREE) {
  // 3-4 tall slanted rock cards in a tight cluster on one hinge, heights varied
  const tpl = new THREE.Group(), n = 3 + (k % 2), c = STONES[(k + 2) % 5];
  let H = 0;
  for (let i = 0; i < n; i++) {
    const w = lerp(1.2, 1.8, r()), h = lerp(2.4, 4.2, r()) * (i === 1 ? 1.15 : 0.9), sl = (r() - 0.5) * 0.7;
    const pts = foot(P2.roughen([[-w / 2, 0], [w / 2, 0], [w / 2 + sl * 0.3, h * 0.72], [w * 0.15 + sl, h], [-w * 0.3 + sl, h * 0.94], [-w / 2 + sl * 0.2, h * 0.55]], r, { amp: w * 0.03 }));
    const m = card(pts, rockPaint(P2, P2.shade(c, (i - 1) * 0.07), i === 1 ? '#8d9a5a' : null), { seed: 950 + k * 7 + i, pxPerUnit: 42 });
    m.position.set((i - (n - 1) / 2) * 1.05 + (r() - 0.5) * 0.3, 0, (i % 2) * 0.4 + i * 0.05); m.rotation.y = (r() - 0.5) * 0.35;
    tpl.add(m); H = Math.max(H, h);
  }
  return { tpl, h: H, w: n * 1.1 + 1, solidR: n * 0.5 };
}

// ---- reeds by water: fat blades fanned from the foot, cattail heads (dark brown, cream tips), a teal-sage pair -------
export function makeReeds({ card, P2 }, r, k) {
  const { shade, fillLeaf } = P2;
  const bl = ['#6f8a5e', '#5f7a55', '#7f9468', '#6a8460', '#58705a'][k % 5], w = lerp(1.6, 2.2, r()), h = lerp(1.9, 2.5, r());
  const blades = Array.from({ length: 7 }, (_, i) => { const u = (i + 0.5) / 7 - 0.5; return { x: u * w * 0.5, a: Math.PI / 2 - u * 0.9 + (r() - 0.5) * 0.2, L: h * (0.75 + r() * 0.25) }; });
  const heads = [1, 3, 5].map((i) => ({ x: blades[i].x + Math.cos(blades[i].a) * blades[i].L * 0.75, y: Math.sin(blades[i].a) * blades[i].L * 0.75 }));
  const draw = (g, ink) => {
    const A = new Path2D(), B = new Path2D(), Hd = new Path2D(), Tp = new Path2D();
    blades.forEach((b, i) => leafPath(i % 2 ? A : B, b.x, 0, b.L, b.a, 0.2));
    g.fillStyle = ink(shade(bl, -0.25)); g.beginPath(); g.ellipse(0, 0, w * 0.36, 0.38, 0, 0, Math.PI); g.fill();
    for (const q of heads) { Hd.moveTo(q.x + 0.1, q.y); Hd.ellipse(q.x, q.y, 0.1, 0.28, 0, 0, 7); Tp.moveTo(q.x + 0.03, q.y + 0.2); Tp.arc(q.x - 0.02, q.y + 0.2, 0.05, 0, 7); }
    g.fillStyle = ink(shade(bl, -0.12)); g.fill(A);
    g.fillStyle = ink(shade(bl, 0.12)); g.fill(B);
    g.fillStyle = ink('#5a3420'); g.fill(Hd);
    g.fillStyle = ink(PAL.cream, 'print'); g.fill(Tp);
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 2 * (w * 0.3 + h * 0.48) + 0.3, h: h * 1.12, res: 40, finish: true });
  const tpl = card(foot(pts), paint, { seed: 1000 + k, pxPerUnit: 48, back: 'mirror' });
  return { tpl, h, w, solidR: 0 };
}

// ---- flowers: a leafy mound with 4-6 big blooms on stems (cream / gold / terracotta, dotted centres) ------------------
export function makeFlowers({ card, P2 }, r, k) {
  const { shade, fillLeaf } = P2;
  const petal = [PAL.cream, PAL.gold, PAL.terra, '#e8a06a', '#f0d6c0', PAL.red, '#d9b0a0'][k % 7], leaf = ['#5f7a55', PAL.moss, '#6f8a5e', '#7f9468'][k % 4], w = lerp(1.6, 2.2, r()), h = lerp(1.0, 1.3, r());
  const nfl = 4 + (k % 3), fl = Array.from({ length: nfl }, (_, i) => ({ x: (((i + 0.5) / nfl) - 0.5) * w * 0.8, y: h * (0.6 + r() * 0.35), rad: 0.2 + r() * 0.06 }));
  const draw = (g, ink) => {
    g.fillStyle = ink(shade(leaf, -0.05)); g.beginPath(); g.ellipse(0, 0, w * 0.48, h * 0.5, 0, 0, Math.PI); g.fill();
    const Lf = new Path2D(); for (let i = 0; i < 5; i++) { const u = (i + 0.5) / 5 - 0.5; leafPath(Lf, u * w * 0.7, h * 0.32, h * 0.5, Math.PI / 2 - u * 1.4, 0.3); }
    g.fillStyle = ink(shade(leaf, 0.15)); g.fill(Lf);
    g.strokeStyle = ink('#3f5236'); g.lineWidth = 0.09; g.beginPath(); for (const f of fl) { g.moveTo(f.x * 0.6, 0.1); g.lineTo(f.x, f.y); } g.stroke();
    const Pt = new Path2D(), Ce = new Path2D();
    for (const f of fl) { for (let q = 0; q < 5; q++) { const a = q / 5 * Math.PI * 2 + 0.3, x = f.x + Math.cos(a) * f.rad * 0.55, y = f.y + Math.sin(a) * f.rad * 0.55; Pt.moveTo(x + f.rad * 0.5, y); Pt.arc(x, y, f.rad * 0.5, 0, 7); } Ce.moveTo(f.x + f.rad * 0.3, f.y); Ce.arc(f.x, f.y, f.rad * 0.3, 0, 7); }
    g.fillStyle = ink(petal); g.fill(Pt);
    g.fillStyle = ink(petal === PAL.gold ? PAL.red : PAL.ochre, 'print'); g.fill(Ce);
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: w * 1.3 + 0.6, h: h * 1.4, res: 50 });
  const tpl = card(foot(pts), paint, { seed: 1100 + k, pxPerUnit: 52, back: 'mirror' });
  return { tpl, h, w, solidR: 0, flower: true };
}
// ---- mushrooms: 2-3 terracotta caps with cream dots, cream stems; a fern frond ----------------------------------------
export function makeMushrooms({ card, P2 }, r, k) {
  const cap = [PAL.terra, PAL.red, PAL.ochre, '#b5532f', PAL.terra][k % 5];
  const caps = [{ x: -0.35, h: 0.75 + r() * 0.2, rad: 0.42 }, { x: 0.3, h: 0.5 + r() * 0.15, rad: 0.32 }, ...(k % 2 ? [{ x: 0.68, h: 0.3, rad: 0.22 }] : [])];
  const draw = (g, ink) => {
    g.fillStyle = ink('#6f8a5e'); P2.fillLeaf(g, -0.7, 0.02, 0.8, Math.PI / 2 + 0.5, 0.3);
    const St = new Path2D(), Cp = new Path2D(), Dt = new Path2D();
    for (const c of caps) { St.rect(c.x - c.rad * 0.28, 0, c.rad * 0.56, c.h + 0.12); Cp.moveTo(c.x + c.rad, c.h); Cp.ellipse(c.x, c.h, c.rad, c.rad * 0.7, 0, 0, Math.PI); Cp.closePath();
      for (let q = 0; q < 4; q++) { const x = c.x + (q - 1.5) * c.rad * 0.42, y = c.h + c.rad * (0.25 + 0.2 * (q % 2)); Dt.moveTo(x + c.rad * 0.11, y); Dt.arc(x, y, c.rad * 0.11, 0, 7); } }
    g.fillStyle = ink(PAL.cream); g.fill(St);
    g.fillStyle = ink('#55704f'); g.beginPath(); g.ellipse(0, 0, 1.0, 0.22, 0, 0, Math.PI); g.fill();
    g.fillStyle = ink(cap); g.fill(Cp);
    g.fillStyle = ink(PAL.cream, 'print'); g.fill(Dt);
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 2.2, h: 1.4, res: 60 });
  const tpl = card(foot(pts), paint, { seed: 1200 + k, pxPerUnit: 56, back: 'mirror' });
  return { tpl, h: 1.2, w: 1.8, solidR: 0 };
}
// ---- log pile: three logs with ring ends and bark; an axe-cut cream face ---------------------------------------------
export function makeLogs({ card, P2 }, r, k) {
  const bark = ['#7a4a2c', '#6b4128', '#835232', '#6e4630', '#7a4a2c'][k % 5];
  const logs = [{ x: -0.5, y: 0.32 }, { x: 0.45, y: 0.32 }, { x: 0, y: 0.86 }];
  const draw = (g, ink) => {
    const Bk = new Path2D(); Bk.rect(-1.05, 0, 2.1, 0.62); Bk.moveTo(0.57, 0.86); Bk.ellipse(-0.05, 0.86, 0.62, 0.3, 0, 0, 7);
    g.fillStyle = ink(bark); g.fill(Bk);
    const En = new Path2D(); for (const q of logs) { En.moveTo(q.x + 0.3, q.y); En.arc(q.x, q.y, 0.3, 0, 7); }
    g.fillStyle = ink('#e6c48e'); g.fill(En);
    g.strokeStyle = ink('#9a6a3a', 'print'); g.lineWidth = 0.04; g.beginPath(); for (const q of logs) for (const rr of [0.1, 0.19]) { g.moveTo(q.x + rr, q.y); g.arc(q.x, q.y, rr, 0, 7); } g.stroke();
    g.fillStyle = ink(PAL.moss, 'print'); g.beginPath(); g.ellipse(0.75, 0.6, 0.18, 0.08, 0.3, 0, 7); g.fill();
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 2.4, h: 1.3, res: 60 });
  const tpl = card(foot(pts), paint, { seed: 1300 + k, pxPerUnit: 56, back: 'kraft' });
  return { tpl, h: 1.2, w: 2.1, solidR: 0.7 };
}

// ---- ground cover filler: a grass tuft with seed heads, or a fern (fat fronds); low, cheap, many ----------------------
export function makeTuft({ card, P2 }, r, k) {
  const { shade } = P2, fern = k % 2 === 1, c = [PAL.sage, '#6f8a5e', PAL.olive, '#5f7a55', '#8c9a62', '#7a8a4a', '#94a070', '#55704f'][k % 8], w = lerp(1.0, 1.4, r()), h = lerp(0.7, 0.95, r());
  const draw = (g, ink) => {
    const A = new Path2D(), B = new Path2D(), n = fern ? 5 : 7;
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5, a = Math.PI / 2 - u * (fern ? 1.6 : 1.2) + (r() - 0.5) * 0.15; leafPath(i % 2 ? A : B, u * w * 0.25, 0, h * (fern ? 0.95 : 0.8 + r() * 0.25), a, fern ? 0.3 : 0.2); }
    g.fillStyle = ink(shade(c, -0.15)); g.fill(A);
    g.fillStyle = ink(shade(c, 0.12)); g.fill(B);
    g.fillStyle = ink(shade(c, -0.3)); g.beginPath(); g.ellipse(0, 0, w * 0.3, 0.16, 0, 0, Math.PI); g.fill();
    if (fern) { g.strokeStyle = ink(shade(c, -0.45), 'print'); g.lineWidth = 0.035; g.beginPath(); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5, a = Math.PI / 2 - u * 1.6; g.moveTo(u * w * 0.25, 0); g.lineTo(u * w * 0.25 + Math.cos(a) * h * 0.8, Math.sin(a) * h * 0.8); } g.stroke(); }
    else { const D = new Path2D(); for (let i = 0; i < 3; i++) { const x = (i - 1) * w * 0.22, y = h * (0.75 + 0.15 * (i % 2)); D.moveTo(x + 0.07, y); D.ellipse(x, y, 0.07, 0.12, 0, 0, 7); } g.fillStyle = ink(k % 4 === 0 ? PAL.cream : PAL.gold); g.fill(D); }
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: w * 1.5 + 0.4, h: h * 1.25, res: 60 });
  const tpl = card(foot(pts), paint, { seed: 1250 + k, pxPerUnit: 56, back: 'mirror' });
  return { tpl, h, w, solidR: 0 };
}
