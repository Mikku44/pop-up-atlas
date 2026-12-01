// Pop-up Atlas — AREA NAMES (user request 2026-11-26: "add text for each area").
// The page is divided into areas of 3 × 3 map tiles (30 m). Once an area's tiles are built, it is named after its
// dominant biome (seeded: an area always has the same name) and the name pops up on a PAPER BANNER: a cream ribbon
// cartouche with swallowtail ends on two wooden posts, printed in italic atlas ink, standing on a clear spot of that
// biome near the area's centre. Like every piece it rises on a hinge (same spring, same page-flip sound) when the
// walker comes within RISE m and folds flat when he leaves. ?lang=th prints Thai names.
import * as THREE from 'three';
import { makeSpring } from './motion.js';

const N = 3, S = 10, SHOW = 60, DROP = 95, RISE = 30, FOLD = 38;
const EN = {
  forest: [['Bramble', 'Hollow', 'Fox', 'Lantern', 'Moss', 'Whisper', 'Elder', 'Amber', 'Owl', 'Thorn'], ['wood', ' Woods', ' Thicket', ' Grove', ' Forest']],
  meadow: [['Buttercup', 'Clover', 'Hare', 'Thistle', 'Windy', 'Sorrel', 'Larkspur', 'Daisy'], [' Meadow', ' Lea', ' Green', ' Downs']],
  hills: [['Ochre', "Shepherd's", 'Cobble', 'Kestrel', 'Fold', 'Tumble', 'Heron'], [' Hills', ' Fells', ' Rise', ' Knolls']],
  village: [['Little ', 'Upper ', 'Lower ', 'Old ', ''], ['Pennywick', 'Thimbleton', 'Ashby', 'Kettleford', 'Millbrook', 'Wrenfield', 'Candlecombe']],
  fields: [['Barley', 'Golden', 'Haystack', 'Furrow', 'Oatmeal', 'Sunny'], [' Fields', ' Acres', ' Farm', ' Strips']],
  orchard: [['Pippin', 'Russet', 'Cider', 'Plum', 'Quince', 'Honey'], [' Orchard', ' Garden', ' Rows']],
};
const TH = {
  forest: [['ป่า'], ['หมอกจาง', 'จิ้งจอก', 'ตะเกียง', 'มอสเขียว', 'กระซิบ', 'นกฮูก', 'หนามแดง']],
  meadow: [['ทุ่ง'], ['ดอกเหลือง', 'โคลเวอร์', 'กระต่าย', 'ลมโชย', 'เดซี่']],
  hills: [['เนิน'], ['ดินเหลือง', 'คนเลี้ยงแกะ', 'เหยี่ยว', 'หินกลม', 'นกกระสา']],
  village: [['หมู่บ้าน'], ['เพนนีวิก', 'ทิมเบิลตัน', 'แอชบี', 'มิลล์บรูก', 'เรนฟิลด์']],
  fields: [['นา'], ['ข้าวบาร์เลย์', 'รวงทอง', 'กองฟาง', 'แดดอุ่น']],
  orchard: [['สวน'], ['แอปเปิลแดง', 'พลัม', 'น้ำผึ้ง', 'ไซเดอร์']],
};
const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function createLabels({ K, paper, scene, wfc, stream, sound = null, seed = 7 }) {
  const th = new URLSearchParams(location.search).get('lang') === 'th', NAMES = th ? TH : EN;
  const areas = new Map();
  function nameFor(I, J, biome) {
    const [a, b] = NAMES[biome];
    // deterministic: an area always carries the same name (also when he walks back to it)
    const r1 = hash(I, J, seed), r2 = hash(J, I, seed + 7);
    return th ? `${a[0]}${b[Math.floor(r2 * b.length)]}` : `${a[Math.floor(r1 * a.length)]}${b[Math.floor(r2 * b.length)]}`;
  }
  // the banner: one card (ribbon + swallowtails + posts), printed with the name
  function banner(text) {
    const fontU = th ? 0.62 : 0.6, g0 = document.createElement('canvas').getContext('2d');
    g0.font = th ? '100px "Noto Serif Thai", "Sarabun", Tahoma, serif' : 'italic 100px Georgia, "Times New Roman", serif';
    const tw = g0.measureText(text).width / 100 * fontU * (th ? 1 : 1.08), w = tw + 1.3, h = 1.05, y0 = 2.3, tail = 0.55, pw = 0.13;
    const L = -w / 2, R = w / 2, pl = L + 0.45, pr = R - 0.45;
    const pts = [[pl - pw / 2, 0], [pl + pw / 2, 0], [pl + pw / 2, y0], [pr - pw / 2, y0], [pr - pw / 2, 0], [pr + pw / 2, 0], [pr + pw / 2, y0 - 0.12],
      [R, y0 - 0.12], [R + tail, y0 - 0.12], [R + tail * 0.55, y0 + h * 0.4], [R + tail, y0 + h * 0.9], [R, y0 + h * 0.9], [R, y0 + h],
      [L, y0 + h], [L, y0 + h * 0.9], [L - tail, y0 + h * 0.9], [L - tail * 0.55, y0 + h * 0.4], [L - tail, y0 - 0.12], [L, y0 - 0.12],
      [pl - pw / 2, y0 - 0.12]];
    const paint = (P) => {
      const { g } = P;
      P.fill('#ead9b6');
      P.layer((gg) => { gg.fillStyle = '#7a4a2a'; gg.fillRect(pl - pw / 2, 0, pw, y0); gg.fillRect(pr - pw / 2, 0, pw, y0); }, '#7a4a2a', { lip: 0.6 });
      P.layer((gg) => { gg.fillStyle = '#d9c39a'; gg.beginPath(); for (const [a, b] of [[R, R + tail], [L, L - tail]]) { gg.moveTo(a, y0 - 0.12); gg.lineTo(b, y0 - 0.12); gg.lineTo(a + (b - a) * 0.55, y0 + h * 0.4); gg.lineTo(b, y0 + h * 0.9); gg.lineTo(a, y0 + h * 0.9); gg.closePath(); } gg.fill(); }, '#d9c39a');
      P.layer((gg) => { gg.fillStyle = '#f4e9d0'; gg.fillRect(L, y0, w, h); }, '#f4e9d0', { lip: 1, shadow: 1 });
      P.draw(() => {   // ink: a fine double rule round the field and the name, in pixel space (the print is y-up)
        const m = g.getTransform(), X = (x) => m.a * x + m.e, Y = (y) => m.d * y + m.f, k = m.a;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.strokeStyle = 'rgba(58,38,24,0.75)'; g.lineWidth = Math.max(1, 0.03 * k);
        g.strokeRect(X(L + 0.12), Y(y0 + h - 0.12), (w - 0.24) * k, (h - 0.24) * k);
        g.lineWidth = Math.max(1, 0.015 * k); g.strokeRect(X(L + 0.2), Y(y0 + h - 0.2), (w - 0.4) * k, (h - 0.4) * k);
        g.fillStyle = '#3a2618'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = (th ? '' : 'italic ') + Math.round(fontU * k) + 'px ' + (th ? '"Noto Serif Thai", "Sarabun", Tahoma, serif' : 'Georgia, "Times New Roman", serif');
        if ('letterSpacing' in g) g.letterSpacing = Math.round(0.04 * k) + 'px';
        g.fillText(text, X(0), Y(y0 + h * 0.48));
      });
      P.innerShade('#3a2010', { alpha: 0.22, blurPx: 8 });
    };
    const card = K.makeCard(pts, { paint, paper, thickness: 0.07, edgeWidth: 0.06, pxPerUnit: 70, back: 'kraft', seed: text.length * 97 });
    card.userData.post = pr;   // the posts stand at x = ±pr (card units)
    return card;
  }
  function spot(cs, cx, cz) {
    // a clear spot of that biome near the centroid: off water and solids, and SEEN — no tall piece standing between it
    // and the camera (the camera looks from +z): the fewer tall pieces in that corridor, the better
    const tall = [];
    for (const rec of stream.tiles.values()) for (const h of rec.t.pieces) if ((h.size ?? 0) >= 0.42) tall.push([h.x, h.z]);
    let best = null, bs = Infinity;
    for (const [i, j] of cs) for (const [u, v] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7], [0.5, 0.2], [0.5, 0.8]]) {
      const x = (i + u) * S, z = (j + v) * S;
      if (stream.blocked(x, z, 2.2) || stream.blocked(x - 2.5, z, 1.2) || stream.blocked(x + 2.5, z, 1.2)) continue;
      let hidden = 0; for (const [tx, tz] of tall) if (Math.abs(tx - x) < 4 && tz - z > -0.5 && tz - z < 9) hidden++;
      const score = hidden * 10 + Math.hypot(x - cx, z - cz) * 0.08;
      if (score < bs) { bs = score; best = [x, z]; }
    }
    return best;
  }
  function make(I, J) {
    const count = {}, cells = {};
    for (let i = I * N; i < I * N + N; i++) for (let j = J * N; j < J * N + N; j++) {
      const c = wfc.get(i, j); if (!c || !stream.tileAt((i + 0.5) * S, (j + 0.5) * S)) return null;   // not collapsed / built yet
      const b = c.tile.biome; count[b] = (count[b] || 0) + 1; (cells[b] ||= []).push([i, j]);
    }
    const biome = Object.keys(count).sort((p, q) => count[q] - count[p])[0];
    if (count[biome] < 4) return { none: true };
    const cs = cells[biome], cx = cs.reduce((s, [i]) => s + (i + 0.5) * S, 0) / cs.length, cz = cs.reduce((s, [, j]) => s + (j + 0.5) * S, 0) / cs.length;
    const at = spot(cs, cx, cz); if (!at) return { none: true };
    const text = nameFor(I, J, biome), card = banner(text);
    card.scale.setScalar(1.4);   // names read at the play camera
    card.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.layers.enable(1); } });
    const h = K.hinge(card, { at: new THREE.Vector3(at[0], 0.02, at[1]), yaw: (hash(I, J, seed + 3) - 0.5) * 0.3, open: 0, size: 0.45, rest: (hash(J, I, 5) - 0.5) * 0.05 });
    h.spring = makeSpring(0.45, I * 7 + J); h.reset(0); h.size = 0.45; h.x = at[0]; h.z = at[1];
    h.onStart = (hh) => sound?.flap({ size: 0.45, up: hh.open === 1, key: 'label' + I + ',' + J, x: at[0], z: at[1] });
    scene.add(h.group);
    const px = card.userData.post * 1.4; stream.solid?.(at[0] - px, at[1], 0.3); stream.solid?.(at[0] + px, at[1], 0.3);   // the two posts (yaw ≤ ±0.15: close enough)
    return { h, card, text, biome, x: at[0], z: at[1] };
  }
  let t = 0;
  function update(dt, x, z, force = false) {
    t -= dt; if (t > 0 && !force) return; t = 0.25;
    const I0 = Math.floor(x / (N * S)), J0 = Math.floor(z / (N * S));
    for (let I = I0 - 2; I <= I0 + 2; I++) for (let J = J0 - 2; J <= J0 + 2; J++) {
      const k = I + ',' + J; if (areas.has(k)) continue;
      if (Math.hypot((I + 0.5) * N * S - x, (J + 0.5) * N * S - z) > SHOW) continue;
      const a = make(I, J); if (a) areas.set(k, a);
    }
    for (const [k, a] of areas) {
      if (a.none) continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d > DROP && a.h.p < 0.001) { drop(a); areas.delete(k); continue; }
      const want = d < RISE ? 1 : d > FOLD ? 0 : a.h.open;
      if (want !== a.h.open) a.h.set(want, want ? 0.05 : 0);
    }
  }
  function drop(a) { scene.remove(a.h.group); a.card.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); }); } }); }
  function step(dt) { for (const a of areas.values()) if (!a.none) a.h.update(dt); }
  function reset() { for (const a of areas.values()) if (!a.none) drop(a); areas.clear(); }
  /** the area the walker is in (name + biome), for captures */
  const here = (x, z) => areas.get(Math.floor(x / (N * S)) + ',' + Math.floor(z / (N * S))) || null;
  return { update, step, reset, here, areas };
}
