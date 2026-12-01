// Pop-up Atlas — Blender-authored LANDMARKS (owned by the `blender` agent; blender/landmarks.py -> public/models/landmarks.glb).
// CONTRACT: export async function preloadLandmarks(ctx) -> lib, where lib.kinds = ['windmill', 'tower'] and
//   lib.make(kind, rnd) -> { node: THREE.Group (stands on y = 0, faces +z, its own fold clip driven by
//   node.userData.follow(p) with p 0 flat .. 1 standing), height, solidR, solid }  — the tiles agent puts node on a hinge().
//
// Each landmark is a pop-up box net: the front panel lies in z = 0 with its base on y = 0 (the fold line, so a kit
// hinge() at the node's origin lays it face-up on the page) and the volume is BEHIND it (z < 0). Every other panel
// hangs on the edge it shares with its parent panel; the Blender action `fold_<kind>` keys each hinge from flat (t = 0,
// the whole net lies in the front's plane) to standing (t = 1 s). The walls lead: side walls p 0.05-0.40, back halves
// 0.20-0.52; the roof waits for them: the front gable stays in the front's plane until p 0.45 then tips in (to 0.90),
// the side and back roof flaps start folded down onto the OUTSIDE of their walls and swing out, up and in
// (0.45-0.95 / 0.52-0.97); so no cone stands over a flat body and no panel passes through another. follow(p) samples that clip at t = p
// (p clamped to 0..1: the hinge spring's overshoot only moves the front). Folded flat the net is wider than the
// standing piece: windmill ~11.4 x 7.5, tower ~10 x 9.6 (x by y in the front's plane) — give it room on the tile.
//   solid = [x, z, r] in the node's local frame (the footprint's centre is behind the front: z < 0); solidR = r.
// The windmill's sail B fans out from over sail A at p 0.55-0.90 (in the clip); the sails (node `windmill_sails`)
// turn slowly about the front's normal once the cap has closed (p > 0.95), advanced per rendered frame (deterministic).
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { paperize } from '../hero/gltf-paper.js';

export async function preloadLandmarks({ THREE, K, paper }) {
  const none = { kinds: [], make: () => null };
  if (!K || !paper) return none;
  let gltf;
  try { gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/landmarks.glb`); }
  catch (e) { console.warn('landmarks: glb not loaded', e); return none; }
  paperize(gltf.scene, { THREE, K, paper }, { glowIntensity: 0.55 });
  const protos = {};
  for (const o of gltf.scene.children) {
    const meta = o.userData.landmark; if (!meta) continue;
    const clip = gltf.animations.find((a) => a.name === `fold_${meta.kind}`);
    o.position.set(0, 0, 0); o.updateMatrixWorld(true);
    protos[meta.kind] = { proto: o, meta, clip };
  }
  const kinds = Object.keys(protos);

  function make(kind, rnd = Math.random) {
    const P = protos[kind]; if (!P) return null;
    const node = P.proto.clone(true);
    node.name = `landmark ${kind}`;
    const binds = [];
    if (P.clip) for (const track of P.clip.tracks) {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
      const obj = node.getObjectByName(nodeName);
      if (obj && propertyName === 'quaternion') binds.push({ obj, interp: track.createInterpolant() });
    }
    const dur = P.clip ? P.clip.duration : 1;
    const state = { p: 1, spin: rnd() * Math.PI * 2, frame: -1 };
    node.userData.follow = (p) => {
      state.p = Math.min(1, Math.max(0, p));
      const t = state.p * dur;
      for (const b of binds) b.obj.quaternion.fromArray(b.interp.evaluate(t));
    };
    const sails = node.getObjectByName(`${kind}_sails`);
    if (sails) {
      sails.rotation.z = state.spin;
      const hubMesh = sails.children.find((c) => c.isMesh);
      if (hubMesh) hubMesh.onBeforeRender = (renderer) => {   // once per rendered frame: turn ~0.3 rad/s at 60 fps
        const f = renderer.info.render.frame; if (f === state.frame) return; state.frame = f;
        const open = Math.min(1, Math.max(0, (state.p - 0.95) / 0.05));   // only once the cap has closed
        state.spin += 0.005 * open; sails.rotation.z = state.spin;
      };
    }
    node.userData.follow(1);
    node.userData.kind = kind;
    return { node, height: P.meta.height, solidR: P.meta.solid[2], solid: P.meta.solid.slice() };
  }
  return { kinds, make };
}
