// Pop-up Atlas — buildings (tiles agent): box-fold cottages with a chimney card on the ridge, lit windows (P.glow),
// timber framing, shutters and flower boxes; a prism-fold windmill tower with a pyramid cap and a sails card.
import { PAL, T, EW, rigBox, rigPrism, foot } from './kit.js';

const lerp = (a, b, t) => a + (b - a) * t;
const COTTAGE = [
  { wall: '#efdcb4', timber: '#5a3622', roof: PAL.terra, trim: PAL.teal, door: '#8a4a2a', thatch: false },
  { wall: '#e9cf9e', timber: '#4a2c1a', roof: '#d9a650', trim: PAL.terra, door: PAL.teal, thatch: true },
  { wall: '#f1e2c2', timber: '#6b4128', roof: PAL.rust, trim: '#55704f', door: '#a8452a', thatch: false },
  { wall: '#e5d0a6', timber: '#4a2c1a', roof: '#c9a050', trim: PAL.red, door: '#55704f', thatch: true },
];

function windowPrint(P, P2, x, y, ww, wh, c) {
  const { shade } = P2;
  const frame = (g) => { g.beginPath(); g.roundRect(x - ww / 2, y - wh / 2, ww, wh, ww * 0.12); g.fill(); };
  for (const sd of [-1, 1]) P.layer((g) => { g.fillRect(x + sd * (ww / 2 + 0.02) - (sd < 0 ? ww * 0.42 : 0), y - wh / 2 + 0.04, ww * 0.42, wh - 0.08); }, c.trim, { lip: 0.8, depth: 0.6 });
  P.draw((g) => { g.strokeStyle = P2.rgba(shade(c.trim, -0.45), 0.6); g.lineWidth = 1.6 * P.px; for (const sd of [-1, 1]) for (let i = 1; i < 3; i++) { const x0 = x + sd * (ww / 2 + 0.02) - (sd < 0 ? ww * 0.42 : 0); g.beginPath(); g.moveTo(x0, y - wh / 2 + 0.04 + (wh - 0.08) * i / 3); g.lineTo(x0 + ww * 0.42, y - wh / 2 + 0.04 + (wh - 0.08) * i / 3); g.stroke(); } });
  P.layer(frame, c.timber, { lip: 0.8 });
  const pane = (g) => { g.beginPath(); g.roundRect(x - ww / 2 + 0.08, y - wh / 2 + 0.08, ww - 0.16, wh - 0.16, ww * 0.08); g.fill(); };
  P.draw((g) => { const gr = g.createRadialGradient(x, y, 0.02, x, y, ww * 0.6); gr.addColorStop(0, '#fff0b8'); gr.addColorStop(1, '#f4b85a'); g.fillStyle = gr; pane(g); g.strokeStyle = c.timber; g.lineWidth = 0.06; g.beginPath(); g.moveTo(x, y - wh / 2 + 0.08); g.lineTo(x, y + wh / 2 - 0.08); g.moveTo(x - ww / 2 + 0.08, y); g.lineTo(x + ww / 2 - 0.08, y); g.stroke(); });
  P.glow((g) => { g.globalAlpha = 0.85; pane(g); });
  P.layer((g) => { g.fillRect(x - ww / 2 - 0.08, y - wh / 2 - 0.16, ww + 0.16, 0.14); }, shade(c.timber, 0.25), { lip: 0.9, depth: 0.6 });   // sill
  P.layer((g) => { for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x - ww * 0.35 + i * ww * 0.23, y - wh / 2 - 0.02, 0.07, 0, 7); g.fill(); } }, i2c(c), { lip: 0.8, depth: 0.5 });   // flower box blooms
}
const i2c = (c) => (c.trim === PAL.terra || c.trim === PAL.red ? PAL.cream : PAL.terra);

