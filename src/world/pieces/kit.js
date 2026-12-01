// Pop-up Atlas — piece plumbing (tiles agent): palette, card templates printed ONCE per variant, stamping by clone
// (geometry + materials shared), and re-rigging the fold followers (crossCard halves, boxFold walls / roof, prismFold).
// Object3D.clone() drops functions in userData, so each structure type gets its rig rebuilt from the clone's children.

export const PAL = {
  page: '#e6d6b4', terra: '#c9643a', ochre: '#d99a46', gold: '#e8b864', sage: '#7f9468', moss: '#55704f', teal: '#3f7f7a',
  ink: '#2e1d12', cream: '#f3e4c4', creamD: '#e6d2a8', red: '#a8452a', rust: '#b5532f', bark: '#6b4128', barkD: '#4a2c1a',
  stone: '#b9a98e', stoneD: '#8f7f6a', plum: '#7a4a52', glow: '#ffc46a', olive: '#6f7a45', wool: '#efe4cc',
};
export const T = 0.08, EW = 0.055;     // card thickness, printed cut-edge width (world units; hero 3.6)

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const strip = (o) => { o.traverse((c) => { if (c.isMesh) { c.userData = {}; c.castShadow = true; c.receiveShadow = true; } }); return o; };

/** A variant: { tpl, rig?, kind, h, w, solidR, cross, ... }. stamp() returns a fresh Object3D (shared geo/mats). */
export function stamp(v) {
  const o = v.tpl.clone(true);
  if (v.rig) o.userData.follow = v.rig(o);
  return o;
}

export function makeTools(ctx) {
  const { P2, K, paper } = ctx;
  // every print ends with a two-tone speckle (dark x0.7 and pale dots, 1-3 px): the printed grain of the sheet
  const speck = (paint) => (paint ? (P) => { paint(P); P.marks('dot', { color: '#2a1608', alpha: 0.12, size: 0.02, density: 0.3 }); } : paint);
  const card = (pts, paint, o = {}) => strip(K.makeCard(pts, { paper, paint: speck(paint), thickness: T, edgeWidth: EW, pxPerUnit: 40, ...o }));
  const cross = (pts, paint, o = {}) => strip(K.crossCard(pts, { paper, paint: speck(paint), thickness: T, edgeWidth: EW, pxPerUnit: 40, ...o }));
  return { card, cross, P2, K, paper };
}

// ---- rigs ----------------------------------------------------------------------------------------------------------
/** crossCard: children [A, pivot+, pivot-]; halves swing to `angle` deg after p ~0.12. */
export const rigCross = (angle = 90) => (o) => {
  const halves = o.children.slice(1), open = angle * Math.PI / 180;
  const f = (p) => { const e = smooth(0.12, 0.82, p); for (const h of halves) h.rotation.y = -open * e; };
  f(1); return f;
};
/** boxFold (see paperkit-3d): children [front, right, left, roofF]; roofF children [slope, roofB, ridge]. */
export const rigBox = (d, roofH) => (o) => {
  const [, right, left, roofF] = o.children, roofB = roofF.children[1], ridge = roofF.children[2], phi = Math.atan2(roofH, d / 2);
  const f = (p) => {
    const k1 = smooth(0.1, 0.6, p), k2 = smooth(0.45, 0.95, p);
    right.rotation.y = Math.PI - (Math.PI / 2) * k1; left.rotation.y = -Math.PI + (Math.PI / 2) * k1;
    roofF.rotation.x = -(Math.PI / 2 - phi) * k2; roofB.rotation.x = -2 * phi * k2; ridge.rotation.x = -roofF.rotation.x;
  };
  f(1); return f;
};
/** prismFold: re-collect its joints / roof triangles by walking the clone like the template was built. */
export function rigPrism(tplGroup) {
  // record, on the template, the paths (child index chains) of every joint and roof pivot with their angles
  const joints = [], tris = [];
  const fp = tplGroup.userData.footprint;
  // the kit builds g -> holder_0 -> [wall, (roof-tri pivot at y = h), joint (x = L)] -> holder_1 -> ... Read the p = 1
  // rotations (follow(1) was applied) as targets; the p = 0 values follow the kit's fold rule (fold joint = PI)
  let path = [0], holder = tplGroup.children[0];
  while (holder) {
    let next = null;
    holder.children.forEach((c, k) => {
      if (c.isMesh) return;
      if (c.position.y > 0) tris.push([[...path, k], c.rotation.x]);
      else if (c.position.x > 0) { joints.push([[...path, k], c.rotation.y]); next = [k, c]; }
    });
    if (!next) break;
    const [k, j] = next; path = [...path, k, 0]; holder = j.children[0];
  }
  const lidPath = tplGroup.userData.hasLid ? [1] : null;
  const n = fp.length;
  // which joint is the flattening fold: the kit's rule (half the perimeter)
  const len = (i) => Math.hypot(fp[(i + 1) % n][0] - fp[i][0], fp[(i + 1) % n][1] - fp[i][1]);
  let per = 0; for (let i = 0; i < n; i++) per += len(i);
  let fold = n - 2; for (let i = 0, acc = 0; i < n - 1; i++) { acc += len(i); if (acc >= per / 2 - 1e-6) { fold = i; break; } }
  const th = T;
  return (o) => {
    const get = (path) => path.reduce((f, k) => f.children[k], o);
    const J = joints.map(([p, d], i) => [get(p), d, i === fold ? Math.PI : 0]), TR = tris.map(([p, a]) => [get(p), a]);
    const lid = lidPath ? get(lidPath) : null;
    const f = (p) => {
      const e = smooth(0.15, 0.75, p), e2 = smooth(0.55, 0.95, p);
      for (const [j, d, fo] of J) { j.rotation.y = fo + (d - fo) * e; if (fo) j.position.z = -th * 1.3 * (1 - e); }
      for (const [pv, a] of TR) pv.rotation.x = a * e2;
      if (lid) lid.rotation.x = -(Math.PI / 2) * e2;
    };
    f(1); return f;
  };
}

/** Rounded-rect outline (shape units, y up). */
export function rrect(x, y, w, h, k, n = 5) {
  const arc = (cx, cy, a0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (Math.PI / 2) * i / n; return [cx + Math.cos(a) * k, cy + Math.sin(a) * k]; });
  return [...arc(x + w - k, y + k, -Math.PI / 2), ...arc(x + w - k, y + h - k, 0), ...arc(x + k, y + h - k, Math.PI / 2), ...arc(x + k, y + k, Math.PI)];
}
/** Snap near-zero y to the base line (hinge feet after roughen). */
export const foot = (pts, eps = 0.03) => pts.map(([x, y]) => [x, y < eps ? 0 : y]);
