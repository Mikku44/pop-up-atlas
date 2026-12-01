// Pop-up Atlas — props and creatures (tiles agent): fences, signposts, wells, haystacks, lantern posts, scarecrows,
// sheep and geese. Upright round things the walker passes round are slotted crosses (well, haystack, lantern); props
// seen from the front are single cards (fence, signpost, scarecrow, animals). Materials are printed (grain, courses,
// straw, wool), never flat fills; each has one ornament and a contrasting accent.
import { PAL, rigCross, foot, rrect } from './kit.js';

const lerp = (a, b, t) => a + (b - a) * t;

function woodGrain(P, region, base, { vertical = true, planks = 4 } = {}) {
  const { shade, rgba } = P2ref;
  const { r } = P, { x0, y0, x1, y1 } = region, w = x1 - x0, h = y1 - y0;
  P.draw((g) => {
    g.strokeStyle = rgba(shade(base, -0.4), 0.5); g.lineWidth = 2 * P.px;
    for (let i = 1; i < planks; i++) { g.beginPath(); if (vertical) { g.moveTo(x0 + w * i / planks, y0); g.lineTo(x0 + w * i / planks, y1); } else { g.moveTo(x0, y0 + h * i / planks); g.lineTo(x1, y0 + h * i / planks); } g.stroke(); }
    g.strokeStyle = rgba(shade(base, -0.25), 0.4); g.lineWidth = 1.4 * P.px;
    for (let i = 0; i < planks * 2; i++) { const t = (i + 0.5) / (planks * 2); g.beginPath(); if (vertical) { const x = x0 + w * t; g.moveTo(x, y0 + h * r() * 0.3); g.quadraticCurveTo(x + w * 0.03, y0 + h * 0.5, x, y0 + h * (0.7 + r() * 0.3)); } else { const y = y0 + h * t; g.moveTo(x0 + w * r() * 0.3, y); g.quadraticCurveTo(x0 + w * 0.5, y + h * 0.03, x0 + w * (0.7 + r() * 0.3), y); } g.stroke(); }
  });
}
let P2ref = null;

// ---- fence: fat pickets (wider than the gaps) joined by two rails; grain, nail dots; a climbing flower (ornament) -----
export function makeFence({ card, P2 }, r, k) {
  P2ref = P2;
  const { shade, rgba } = P2, wood = ['#c99a5e', '#b7864f', '#d4a868', '#a8794a', '#c08e56'][k % 5], n = 6 + (k % 3), pw = 0.32, gap = 0.22, W = n * pw + (n - 1) * gap, H = lerp(1.25, 1.45, r());
  const pts = [[-W / 2, 0], [W / 2, 0]];
  const tops = [];
  for (let i = n - 1; i >= 0; i--) {
    const x = -W / 2 + i * (pw + gap), th = H * (0.96 + r() * 0.06);
    tops.push(x);
    pts.push([x + pw, i === n - 1 ? 0 : H * 0.62], [x + pw, th - pw * 0.4], [x + pw * 0.5, th], [x, th - pw * 0.4], [x, i === 0 ? 0 : H * 0.62]);
    if (i > 0) pts.push([x - gap, H * 0.62]);
  }
  const paint = (P) => {
    const { box } = P;
    P.gradient(shade(wood, 0.1), shade(wood, -0.12), 0.5); P.felt(0.15);
    P.draw((g) => {   // the gaps between pickets below the top rail: printed dark (small openings are printed, not cut)
      g.fillStyle = rgba(shade(wood, -0.55), 0.85);
      for (let i = 0; i < n - 1; i++) { const x = -W / 2 + i * (pw + gap) + pw; g.fillRect(x, 0.12, gap, H * 0.5); }
    });
    P.layer((g) => { g.fillRect(-W / 2, H * 0.12, W, H * 0.14); g.fillRect(-W / 2, H * 0.48, W, H * 0.14); }, shade(wood, -0.18), { lip: 0.8 });
    P.draw((g) => { g.fillStyle = rgba(PAL.ink, 0.7); for (let i = 0; i < n; i++) { const x = -W / 2 + i * (pw + gap) + pw / 2; for (const y of [H * 0.19, H * 0.55]) { g.beginPath(); g.arc(x, y, 0.035, 0, 7); g.fill(); } } });
    woodGrain(P, { x0: box.x0, y0: H * 0.62, x1: box.x1, y1: box.y1 }, wood, { vertical: true, planks: n * 2 });
    const vx = -W / 2 + (1 + (k % (n - 2))) * (pw + gap) + pw / 2;   // a climbing vine with blooms (the ornament)
    P.layer((g) => { P2.fillLimb(g, vx, 0, vx + 0.15, H * 0.4, vx - 0.05, H * 0.85, 0.08, 0.04); for (let i = 0; i < 5; i++) P2.fillLeaf(g, vx + (i % 2 ? 0.05 : -0.05), H * (0.15 + i * 0.15), 0.28, i % 2 ? 0.4 : Math.PI - 0.4, 0.35); }, PAL.moss, { lip: 0.7, depth: 0.6 });
    P.layer((g) => { for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(vx + (i - 1) * 0.12, H * (0.5 + i * 0.16), 0.08, 0, 7); g.fill(); } }, k % 2 ? PAL.cream : PAL.terra, { lip: 0.8, depth: 0.5 });
    P.innerShade(shade(wood, -0.6), { alpha: 0.25, blurPx: 6 });
  };
  const tpl = card(pts, paint, { seed: 1400 + k, pxPerUnit: 56, back: 'mirror' });
  return { tpl, h: H, w: W, solidR: 0, fence: true };
}