function frontPaint(P2, c, w, wallH, doorX) {
  const { shade, rgba } = P2;
  return (P) => {
    const { r } = P;
    P.gradient(shade(c.wall, 0.08), shade(c.wall, -0.1), 0.6); P.felt(0.15);
    P.draw((g) => { g.fillStyle = rgba(shade(c.wall, -0.18), 0.5); for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(-w / 2 + r() * w, 0.3 + r() * (wallH - 0.4), 0.09 + r() * 0.06, 0.05, r() * 3, 0, 7); g.fill(); } });
    P.layer((g) => { g.fillRect(-w / 2, 0, w, 0.36); }, shade(c.wall, -0.28), { lip: 0.8 });   // plinth
    P.layer((g) => { g.fillRect(-w / 2, 0.3, 0.2, wallH - 0.3); g.fillRect(w / 2 - 0.2, 0.3, 0.2, wallH - 0.3); g.fillRect(-w / 2, wallH * 0.56, w, 0.14); g.fillRect(-w / 2, wallH - 0.16, w, 0.16); }, c.timber, { lip: 0.8 });
    P.layer((g) => { for (const [x, y] of [[-w / 2 + 0.2, 0.42], [w / 2 - 0.42, 0.42], [-w / 2 + 0.2, wallH * 0.62]]) { g.beginPath(); g.roundRect(x, y, 0.22, 0.17, 0.04); g.fill(); } }, shade(c.wall, -0.15), { lip: 0.7, depth: 0.5 });
    const dw = 0.7, dh = Math.min(1.6, wallH * 0.56);
    P.layer((g) => { g.beginPath(); g.moveTo(doorX - dw / 2, 0.02); g.lineTo(doorX - dw / 2, dh - dw / 2); g.arc(doorX, dh - dw / 2, dw / 2, Math.PI, 0, true); g.lineTo(doorX + dw / 2, 0.02); g.closePath(); g.fill(); }, c.door, { lip: 0.9, rim: 0.25 });
    P.draw((g) => { g.strokeStyle = rgba(shade(c.door, -0.45), 0.6); g.lineWidth = 1.6 * P.px; for (const t of [-0.15, 0.15]) { g.beginPath(); g.moveTo(doorX + t, 0.08); g.lineTo(doorX + t, dh - 0.1); g.stroke(); } g.fillStyle = PAL.gold; g.beginPath(); g.arc(doorX + dw * 0.28, dh * 0.45, 0.05, 0, 7); g.fill(); });
    const wx = doorX > 0 ? -w * 0.2 : w * 0.2;
    windowPrint(P, P2, wx, wallH * 0.34, 0.62, 0.6, c);
    windowPrint(P, P2, doorX > 0 ? w * 0.17 : -w * 0.17, wallH * 0.8, 0.52, 0.44, c);
    // a climbing rose by the door (the story detail)
    const vx = doorX + (doorX > 0 ? -1 : 1) * 0.62;
    P.layer((g) => { P2.fillLimb(g, vx, 0.05, vx + 0.2, wallH * 0.3, vx - 0.05, wallH * 0.52, 0.09, 0.05); for (let i = 0; i < 6; i++) P2.fillLeaf(g, vx + (i % 2 ? 0.04 : -0.04), 0.3 + i * wallH * 0.08, 0.3, i % 2 ? 0.5 : Math.PI - 0.5, 0.35); }, PAL.moss, { lip: 0.7, depth: 0.6 });
    P.layer((g) => { for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(vx + (i % 2 ? 0.14 : -0.12), 0.5 + i * wallH * 0.1, 0.09, 0, 7); g.fill(); } }, c.trim === PAL.terra ? PAL.cream : PAL.terra, { lip: 0.8, depth: 0.5 });
    P.innerShade('#3a2010', { alpha: 0.22, blurPx: 10 });
  };
}
function gablePaint(P2, c, d, wallH, roofH) {
  const { shade } = P2;
  return (P) => {
    P.gradient(shade(c.wall, 0.02), shade(c.wall, -0.16), 0.6); P.felt(0.15);
    const { x0, x1, w: bw } = P.box, cx = (x0 + x1) / 2;
    P.layer((g) => { g.fillRect(x0, 0, bw, 0.36); }, shade(c.wall, -0.3), { lip: 0.6 });
    P.layer((g) => { g.fillRect(x0, wallH - 0.16, bw, 0.16); }, c.timber, { lip: 0.7 });
    P.layer((g) => { g.beginPath(); g.moveTo(x0, wallH); g.lineTo(cx, wallH + roofH); g.lineTo(x1, wallH); g.lineWidth = 0.16; g.stroke(); }, c.timber, { lip: 0.6 });
    P.layer((g) => { g.beginPath(); g.arc(cx, wallH + roofH * 0.38, 0.3, 0, 7); g.fill(); }, c.timber, { lip: 0.8 });
    P.draw((g) => { g.fillStyle = '#f7cf78'; g.beginPath(); g.arc(cx, wallH + roofH * 0.38, 0.2, 0, 7); g.fill(); });
    P.glow((g) => { g.globalAlpha = 0.7; g.beginPath(); g.arc(cx, wallH + roofH * 0.38, 0.2, 0, 7); g.fill(); });
    windowPrint(P, P2, cx, wallH * 0.45, 0.6, 0.6, c);
    P.innerShade('#3a2010', { alpha: 0.28, blurPx: 10 });
  };
}
function roofPaint(P2, c) {
  const { shade, rgba } = P2;
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(c.roof, 0.08), shade(c.roof, -0.12), 0.4); P.felt(0.15);
    if (c.thatch) {
      const rows = 4, rh = box.h / rows;
      for (let k = 0; k < rows; k++) {
        const yb = box.y0 + k * rh;
        P.layer((g) => { g.beginPath(); g.moveTo(box.x0 - 0.1, box.y1 + 1); g.lineTo(box.x0 - 0.1, yb + rh * 0.2); for (let x = box.x0; x < box.x1 + 0.4; x += 0.5) g.quadraticCurveTo(x + 0.25, yb - rh * 0.12, x + 0.5, yb + rh * 0.2); g.lineTo(box.x1 + 0.6, box.y1 + 1); g.closePath(); g.fill(); }, k % 2 ? shade(c.roof, 0.06) : shade(c.roof, -0.04), { rim: 0.25, lip: 0.6, depth: 0.8 });
        P.draw((g) => { g.strokeStyle = rgba(shade(c.roof, -0.38), 0.45); g.lineWidth = 1.6 * P.px; for (let i = 0; i < 30; i++) { const x = box.x0 + r() * box.w, y = yb + rh * (0.15 + r() * 0.7); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 0.08, y + rh * 0.45); g.stroke(); } });
      }
    } else P2.scallopTiles(P, box, { color: c.roof, rows: 5 });
    P.innerShade('#3a1608', { alpha: 0.25, blurPx: 8 });
  };
}

