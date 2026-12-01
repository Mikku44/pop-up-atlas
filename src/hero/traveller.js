// Pop-up Atlas — THE TRAVELLER (owned by the `blender` agent).
// CONTRACT: export async function createTraveller(ctx) -> { group, stride(walked, gait), height, stepLen }
//   group faces +z, origin at his feet, ~3.6 units tall. stride(walked, gait): walked = metres walked, gait 0..1.
//   ctx = { THREE, P2, K, paper }
//
// The model is authored in Blender (blender/traveller.py -> public/models/traveller.glb): 18 printed cards (a frontal
// card + a profile card per part, papercraft mechanisms.md section 12) on named pivot nodes hip_L / hip_R /
// shoulder_L / shoulder_R / head / lantern_pivot under `body`. Here the glTF materials are swapped for the kit's paper material (dead
// matte Lambert, wrap light, the world's shadow leak, the fibre normal map) and the stride is driven in code from the
// distance walked (motion.md section 8): stance angle linear in distance, swing eased, arms opposite, the lantern
// arm swings less and the lantern lags it, a bob locked to the footfalls and a small roll. Rotation only. group.userData.clips() runs the
// kit's cardClips() through a standing pose and two strides (should be []).
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { paperize } from './gltf-paper.js';

// Round 2 (game-feel critic: "a mincing step"): ~2.5 m per step in the WORLD at the lead's SPEED 4.6 (1.84 steps/s).
// The toy legs (0.98 model = ~1.04 world at 0.9 x main's 1.18) cannot plant a 2.5 m step (needs swing ratio 1.2 > 1),
// so the swing is capped at A_LEG 0.85 rad (49 deg) — the stance stays linear in distance, the remainder reads as the
// hop: body bob 3 % of height (|sin| of the phase: low at each footfall, high at passing), a <= 2 deg roll toward the
// planted foot, arms opposite, the lantern arm swings less and the lantern lags it on its own pivot at the hand.
const STEP_LEN = 1.75;                // world metres per step (one footfall); stepLen on the returned object
const A_LEG = 0.85, ARM = 0.55, LANTERN_ARM = 0.35, LANTERN_LAG = 0.75, LANTERN_GAIN = 1.6;
const BOB = 0.03 * 3.6, ROLL = 1.8 * Math.PI / 180, NOD = 0.03;
const SCALE = 0.9;   // model -> group; main.js may scale its heroRoot on top (that does not change walked metres)

function legAngle(ph, gait) {       // + forward; one stride (2 steps) = 2 pi: swing (u 0-1), stance (u 1-2, linear)
  const u = ((ph / Math.PI) % 2 + 2) % 2;
  if (u >= 1) return gait * A_LEG * (3 - 2 * u);
  const e = u * u * (3 - 2 * u);
  return gait * A_LEG * (2 * e - 1);
}

export async function createTraveller({ THREE, K, paper }) {
  const url = `${import.meta.env.BASE_URL}models/traveller.glb`;
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene.getObjectByName('traveller') || gltf.scene;
  const group = new THREE.Group(); group.name = 'traveller'; group.add(root); root.scale.setScalar(SCALE);

  paperize(root, { THREE, K, paper });   // kit paper materials, fibre on uv1, card extras, shadows

  const node = (n) => root.getObjectByName(n);
  const body = node('body'), head = node('head'), lantern = node('lantern_pivot');
  const hips = [node('hip_L'), node('hip_R')], shoulders = [node('shoulder_L'), node('shoulder_R')];
  const armR = (ph, gait) => legAngle(ph + Math.PI, gait) * ARM * LANTERN_ARM;

  function stride(walked, gait) {
    const ph = walked / STEP_LEN * Math.PI, l0 = legAngle(ph, gait), l1 = legAngle(ph + Math.PI, gait);
    hips[0].rotation.x = -l0; hips[1].rotation.x = -l1;                       // + forward = the foot toward +z
    shoulders[0].rotation.x = l0 * ARM; shoulders[1].rotation.x = armR(ph, gait);   // opposite the leg on its side
    if (lantern) lantern.rotation.x = LANTERN_GAIN * (armR(ph - LANTERN_LAG, gait) - armR(ph, gait));   // lags the arm
    head.rotation.x = NOD * gait * Math.sin(2 * ph - 1.9);
    body.position.y = Math.abs(Math.sin(ph)) * BOB * gait;                   // footfall at ph = k pi: lowest
    body.rotation.z = ROLL * gait * Math.sin(ph);                            // rock toward the planted side
  }

  /** The kit's cardClips through a standing pose and two strides: [] when no card cuts into another. */
  group.userData.clips = (samples = 48) => {
    const out = new Map();
    const poses = [[0, 0], ...Array.from({ length: samples }, (_, k) => [STEP_LEN * 4 * k / samples, 1]), ...Array.from({ length: 12 }, (_, k) => [STEP_LEN * 4 * k / 12, 0.5])];
    for (const [w, g] of poses) {
      stride(w, g);
      for (const c of K.cardClips(root)) { const key = `${c.a} / ${c.b} ${c.kind}`; if (!out.has(key)) out.set(key, { ...c, walked: +w.toFixed(2) }); }
    }
    stride(0, 0);
    return [...out.values()];
  };
  group.userData.stride = stride;   // for captures / debugging
  stride(0, 0);
  return { group, stride, height: 3.6 * SCALE, stepLen: STEP_LEN };
}