// ---- signpost: a fat post, 2-3 arrow boards in contrasting colours with printed chevrons (no text), a cap ------------
export function makeSignpost({ card, P2 }, r, k) {
  const { shade, rgba } = P2, post = '#7a4a2c', H = lerp(3.1, 3.5, r());
  const boards = [{ y: H * 0.78, dir: 1, c: PAL.cream }, { y: H * 0.6, dir: -1, c: k % 2 ? PAL.terra : PAL.teal }, ...(k % 3 === 0 ? [] : [{ y: H * 0.43, dir: 1, c: PAL.gold }])];
  const bw = 1.5, bh = 0.42;
  const draw = (g, ink) => {
    g.fillStyle = ink(post); g.fillRect(-0.15, 0, 0.3, H);
    g.fillStyle = ink(shade(post, -0.2)); g.beginPath(); g.moveTo(-0.24, H); g.lineTo(0.24, H); g.lineTo(0, H + 0.28); g.closePath(); g.fill();
    for (const b of boards) {
      const x0 = b.dir > 0 ? -0.25 : 0.25, x1 = x0 + b.dir * bw;
      g.fillStyle = ink(b.c); g.beginPath(); g.moveTo(x0, b.y - bh / 2); g.lineTo(x1, b.y - bh / 2); g.lineTo(x1 + b.dir * 0.3, b.y); g.lineTo(x1, b.y + bh / 2); g.lineTo(x0, b.y + bh / 2); g.closePath(); g.fill();
    }
    for (const b of boards) {   // printed chevrons and nail heads (an atlas way-mark instead of words)
      const x0 = b.dir > 0 ? -0.25 : 0.25;
      g.strokeStyle = ink(shade(b.c, -0.5), 'print'); g.lineWidth = 0.07;
      for (let i = 0; i < 3; i++) { const x = x0 + b.dir * (0.45 + i * 0.3); g.beginPath(); g.moveTo(x - b.dir * 0.08, b.y + 0.12); g.lineTo(x + b.dir * 0.06, b.y); g.lineTo(x - b.dir * 0.08, b.y - 0.12); g.stroke(); }
      g.fillStyle = ink(PAL.ink, 'print'); g.beginPath(); g.arc(b.dir * 0.02, b.y, 0.045, 0, 7); g.fill();
    }
  };
  const [pts, paint0] = P2.drawnPiece(draw, { w: 2 * (bw + 0.7), h: H + 0.35, res: 50 });
  const paint = (P) => { paint0(P); P.draw((g) => { g.strokeStyle = rgba(shade(post, -0.4), 0.5); g.lineWidth = 1.6 * P.px; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-0.08 + i * 0.04, 0.1); g.lineTo(-0.08 + i * 0.04, H * 0.38); g.stroke(); } }); };
  const tpl = card(foot(pts), paint, { seed: 1500 + k, pxPerUnit: 50, back: 'mirror' });
  return { tpl, h: H, w: 1.2, solidR: 0.35 };
}