export function makeCottage({ K, P2, paper, card }, r, k, THREE) {
  const c = COTTAGE[k % COTTAGE.length], w = lerp(2.9, 3.4, r()), d = lerp(2.4, 2.8, r()), wallH = lerp(2.8, 3.1, r()), roofH = lerp(2.1, 2.5, r()), over = 0.24;
  const doorX = (k % 2 ? 1 : -1) * w * 0.22;
  const tpl = K.boxFold({ w, d, wallH, roofH, overhang: over, paper, seed: 2200 + k * 11, thickness: T, edgeWidth: EW,
    paints: { front: frontPaint(P2, c, w, wallH, doorX), gable: gablePaint(P2, c, d, wallH, roofH), roof: roofPaint(P2, c) }, print: { pxPerUnit: 42 } });
  tpl.traverse((o) => { if (o.isMesh) { o.userData = {}; o.castShadow = o.receiveShadow = true; } });
  // the chimney: a brick column card on the ridge frame (rides the roof, upright), with a cap; a marker at its top
  const ch = 1.4, cw = 0.55, cx = (k % 2 ? -1 : 1) * w * 0.24;
  const chim = card(foot([[-cw / 2, 0], [cw / 2, 0], [cw / 2, ch], [cw / 2 + 0.1, ch], [cw / 2 + 0.1, ch + 0.22], [-cw / 2 - 0.1, ch + 0.22], [-cw / 2 - 0.1, ch], [-cw / 2, ch]]), (P) => {
    P.gradient(P2.shade('#a8584a', 0.08), P2.shade('#a8584a', -0.15), 0.5); P.felt(0.15);
    P.layer((g) => { for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { g.fillStyle = [P2.shade('#a8584a', 0.15), P2.shade('#a8584a', -0.1)][(i + j) % 2]; g.beginPath(); g.roundRect(-cw / 2 + 0.03 + j * cw / 2 + (i % 2) * 0.1 - 0.05, 0.05 + i * 0.24, cw / 2 - 0.06, 0.19, 0.03); g.fill(); } }, '#a8584a', { lip: 0.7, depth: 0.5 });
    P.layer((g) => { g.fillRect(-cw / 2 - 0.1, ch, cw + 0.2, 0.22); }, '#5a3622', { lip: 0.8 });
  }, { seed: 2300 + k, pxPerUnit: 48, back: 'mirror' });
  chim.position.set(cx, -0.75, 0.02);
  tpl.userData = {};   // boxFold keeps Object3D refs here: clone() would JSON-serialise the whole tree
  const ridge = tpl.children[3].children[2];
  ridge.add(chim);
  const top = new THREE.Object3D(); top.name = 'chimneyTop'; top.position.set(cx, -0.75 + ch + 0.25, 0); ridge.add(top);
  return { tpl, rig: rigBox(d, roofH), h: wallH + roofH, w, d, solidR: Math.max(w, d) * 0.55, house: true };
}

