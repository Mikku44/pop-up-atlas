// Pop-up Atlas — static baking of settled tiles (lead, performance C8).
// A tile whose pieces are all at rest is baked into ONE mesh per material (world-space geometry, vertex ranges sliced
// from the cards' non-indexed ExtrudeGeometry groups), its live hinge groups hidden. Any change (rise, fold) unbakes it
// first. Materials are bucketed by what they draw (map, colour, emissive), so crossed trees' cloned half materials
// share a bucket. Meshes marked userData.noBake (or under a node marked so: a turning windmill sail) stay live.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toAtlas } from './atlas.js';

const keyOf = (m) => [m.type, m.map?.uuid, m.normalMap?.uuid, m.emissiveMap?.uuid, m.color?.getHexString(), m.side, m.transparent, m.alphaTest, m.vertexColors, m.userData?.bakeKey ?? ''].join('|');
const SHADOW_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

function slice(geo, start, count, mw, sway) {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = geo.attributes[name]; if (!a) return null;
    g.setAttribute(name, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize));
  }
  g.applyMatrix4(mw);
  const sw = new Float32Array(count * 4); for (let k = 0; k < count; k++) sw.set(sway, k * 4);
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 4));
  return g;
}

export function bakeTile(rec, scene, atlas = null) {
  if (rec.baked) return rec.baked;
  const buckets = new Map(), live = [];
  rec.t.group.updateMatrixWorld(true);
  let ok = true;
  const shadowGeos = [];
  for (const h of rec.t.pieces) {
    let noBake = false;
    // wind: the hinge leans its card toward local -z by `sway`; a point at height y moves y * sway that way
    const yaw = h.group.rotation.y, amp = h.swayAmp && h.p > 0.5 ? h.swayAmp : 0;
    const sway = [-Math.sin(yaw) * amp, -Math.cos(yaw) * amp, h.group.position.x, h.group.position.z];
    h.group.traverse((o) => {
      if (!ok) return;
      for (let q = o; q && q !== h.group.parent; q = q.parent) if (q.userData?.noBake) { noBake = true; break; }
      if (noBake || !o.isMesh || !o.visible) return;
      if (o.geometry.index || !o.geometry.attributes.uv) { ok = false; return; }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const groups = o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: o.geometry.attributes.position.count, materialIndex: 0 }];
      for (const gr of groups) {
        const mat = mats[gr.materialIndex ?? 0]; if (!mat) continue;
        const piece = slice(o.geometry, gr.start, gr.count, o.matrixWorld, sway); if (!piece) { ok = false; return; }
        if (o.castShadow) { const sg = new THREE.BufferGeometry(); sg.setAttribute('position', piece.attributes.position); shadowGeos.push(sg); }
        const at = toAtlas(atlas, piece, mat);           // atlased: one shared material for every print
        const m2 = at ? at.mat : mat, k = (at ? 'atlas:' + m2.uuid : keyOf(mat)) + '|' + (o.castShadow ? 1 : 0);
        let b = buckets.get(k); if (!b) { b = { mat: m2, geos: [], cast: o.castShadow }; buckets.set(k, b); }
        b.geos.push(at ? at.geo : piece);
      }
    });
    if (noBake) live.push(h);
  }
  if (!ok) return null;
  const group = new THREE.Group(); group.name = 'baked ' + rec.key;
  const flat = rec.t.pieces.every((h) => h.p < 0.02);
  for (const [k, b] of buckets) {
    const geo = mergeGeometries(b.geos, false); if (!geo) continue;
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, b.mat); mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    mesh.layers.set(0); mesh.userData.k = k; group.add(mesh);
  }
  // one depth-only mesh casts the whole tile's shadow (layer 1: only the key light's shadow camera sees it)
  if (shadowGeos.length && !flat) {
    const sgeo = mergeGeometries(shadowGeos, false);
    if (sgeo) { sgeo.computeBoundingSphere(); const sm = new THREE.Mesh(sgeo, SHADOW_MAT); sm.castShadow = true; sm.layers.set(1); sm.matrixAutoUpdate = false; sm.userData.k = 'shadow'; group.add(sm); }
  }
  for (const h of rec.t.pieces) if (!live.includes(h)) h.group.visible = false;
  for (const b of buckets.values()) b.geos.forEach((g) => g.dispose());
  rec.t.group.add(group); group.updateMatrixWorld(true);
  // the baked meshes are in world space but live under the tile group: cancel the group's own transform
  group.matrixAutoUpdate = false; group.matrix.copy(rec.t.group.matrixWorld).invert(); group.matrixWorldNeedsUpdate = true;
  rec.baked = group; rec.live = live;
  return group;
}

export function unbakeTile(rec) {
  if (!rec.baked) return;
  rec.t.group.remove(rec.baked);
  rec.baked.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  rec.baked = null;
  for (const h of rec.t.pieces) h.group.visible = true;
}