// ---- well (crossed): a stone drum (courses, 3 tones), two posts, a shingled roof, a teal bucket on its rope ----------
export function makeWell({ cross, P2 }, r, k) {
  const { shade, rgba } = P2, stone = ['#b9a98e', '#c2ad8c', '#a99a86', '#b3a083'][k % 4], roof = [PAL.terra, PAL.rust, '#b5532f', PAL.ochre][k % 4];
  const dw = 2.0, dh = 1.15, ph = 2.7, rw = 2.5;
  const draw = (g, ink) => {
    g.fillStyle = ink('#7a4a2c'); g.fillRect(-dw / 2 + 0.05, dh - 0.1, 0.24, ph - dh + 0.2); g.fillRect(dw / 2 - 0.29, dh - 0.1, 0.24, ph - dh + 0.2);
    g.fillStyle = ink(stone); g.beginPath(); g.roundRect(-dw / 2, 0, dw, dh, 0.12); g.fill();
    g.fillStyle = ink(roof); g.beginPath(); g.moveTo(-rw / 2, ph - 0.1); g.lineTo(rw / 2, ph - 0.1); g.lineTo(0, ph + 0.95); g.closePath(); g.fill();
    g.strokeStyle = ink('#5a3a22'); g.lineWidth = 0.06; g.beginPath(); g.moveTo(0.1, ph - 0.05); g.lineTo(0.1, dh + 0.62); g.stroke();
    g.fillStyle = ink(PAL.teal); g.beginPath(); g.moveTo(-0.12, dh + 0.62); g.lineTo(0.32, dh + 0.62); g.lineTo(0.27, dh + 0.25); g.lineTo(-0.07, dh + 0.25); g.closePath(); g.fill();
  };
  const [pts, paint0] = P2.drawnPiece(draw, { w: rw + 0.2, h: ph + 1.05, res: 50, finish: false });
  const paint = (P) => {
    paint0(P);
    P.layer((g) => { const rows = 3, rh = dh / rows; for (let i = 0; i < rows; i++) for (let x = -dw / 2 + (i % 2) * 0.25; x < dw / 2 - 0.1; x += 0.5) { g.fillStyle = [shade(stone, 0.12), shade(stone, -0.1), stone][(i + Math.round(x * 4)) % 3]; g.beginPath(); g.roundRect(x + 0.03, i * rh + 0.04, 0.44, rh - 0.08, 0.06); g.fill(); } }, stone, { lip: 0.7, depth: 0.6 });
    P.layer((g) => { g.fillRect(-dw / 2 - 0.05, dh - 0.16, dw + 0.1, 0.18); }, shade(stone, 0.2), { lip: 0.8, rim: 0.25 });
    P2.scallopTiles(P, { x0: -rw / 2, y0: ph - 0.1, x1: rw / 2, y1: ph + 0.95 }, { color: roof, rows: 3 });
    P.draw((g) => { g.fillStyle = rgba(PAL.moss, 0.6); for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(-dw / 2 + 0.2 + P.r() * (dw - 0.4), 0.08 + P.r() * 0.15, 0.12, 0.05, 0, 0, 7); g.fill(); } });
    P.marks('dot', { color: '#2a1608', alpha: 0.12, size: 0.025, density: 0.4 });
    P.innerShade('#3a2010', { alpha: 0.28, blurPx: 8 });
  };
  const tpl = cross(foot(pts), paint, { seed: 1600 + k, pxPerUnit: 48 });
  return { tpl, rig: rigCross(90), h: ph + 0.95, w: rw, solidR: 1.05 };
}

// ---- haystack (crossed): a gold dome with straw strokes, a twine band in terracotta, a cream top knot ----------------
export function makeHaystack({ cross, P2 }, r, k) {
  const { shade, rgba, mix } = P2, c = [PAL.gold, '#e0b060', '#d9a650', '#ecc070', '#d4a048'][k % 5], w = lerp(2.2, 2.7, r()), h = w * lerp(0.85, 1.0, r());
  const pts = foot(P2.roughen(P2.shape.mound(r, { w, h, lobes: 3, depth: 0.06 }).map(([x, y]) => [x * (1 - 0.12 * Math.max(0, y / h - 0.6)), y]), r, { amp: w * 0.015 }));
  const paint = (P) => {
    const { box, r: q } = P;
    P.gradient(shade(c, 0.14), shade(c, -0.14), 0.5); P.felt(0.15);
    P.layer(P2.shape.mound(q, { w: w * 0.7, h: h * 0.75, lobes: 3, depth: 0.08 }), mix(c, '#f6e2a8', 0.35), { rim: 0.25, lip: 0.8 });
    P.draw((g) => { for (const [col, n] of [[rgba(shade(c, -0.4), 0.55), 40], [rgba('#fff2c8', 0.6), 26]]) { g.strokeStyle = col; g.lineWidth = 2.2 * P.px; for (let i = 0; i < n; i++) { const x = box.x0 + q() * box.w, y = box.y0 + q() * box.h * 0.9, a = Math.PI / 2 + (x / (w / 2)) * 0.5 + (q() - 0.5) * 0.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3); g.stroke(); } } });
    P.layer((g) => { g.fillRect(box.x0, h * 0.38, box.w, 0.16); }, k % 2 ? PAL.terra : PAL.teal, { lip: 0.8 });
    P.layer((g) => { g.beginPath(); g.ellipse(0, h * 0.95, 0.22, 0.14, 0, 0, 7); g.fill(); }, PAL.cream, { lip: 0.8, depth: 0.6 });
    P.innerShade(shade(c, -0.6), { alpha: 0.3, blurPx: 10 });
  };
  const tpl = cross(pts, paint, { seed: 1700 + k, pxPerUnit: 46 });
  return { tpl, rig: rigCross(90), h, w, solidR: w * 0.38 };
}