export function makeWindmill({ K, P2, paper, card }, r, k, THREE) {
  const { shade, rgba } = P2, wall = ['#efdcb4', '#e9d2a4', '#f1e2c2'][k % 3], roof = [PAL.terra, PAL.rust, '#c9a050'][k % 3], sail = [PAL.cream, '#efe0c0', PAL.gold][k % 3];
  const R = 1.55, n = 8, h = lerp(5.4, 6.0, r()), fp = Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + Math.PI / n - (i / n) * Math.PI * 2; return [Math.cos(a) * R, Math.sin(a) * R]; });
  const wallPaint = (i) => (P) => {
    const { box } = P;
    P.gradient(shade(wall, 0.06 - (i % 3) * 0.04), shade(wall, -0.12 - (i % 3) * 0.04), 0.6); P.felt(0.15);
    P.layer((g) => { g.fillRect(box.x0, 0, box.w, 0.5); }, shade(wall, -0.3), { lip: 0.7 });
    P.layer((g) => { for (let s = 0; s < 4; s++) { g.beginPath(); g.roundRect(box.x0 + 0.05 + (s % 2) * box.w * 0.35, 0.65 + s * h * 0.2, box.w * 0.35, 0.2, 0.05); g.fill(); } }, shade(wall, -0.12), { lip: 0.6, depth: 0.5 });
    P.layer((g) => { g.fillRect(box.x0, h - 0.3, box.w, 0.3); }, '#5a3622', { lip: 0.8 });
    if (i === 0) {
      const cx = box.x0 + box.w / 2;
      P.layer((g) => { g.beginPath(); g.moveTo(cx - 0.36, 0.02); g.lineTo(cx - 0.36, 1.2); g.arc(cx, 1.2, 0.36, Math.PI, 0, true); g.lineTo(cx + 0.36, 0.02); g.closePath(); g.fill(); }, PAL.teal, { lip: 0.9, rim: 0.25 });
      P.layer((g) => { g.beginPath(); g.roundRect(cx - 0.3, h * 0.55, 0.6, 0.7, 0.3); g.fill(); }, '#5a3622', { lip: 0.8 });
      P.draw((g) => { g.fillStyle = '#f7cf78'; g.beginPath(); g.roundRect(cx - 0.2, h * 0.55 + 0.1, 0.4, 0.5, 0.2); g.fill(); });
      P.glow((g) => { g.globalAlpha = 0.85; g.beginPath(); g.roundRect(cx - 0.2, h * 0.55 + 0.1, 0.4, 0.5, 0.2); g.fill(); });
    }
    P.draw((g) => { g.strokeStyle = rgba(shade(wall, -0.4), 0.3); g.lineWidth = 1.5 * P.px; g.beginPath(); g.moveTo(box.x0 + 0.02, 0.5); g.lineTo(box.x0 + 0.02, h - 0.3); g.stroke(); });
  };
  const roofPaintFn = (P) => { P.gradient(shade(roof, 0.1), shade(roof, -0.15), 0.4); P.felt(0.15); P2.scallopTiles(P, P.box, { color: roof, rows: 3 }); };
  const tpl = K.prismFold(fp, { h, roof: 'pyramid', roofH: 2.2, paper, seed: 2400 + k * 17, thickness: T, edgeWidth: EW, paints: { wall: Array.from({ length: n }, (_, i) => wallPaint(i)), roof: roofPaintFn }, print: { pxPerUnit: 36 } });
  tpl.traverse((o) => { if (o.isMesh) { o.userData = {}; o.castShadow = o.receiveShadow = true; } });
  const rig = rigPrism(tpl);
  tpl.userData = {};
  // the sails: one card of four fat lattice blades (printed lattice), a hub; it stands just in front of the tower top
  const L = 3.2, bw = 0.85;
  const [spts, spaint] = P2.drawnPiece((g, ink) => {
    g.translate(0, L + 0.2);
    for (let b = 0; b < 4; b++) { g.save(); g.rotate(b * Math.PI / 2 + Math.PI / 4 + k * 0.25); g.fillStyle = ink(sail); g.beginPath(); g.roundRect(0.25, -bw / 2, L - 0.25, bw, 0.12); g.fill(); g.restore(); }
    g.fillStyle = ink('#5a3622'); g.beginPath(); g.arc(0, 0, 0.42, 0, 7); g.fill();
    g.strokeStyle = ink(shade(sail, -0.45), 'print'); g.lineWidth = 0.06;
    for (let b = 0; b < 4; b++) { g.save(); g.rotate(b * Math.PI / 2 + Math.PI / 4 + k * 0.25); g.beginPath(); for (let t = 0.7; t < L; t += 0.42) { g.moveTo(t, -bw / 2 + 0.08); g.lineTo(t, bw / 2 - 0.08); } g.moveTo(0.4, 0); g.lineTo(L - 0.1, 0); g.stroke(); g.restore(); }
    g.fillStyle = ink(PAL.terra, 'print'); for (let b = 0; b < 4; b++) { const a = b * Math.PI / 2 + Math.PI / 4 + k * 0.25; g.beginPath(); g.arc(Math.cos(a) * (L - 0.3), Math.sin(a) * (L - 0.3), 0.13, 0, 7); g.fill(); }
  }, { w: 2 * L + 0.4, h: 2 * L + 0.4, res: 24 });
  // drawnPiece draws in a box with the base on y = 0: shift the outline so the hub sits at the origin
  const sails = card(spts.map(([x, y]) => [x, y]), spaint, { seed: 2450 + k, pxPerUnit: 30, back: 'mirror', folds: [] });
  sails.position.set(0, h - 0.6 - (L + 0.2), 0.45);
  tpl.add(sails);
  void THREE;
  return { tpl, rig, h: h + 2.2, w: 2 * R, solidR: R + 0.2, landmark: true };
}
