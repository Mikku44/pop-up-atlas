// Pop-up Atlas — Blender glTF -> kit paper (owned by the `blender` agent; used by hero/traveller.js and world/landmarks.js).
// Swaps the glTF PBR materials for the kit's paper material (K.paperMaterial: dead-matte wrap Lambert, the world's
// coloured shadow leak, soft shadows) keeping the baked print atlas as `map`, adds the stock's fibre normal map on a
// second UV set in card units (uv1 = the card's local x + z, y), carries an emissive mask over (lit panes glow
// #ffc46a), parses the `card` extras (outline + thickness, for K.cardClips) and turns shadows on.
export function paperize(root, { THREE, K, paper }, { glow = '#ffc46a', glowIntensity = 0.9, normalScale = 0.55 } = {}) {
  const nrm = paper.normalMap.clone(); nrm.channel = 1; nrm.needsUpdate = true;
  const mats = new Map();
  const paperFor = (src) => {
    const key = src.name || 'paper';
    if (mats.has(key)) return mats.get(key);
    const map = src.map; if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = paper.map.anisotropy; }
    const m = K.paperMaterial({ map, normalMap: nrm, normalScale });
    if (src.emissiveMap) { m.emissiveMap = src.emissiveMap; m.emissiveMap.colorSpace = THREE.SRGBColorSpace; m.emissive.set(glow); m.emissiveIntensity = glowIntensity; }
    m.name = key; mats.set(key, m); return m;
  };
  root.traverse((o) => {
    for (const k of ['card', 'landmark', 'traveller']) if (typeof o.userData[k] === 'string') o.userData[k] = JSON.parse(o.userData[k]);
    if (!o.isMesh) return;
    const old = o.material; o.material = paperFor(old); if (old !== o.material) old.dispose();
    const pos = o.geometry.attributes.position, uv1 = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv1[i * 2] = pos.getX(i) + pos.getZ(i); uv1[i * 2 + 1] = pos.getY(i); }
    o.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
    o.castShadow = true; o.receiveShadow = true;
  });
  return mats;
}