// ---- lantern post (crossed): a fat dark post, a bracket, a lantern box with a lit pane (P.glow), a terracotta cap ------
export function makeLantern({ cross, P2 }, r, k) {
  const { shade } = P2, post = ['#3e2a1c', '#4a3020', '#3a2a22', '#4a2c1a'][k % 4], cap = [PAL.terra, PAL.rust, PAL.teal, PAL.red][k % 4], H = lerp(4.0, 4.5, r());
  const lw = 0.72, lh = 0.86, ly = H - lh - 0.25;
  const draw = (g, ink) => {
    g.fillStyle = ink(post); g.fillRect(-0.15, 0, 0.3, ly + 0.05); g.beginPath(); g.roundRect(-0.3, 0, 0.6, 0.4, 0.08); g.fill();
    g.fillStyle = ink(shade(post, 0.15)); g.beginPath(); g.roundRect(-lw / 2, ly, lw, lh, 0.08); g.fill();
    g.fillStyle = ink(cap); g.beginPath(); g.moveTo(-lw / 2 - 0.14, ly + lh - 0.02); g.lineTo(lw / 2 + 0.14, ly + lh - 0.02); g.lineTo(0, H); g.closePath(); g.fill();
    g.fillStyle = ink(cap); g.beginPath(); g.arc(0, H + 0.06, 0.1, 0, 7); g.fill();
  };
  const [pts, paint0] = P2.drawnPiece(draw, { w: lw + 0.6, h: H + 0.25, res: 60, finish: false });
  const paint = (P) => {
    paint0(P);
    const pane = (g) => { g.beginPath(); g.roundRect(-lw / 2 + 0.11, ly + 0.11, lw - 0.22, lh - 0.22, 0.05); g.fill(); };
    P.layer((g) => { g.fillStyle = '#ffd88a'; pane(g); }, '#ffd88a', { lip: 0.5, shadow: 0.6, shade: 0.3 });
    P.draw((g) => { g.fillStyle = '#fff1c4'; g.beginPath(); g.ellipse(0, ly + lh * 0.45, 0.1, 0.17, 0, 0, 7); g.fill(); g.strokeStyle = post; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0, ly + 0.1); g.lineTo(0, ly + lh - 0.1); g.moveTo(-lw / 2 + 0.1, ly + lh / 2); g.lineTo(lw / 2 - 0.1, ly + lh / 2); g.stroke(); });
    P.glow((g) => { g.globalAlpha = 0.9; pane(g); g.globalAlpha = 1; g.beginPath(); g.ellipse(0, ly + lh * 0.45, 0.1, 0.17, 0, 0, 7); g.fill(); });
    P.layer((g) => { g.fillRect(-0.24, 0.55, 0.48, 0.1); g.fillRect(-0.24, ly - 0.25, 0.48, 0.12); }, cap, { lip: 0.8, depth: 0.5 });
    P.innerShade('#1a0e06', { alpha: 0.25, blurPx: 6 });
  };
  const tpl = cross(foot(pts), paint, { seed: 1800 + k, pxPerUnit: 56, glow: 1.6 });
  return { tpl, rig: rigCross(90), h: H, w: 0.8, solidR: 0.35, lampY: ly + lh * 0.5 };
}

