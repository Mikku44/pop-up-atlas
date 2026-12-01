// Pop-up Atlas — chunk merging of baked tiles (lead, performance C8). Baked tiles (bake.js) are merged again across a
// CHUNK of N x N tiles: one mesh per material per chunk, one shadow proxy per chunk. Per-tile baked meshes stay as the
// fallback: they show while their chunk is dirty (a member rose, folded or left) and hide once the chunk is rebuilt.
// Rebuilds wait until the chunk has been calm for `calm` s and run at most one per `gap` s live (no hitch bursts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function freeArray() { this.array = new this.array.constructor(0); }

export function createChunks(scene, { N = 4, calm = 1.0, gap = 0.45 } = {}) {
  const chunks = new Map(); let wait = 0;
  const keyOf = (rec) => `${Math.floor(rec.cell.i / N)},${Math.floor(rec.cell.j / N)}`;
  const get = (rec) => { const k = keyOf(rec); let c = chunks.get(k); if (!c) { c = { k, members: new Set(), group: null, dirty: false, calm: 0 }; chunks.set(k, c); } return c; };
  function drop(c) {
    if (!c.group) return;
    scene.remove(c.group); c.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); c.group = null;
    for (const m of c.members) if (m.baked) m.baked.visible = true;
  }
  function baked(rec) { const c = get(rec); drop(c); c.members.add(rec); c.dirty = true; c.calm = 0; }
  function left(rec) { const c = chunks.get(keyOf(rec)); if (!c || !c.members.has(rec)) return; drop(c); c.members.delete(rec); c.dirty = c.members.size > 0; c.calm = 0; if (!c.members.size) chunks.delete(c.k); }
  function rebuild(c) {
    const by = new Map();
    for (const m of c.members) { if (!m.baked) continue; for (const o of m.baked.children) { if (!o.isMesh) continue; let b = by.get(o.userData.k); if (!b) { b = { mat: o.material, geos: [], shadow: o.userData.k === 'shadow' }; by.set(o.userData.k, b); } b.geos.push(o.geometry); } }
    const g = new THREE.Group(); g.name = 'chunk ' + c.k; g.matrixAutoUpdate = false;
    for (const b of by.values()) {
      const geo = b.geos.length === 1 ? b.geos[0].clone() : mergeGeometries(b.geos, false); if (!geo) continue;
      geo.computeBoundingSphere();
      for (const a of Object.values(geo.attributes)) a.onUpload(freeArray);   // the GPU copy is enough: free the CPU arrays
      const mesh = new THREE.Mesh(geo, b.mat); mesh.matrixAutoUpdate = false;
      if (b.shadow) { mesh.castShadow = true; mesh.layers.set(1); } else { mesh.receiveShadow = true; mesh.layers.set(0); }
      g.add(mesh);
    }
    scene.add(g); g.updateMatrixWorld(true); c.group = g; c.dirty = false;
    for (const m of c.members) if (m.baked) m.baked.visible = false;
  }
  function update(dt, budget = true) {
    wait -= dt;
    for (const c of chunks.values()) {
      if (!c.dirty) continue; c.calm += dt;
      if (!budget || (c.calm >= calm && wait <= 0)) { rebuild(c); wait = gap; if (budget) break; }
    }
  }
  function reset() { for (const c of chunks.values()) drop(c); chunks.clear(); wait = 0; }
  return { baked, left, update, reset, chunks };
}
