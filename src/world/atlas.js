// Pop-up Atlas — one texture atlas for every variant print (lead, performance C8). Baked geometry (bake.js) is remapped
// into it, so a whole chunk draws all its printed faces with ONE material (plus one for the cut-edge sides and one for
// glowing panes) instead of one draw per print. Live (moving) cards keep their own materials: nothing changes on screen.
//   faces: uv -> the print's rect in the atlas (the card's own repeat/offset applied first, so mirrored backs work);
//          uv1 = the original shape-unit uv (the paper fibre normal map keeps its scale); colour = the material's tint.
//   sides: the shared paper map with the card's edge colour as a vertex colour.
import * as THREE from 'three';

export function buildAtlas({ K, paper, lib, W = 4096, H = 2048, pad = 4 }) {
  const imgs = new Map();   // canvas -> { glow: canvas|null, emissive: { color, intensity } }
  const walk = (v, d) => {
    if (!v || d > 7) return;
    if (v.isMaterial) {
      const im = v.map?.image;
      if (im && im.width && v.map !== paper.map && !imgs.has(im)) imgs.set(im, { glow: v.emissiveMap?.image || null, emissive: v.emissiveMap ? { color: v.emissive.clone(), intensity: v.emissiveIntensity } : null });
      return;
    }
    if (Array.isArray(v)) v.forEach((x) => walk(x, d + 1));
    else if (v.isObject3D) v.traverse((o) => { if (o.material) walk(o.material, d + 1); });
    else if (typeof v === 'object' && !v.isTexture) Object.values(v).forEach((x) => walk(x, d + 1));
  };
  walk(lib, 0);
  // shelf packing, tallest first
  const list = [...imgs.keys()].sort((a, b) => b.height - a.height);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  let gv = null, gg = null;
  const rects = new Map(); let x = pad, y = pad, row = 0, emissive = null;
  for (const im of list) {
    if (x + im.width + pad > W) { x = pad; y += row + pad * 2; row = 0; }
    if (y + im.height + pad > H) { console.warn('atlas: full; the rest stay unbatched'); break; }
    g.drawImage(im, x, y);
    // bleed the edge pixels into the padding (mip / filter safety)
    g.drawImage(im, 0, 0, im.width, 1, x, y - pad, im.width, pad); g.drawImage(im, 0, im.height - 1, im.width, 1, x, y + im.height, im.width, pad);
    g.drawImage(im, 0, 0, 1, im.height, x - pad, y, pad, im.height); g.drawImage(im, im.width - 1, 0, 1, im.height, x + im.width, y, pad, im.height);
    const info = imgs.get(im);
    if (info.glow) {
      if (!gv) { gv = document.createElement('canvas'); gv.width = W; gv.height = H; gg = gv.getContext('2d'); gg.fillStyle = '#000'; gg.fillRect(0, 0, W, H); }
      gg.drawImage(info.glow, x, y, im.width, im.height); emissive ||= info.emissive;
    }
    rects.set(im, { u0: x / W, v0: 1 - (y + im.height) / H, du: im.width / W, dv: im.height / H });
    x += im.width + pad * 2; row = Math.max(row, im.height);
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = paper.map.anisotropy || 4;
  const nrm = paper.normalMap.clone(); nrm.channel = 1; nrm.needsUpdate = true;   // fibre on the original uv
  const face = K.paperMaterial({ map: tex, normalMap: nrm, normalScale: 0.7, vertexColors: true });
  face.name = 'atlas faces';
  if (gv) {
    const e = new THREE.CanvasTexture(gv); e.colorSpace = THREE.SRGBColorSpace;
    face.emissiveMap = e; face.emissive.copy(emissive.color); face.emissiveIntensity = emissive.intensity;
    face.userData.setGlow = (v) => { face.emissiveIntensity = v; };
  }
  const side = K.paperMaterial({ map: paper.map, normalMap: paper.normalMap, normalScale: 0.25, vertexColors: true });
  side.name = 'atlas sides';
  const used = (y + row + pad) / H;
  return { rects, face, side, paper, fill: +used.toFixed(2), count: rects.size, total: imgs.size };
}

/** Remap a sliced, world-space geometry of material `mat` into the atlas: returns { geo, mat } or null (not atlased). */
export function toAtlas(atlas, geo, mat) {
  if (!atlas) return null;
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3); for (let k = 0; k < n; k++) { col[k * 3] = mat.color.r; col[k * 3 + 1] = mat.color.g; col[k * 3 + 2] = mat.color.b; }
  if (mat.map === atlas.paper.map) {                       // a cut-edge side: shared fibre map, its own colour
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv1', geo.attributes.uv.clone());
    return { geo, mat: atlas.side };
  }
  const r = mat.map && atlas.rects.get(mat.map.image); if (!r) return null;
  if (mat.emissiveMap && !atlas.face.emissiveMap) return null;
  const uv = geo.attributes.uv, uv1 = uv.clone(), t = mat.map, rep = t.repeat, off = t.offset;
  for (let k = 0; k < n; k++) {
    const u = Math.min(1, Math.max(0, uv.getX(k) * rep.x + off.x)), v = Math.min(1, Math.max(0, uv.getY(k) * rep.y + off.y));
    uv.setXY(k, r.u0 + u * r.du, r.v0 + v * r.dv);
  }
  uv.needsUpdate = true;
  geo.setAttribute('uv1', uv1); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return { geo, mat: atlas.face };
}