// ---- scarecrow (card): post and cross-arm, a patched terracotta coat, a straw hat, a sack head with a stitched face ----
export function makeScarecrow({ card, P2 }, r, k) {
  const { shade } = P2, coat = [PAL.terra, PAL.teal, PAL.rust, '#7a4a52'][k % 4], patch = [PAL.teal, PAL.gold, PAL.cream, PAL.ochre][k % 4], H = lerp(3.2, 3.6, r());
  const draw = (g, ink) => {
    g.fillStyle = ink('#7a4a2c'); g.fillRect(-0.13, 0, 0.26, H * 0.75); g.fillRect(-1.25, H * 0.6, 2.5, 0.22);
    g.fillStyle = ink(coat); g.beginPath(); g.moveTo(-0.55, H * 0.3); g.lineTo(0.55, H * 0.3); g.lineTo(0.45, H * 0.68); g.lineTo(1.05, H * 0.66); g.lineTo(1.05, H * 0.56); g.lineTo(-1.05, H * 0.56); g.lineTo(-1.05, H * 0.66); g.lineTo(-0.45, H * 0.68); g.closePath(); g.fill();
    g.fillStyle = ink(PAL.gold); for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sd * 1.05, H * 0.57); g.lineTo(sd * 1.35, H * 0.53); g.lineTo(sd * 1.3, H * 0.62); g.lineTo(sd * 1.38, H * 0.7); g.lineTo(sd * 1.05, H * 0.66); g.closePath(); g.fill(); }
    g.fillStyle = ink(PAL.creamD); g.beginPath(); g.ellipse(0, H * 0.79, 0.34, 0.38, 0, 0, 7); g.fill();
    g.fillStyle = ink(PAL.gold); g.beginPath(); g.ellipse(0, H * 0.9, 0.75, 0.12, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-0.38, H * 0.9); g.lineTo(-0.28, H * 1.0); g.lineTo(0.28, H * 1.0); g.lineTo(0.38, H * 0.9); g.closePath(); g.fill();
    g.fillStyle = ink(patch); g.fillRect(0.12, H * 0.38, 0.28, 0.28);
    g.fillStyle = ink(PAL.ink, 'print'); for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * 0.12, H * 0.81, 0.05, 0, 7); g.fill(); }
    g.strokeStyle = ink(PAL.ink, 'print'); g.lineWidth = 0.04; g.beginPath(); g.moveTo(-0.15, H * 0.73); g.quadraticCurveTo(0, H * 0.7, 0.15, H * 0.73); g.stroke();
    g.strokeStyle = ink(PAL.cream, 'print'); g.lineWidth = 0.04; g.setLineDash?.([0.08, 0.06]); g.strokeRect(0.15, H * 0.38 + 0.03, 0.22, 0.22); g.setLineDash?.([]);
    g.fillStyle = ink(PAL.terra, 'print'); g.fillRect(-0.36, H * 0.92, 0.72, 0.06);
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 3, h: H * 1.04, res: 50 });
  const tpl = card(foot(pts), paint, { seed: 1900 + k, pxPerUnit: 52, back: 'mirror' });
  void shade;
  return { tpl, h: H, w: 1.2, solidR: 0.4 };
}

// ---- creatures (cards): sheep (wool scallops, dark face and legs), geese (cream body, ochre beak) ---------------------
export function makeSheep({ card, P2 }, r, k) {
  const wool = [PAL.wool, '#e8dcc0', '#f1e6d0', '#ddd0b4', PAL.wool][k % 5], face = ['#3a2a22', '#4a3428', '#2e2420', '#5a4030', '#3a2a22'][k % 5], dir = k % 2 ? 1 : -1;
  const draw = (g, ink) => {
    g.fillStyle = ink(face); for (const x of [-0.45, -0.15, 0.25, 0.5]) g.fillRect(x - 0.08, 0, 0.17, 0.55);
    const B = new Path2D(); for (const [x, y, rr] of [[-0.5, 0.85, 0.36], [-0.15, 0.98, 0.42], [0.25, 0.95, 0.4], [0.55, 0.8, 0.32], [0.05, 0.7, 0.42], [-0.35, 0.68, 0.32]]) { B.moveTo(x + rr, y); B.arc(x, y, rr, 0, 7); }
    g.fillStyle = ink(wool); g.fill(B);
    g.fillStyle = ink(face); g.beginPath(); g.ellipse(dir * 0.82, 0.98, 0.22, 0.3, dir * 0.5, 0, 7); g.fill();
    g.fillStyle = ink(face); g.beginPath(); g.ellipse(dir * 0.72, 1.18, 0.15, 0.07, dir * -0.5, 0, 7); g.fill();
    g.fillStyle = ink(PAL.cream, 'print'); g.beginPath(); g.arc(dir * 0.88, 1.04, 0.045, 0, 7); g.fill();
  };
  const [pts, paint0] = P2.drawnPiece(draw, { w: 2.3, h: 1.45, res: 70, finish: false });
  const paint = (P) => { paint0(P); P.marks('scallop', { color: P2.shade(wool, -0.25), alpha: 0.45, size: 0.09, region: { x0: -0.8, y0: 0.4, x1: 0.8, y1: 1.4 } }); P.innerShade('#3a2010', { alpha: 0.25, blurPx: 7 }); };
  const tpl = card(foot(pts), paint, { seed: 2000 + k, pxPerUnit: 60, back: 'mirror' });
  return { tpl, h: 1.4, w: 1.9, solidR: 0.45, critter: true };
}
export function makeGoose({ card, P2 }, r, k) {
  const body = [PAL.cream, '#efe6d2', '#e6dac0', '#f3e8d0'][k % 4], dir = k % 2 ? 1 : -1;
  const draw = (g, ink) => {
    g.fillStyle = ink(PAL.ochre); g.fillRect(-0.12, 0, 0.09, 0.35); g.fillRect(0.06, 0, 0.09, 0.35);
    g.fillStyle = ink(body); g.beginPath(); g.ellipse(-dir * 0.05, 0.55, 0.55, 0.3, dir * 0.15, 0, 7); g.fill();
    g.beginPath(); g.moveTo(dir * 0.25, 0.6); g.quadraticCurveTo(dir * 0.55, 0.8, dir * 0.42, 1.15); g.lineTo(dir * 0.28, 1.1); g.quadraticCurveTo(dir * 0.35, 0.8, dir * 0.05, 0.65); g.closePath(); g.fill();
    g.beginPath(); g.arc(dir * 0.38, 1.17, 0.14, 0, 7); g.fill();
    g.fillStyle = ink(PAL.ochre); g.beginPath(); g.moveTo(dir * 0.48, 1.2); g.lineTo(dir * 0.72, 1.14); g.lineTo(dir * 0.48, 1.1); g.closePath(); g.fill();
    g.fillStyle = ink(P2.shade(body, -0.15)); g.beginPath(); g.ellipse(-dir * 0.12, 0.6, 0.32, 0.15, dir * 0.25, 0, 7); g.fill();
    g.fillStyle = ink(PAL.ink, 'print'); g.beginPath(); g.arc(dir * 0.42, 1.21, 0.035, 0, 7); g.fill();
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 1.6, h: 1.4, res: 70 });
  const tpl = card(foot(pts), paint, { seed: 2100 + k, pxPerUnit: 60, back: 'mirror' });
  return { tpl, h: 1.3, w: 1.2, solidR: 0, critter: true };
}
export { rrect };

// ---- hamlet props (cards): barrels, crates, a hand cart, a bench, hens, a flower bed — the focal clusters by roads ----
const WOOD = ['#a8703e', '#b98450', '#94603a', '#c08e56', '#9c6a40'];
export function makeBarrels({ card, P2 }, r, k) {
  const { shade } = P2, w0 = WOOD[k % 5], hoop = '#3e2a1c', n = 2 + (k % 2);
  const bs = Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * 0.62 + (r() - 0.5) * 0.05, h: 0.85 + r() * 0.15, w: 0.56 }));
  const draw = (g, ink) => {
    const B = new Path2D(); for (const b of bs) B.roundRect(b.x - b.w / 2, 0, b.w, b.h, 0.14);
    g.fillStyle = ink(w0); g.fill(B);
    const Hp = new Path2D(); for (const b of bs) for (const y of [0.16, b.h - 0.24]) Hp.rect(b.x - b.w / 2 - 0.01, y, b.w + 0.02, 0.08);
    g.fillStyle = ink(hoop); g.fill(Hp);
    g.fillStyle = ink(shade(w0, 0.25)); g.beginPath(); g.ellipse(bs[0].x, bs[0].h, bs[0].w * 0.42, 0.08, 0, 0, 7); g.fill();
    g.strokeStyle = ink(shade(w0, -0.4), 'print'); g.lineWidth = 0.025; g.beginPath(); for (const b of bs) for (const t of [-0.15, 0.05, 0.22]) { g.moveTo(b.x + t, 0.06); g.quadraticCurveTo(b.x + t * 1.25, b.h / 2, b.x + t, b.h - 0.06); } g.stroke();
    g.fillStyle = ink(k % 2 ? PAL.terra : PAL.teal, 'print'); g.fillRect(bs[n - 1].x - 0.12, bs[n - 1].h * 0.45, 0.24, 0.16);
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: n * 0.7 + 0.3, h: 1.25, res: 70 });
  return { tpl: card(foot(pts), paint, { seed: 2500 + k, pxPerUnit: 60, back: 'mirror' }), h: 1.0, w: n * 0.62, solidR: 0.45 * n };
}
export function makeCrates({ card, P2 }, r, k) {
  const { shade } = P2, w0 = WOOD[(k + 2) % 5];
  const cs = [{ x: -0.36, y: 0, s: 0.7 }, { x: 0.38, y: 0, s: 0.62 }, { x: -0.1, y: 0.68, s: 0.58 }].slice(0, 2 + (k % 2));
  const draw = (g, ink) => {
    g.fillStyle = ink(w0); for (const c of cs) g.fillRect(c.x - c.s / 2, c.y, c.s, c.s);
    g.strokeStyle = ink(shade(w0, -0.45), 'print'); g.lineWidth = 0.04; g.beginPath();
    for (const c of cs) { g.rect(c.x - c.s / 2 + 0.05, c.y + 0.05, c.s - 0.1, c.s - 0.1); g.moveTo(c.x - c.s / 2 + 0.05, c.y + 0.05); g.lineTo(c.x + c.s / 2 - 0.05, c.y + c.s - 0.05); }
    g.stroke();
    g.fillStyle = ink([PAL.red, PAL.gold, '#55704f'][k % 3], 'print'); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(cs[0].x - 0.15 + i * 0.1, cs[0].y + cs[0].s + 0.04, 0.07, 0, 7); g.fill(); }
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 1.6, h: 1.45, res: 70 });
  return { tpl: card(foot(pts), paint, { seed: 2550 + k, pxPerUnit: 60, back: 'mirror' }), h: 1.2, w: 1.4, solidR: 0.6 };
}
export function makeCart({ card, P2 }, r, k) {
  const { shade } = P2, w0 = WOOD[(k + 1) % 5], load = [PAL.gold, PAL.terra, '#7f9468', PAL.ochre][k % 4];
  const draw = (g, ink) => {
    g.fillStyle = ink(shade(w0, -0.2)); g.beginPath(); g.moveTo(0.9, 0.62); g.lineTo(1.55, 0.42); g.lineTo(1.58, 0.52); g.lineTo(0.92, 0.74); g.closePath(); g.fill();   // shaft
    g.fillStyle = ink(load); const L = new Path2D(); for (const [x, y, rr] of [[-0.5, 0.98, 0.3], [-0.1, 1.05, 0.34], [0.32, 0.98, 0.3], [0.62, 0.9, 0.24]]) { L.moveTo(x + rr, y); L.arc(x, y, rr, 0, 7); } g.fill(L);
    g.fillStyle = ink(w0); g.beginPath(); g.moveTo(-0.95, 0.55); g.lineTo(0.95, 0.55); g.lineTo(0.85, 1.0); g.lineTo(-0.85, 1.0); g.closePath(); g.fill();
    g.fillStyle = ink('#3e2a1c'); for (const x of [-0.5, 0.5]) { g.beginPath(); g.arc(x, 0.36, 0.36, 0, 7); g.fill(); }
    g.fillStyle = ink(shade(w0, 0.2)); for (const x of [-0.5, 0.5]) { g.beginPath(); g.arc(x, 0.36, 0.26, 0, 7); g.fill(); }
    g.strokeStyle = ink('#3e2a1c', 'print'); g.lineWidth = 0.05; g.beginPath(); for (const x of [-0.5, 0.5]) for (let s = 0; s < 4; s++) { const a = s * Math.PI / 4; g.moveTo(x - Math.cos(a) * 0.24, 0.36 - Math.sin(a) * 0.24); g.lineTo(x + Math.cos(a) * 0.24, 0.36 + Math.sin(a) * 0.24); } g.stroke();
    g.strokeStyle = ink(shade(w0, -0.45), 'print'); g.lineWidth = 0.035; g.beginPath(); for (const y of [0.7, 0.85]) { g.moveTo(-0.9, y); g.lineTo(0.9, y); } g.stroke();
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 3.4, h: 1.5, res: 60 });
  return { tpl: card(foot(pts), paint, { seed: 2600 + k, pxPerUnit: 56, back: 'mirror' }), h: 1.4, w: 2.5, solidR: 0.9 };
}
export function makeBench({ card, P2 }, r, k) {
  const { shade } = P2, w0 = WOOD[(k + 3) % 5];
  const draw = (g, ink) => {
    g.fillStyle = ink(shade(w0, -0.25)); for (const x of [-0.7, 0.6]) g.fillRect(x, 0, 0.16, 0.5);
    g.fillStyle = ink(w0); g.beginPath(); g.roundRect(-0.85, 0.45, 1.7, 0.16, 0.04); g.fill();
    g.fillStyle = ink(shade(w0, 0.12)); for (const y of [0.78, 1.0]) { g.beginPath(); g.roundRect(-0.85, y, 1.7, 0.15, 0.04); g.fill(); }
    g.fillStyle = ink(shade(w0, -0.25)); for (const x of [-0.75, 0.62]) g.fillRect(x, 0.55, 0.12, 0.62);
    g.fillStyle = ink(PAL.terra, 'print'); g.beginPath(); g.arc(0.3, 0.7, 0.11, 0, 7); g.fill();
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 2, h: 1.3, res: 70 });
  return { tpl: card(foot(pts), paint, { seed: 2650 + k, pxPerUnit: 60, back: 'mirror' }), h: 1.15, w: 1.7, solidR: 0.6 };
}
export function makeHens({ card, P2 }, r, k) {
  const body = [PAL.cream, '#b5532f', '#e8d6b0', '#8a5a3a'][k % 4], dirs = [1, -1].map((d) => d * (k % 2 ? -1 : 1));
  const draw = (g, ink) => {
    const B = new Path2D(), T = new Path2D(), C = new Path2D();
    dirs.forEach((d, i) => { const x = (i - 0.5) * 0.75, s = i ? 0.85 : 1; B.moveTo(x + 0.3 * s, 0.32 * s); B.ellipse(x, 0.32 * s, 0.3 * s, 0.22 * s, 0, 0, 7); B.moveTo(x + d * 0.38 * s, 0.55 * s); B.arc(x + d * 0.26 * s, 0.55 * s, 0.12 * s, 0, 7); T.moveTo(x - d * 0.22 * s, 0.32 * s); T.lineTo(x - d * 0.42 * s, 0.62 * s); T.lineTo(x - d * 0.18 * s, 0.48 * s); T.closePath(); C.moveTo(x + d * 0.3 * s, 0.7 * s); C.arc(x + d * 0.26 * s, 0.68 * s, 0.06 * s, 0, 7); });
    g.fillStyle = ink('#6f8a5e'); g.beginPath(); g.ellipse(0, 0, 0.8, 0.12, 0, 0, Math.PI); g.fill();
    g.fillStyle = ink(P2.shade(body, -0.2)); g.fill(T); g.fillStyle = ink(body); g.fill(B); g.fillStyle = ink('#c23a24'); g.fill(C);
    g.fillStyle = ink(PAL.ochre); g.fillRect(-0.4, 0.04, 0.06, 0.16); g.fillRect(0.34, 0.04, 0.06, 0.14);
    g.fillStyle = ink(PAL.ink, 'print'); dirs.forEach((d, i) => { const x = (i - 0.5) * 0.75, s = i ? 0.85 : 1; g.beginPath(); g.arc(x + d * 0.29 * s, 0.57 * s, 0.025, 0, 7); g.fill(); });
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 1.9, h: 0.95, res: 80 });
  return { tpl: card(foot(pts), paint, { seed: 2700 + k, pxPerUnit: 64, back: 'mirror' }), h: 0.8, w: 1.3, solidR: 0, critter: true };
}
export function makeFlowerBed({ card, P2 }, r, k) {
  const { shade } = P2, w0 = WOOD[(k + 4) % 5], petal = [PAL.red, PAL.cream, PAL.gold, '#d98aa0', PAL.terra][k % 5];
  const draw = (g, ink) => {
    const Lf = new Path2D(); for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7 - 0.5; Lf.moveTo(u * 1.7 + 0.3, 0.55); Lf.ellipse(u * 1.7, 0.55, 0.3, 0.26, 0, 0, 7); }
    g.fillStyle = ink('#55704f'); g.fill(Lf);
    const F = new Path2D(); for (let i = 0; i < 6; i++) { const x = ((i + 0.5) / 6 - 0.5) * 1.6, y = 0.72 + (i % 2) * 0.12; for (let q = 0; q < 5; q++) { const a = q / 5 * Math.PI * 2, fx = x + Math.cos(a) * 0.1, fy = y + Math.sin(a) * 0.1; F.moveTo(fx + 0.09, fy); F.arc(fx, fy, 0.09, 0, 7); } }
    g.fillStyle = ink(petal); g.fill(F);
    g.fillStyle = ink(w0); g.beginPath(); g.roundRect(-1.05, 0, 2.1, 0.4, 0.05); g.fill();
    g.strokeStyle = ink(shade(w0, -0.45), 'print'); g.lineWidth = 0.035; g.beginPath(); for (let x = -0.7; x < 1; x += 0.35) { g.moveTo(x, 0.04); g.lineTo(x, 0.36); } g.stroke();
  };
  const [pts, paint] = P2.drawnPiece(draw, { w: 2.4, h: 1.05, res: 70 });
  return { tpl: card(foot(pts), paint, { seed: 2750 + k, pxPerUnit: 60, back: 'mirror' }), h: 0.95, w: 2.1, solidR: 0.6, flower: true };
}
