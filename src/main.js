// Pop-up Atlas — the engine (lead): renderer, paper, light, macro lens, the endless page stream, the traveller,
// input (WASD / arrows, click to walk), the follow camera, life, sound, the capture hook (window.__atlas).
// Spec: docs/SPEC.md. Laws: the papercraft skill (matte, coloured shadows, hinge-only motion, tilt-shift lens).
import * as THREE from 'three';
import * as P2 from './papercraft/lib/paperkit-2d.js';
import * as K from './papercraft/lib/paperkit-3d.js';
import { windSway } from './papercraft/lib/paper-motion.js';
import { createLife } from './papercraft/lib/paper-life.js';
import { createStream } from './world/stream.js';
import { S } from './world/layout.js';
import { createTraveller } from './hero/traveller.js';
import { createSound } from './audio/sound.js';
import { preloadLandmarks } from './world/landmarks.js';
import { createLabels } from './world/labels.js';
import { createNPCs } from './world/npcs.js';
import { createBubbles } from './ui/bubbles.js';
import { createQuests } from './world/quests.js';
import { createHud } from './ui/hud.js';
import { getPlayer, savePlayer } from './save.js';
import { connectOnline } from './net/online.js';
import { createPlayersPanel } from './ui/players.js';
import { createTouchControls, wantsTouch } from './ui/touch.js';

const Q = new URLSearchParams(location.search);
const FLAGS = { CAPTURE: Q.has('capture'), SEED: Number(Q.get('seed')) || 7, NOLIFE: Q.has('nolife'), STATS: Q.has('stats') };
if (FLAGS.CAPTURE) document.getElementById('hint')?.remove();

// ---- look: this world's light, lens and palette (docs/SPEC.md) --------------------------------------------------------
const LOOK = {
  page: '#e6d6b4', stock: '#f5ecda',
  light: { key: '#ffd6b2', keyIntensity: 3.3, keyDir: [-0.8, 1.3, 0.46],   // round 4: ~55° up: shorter shadows, no long smears across the roads
      // round 2: ~46° up (shorter, caster-readable shadows)
    fill: '#a8bfe6', fillIntensity: 1.15, fillDir: [0.35, 0.55, 1.0],
    sky: '#fff0dc', ground: '#9a9fb8', skyIntensity: 0.4, shadowExtent: 40, distance: 100, mapSize: 2048, leak: '#7e4a3a', softness: 0.13, maxPenumbra: 0.32 },   // round 3: no caster-less smears
  lens: { haze: '#e6d8bc', hazeStart: 45, hazeEnd: 120, hazeAmount: 0.08, highlightBoost: 0.15, focusBand: 0.46, ramp: 0.36, maxBlur: 14, nearGain: 1.15,   // round 4: no blur inside the subject's row tint: [0.985, 0.995, 1.01],   // round 2: less yellow
    saturation: 1.06, greenDesat: 0.1, exposure: 0.97, contrast: 1.12, vignette: 0.05, vignetteColor: '#2c1d22' },
  view: { pitch: 53, dist: 60, fov: 26, follow: [-7.6, -8.0] },   // round 4: him a little higher in frame, the sharp band centred on his row   // round 3: +5° pitch, near pieces sit lower in frame
};

// ---- renderer, camera, paper ----------------------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap;   // the PCSS patch reads raw depth
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(LOOK.page);
const SIZE = (() => { const m = /^(\d+)x(\d+)$/.exec(Q.get('size') || ''); return m ? [Number(m[1]), Number(m[2])] : null; })();
const camera = new THREE.PerspectiveCamera(LOOK.view.fov, 16 / 9, 5, 600);
const paper = K.paperTextures(renderer, { color: LOOK.stock, seed: 4, unitsPerTile: 5, fibres: 0.6, mottle: 0.035, normalStrength: 1.2 });
K.setPrintScale(Number(Q.get('res')) || 1);
const lights = K.paperLights(scene, LOOK.light);
K.PAPER_LIGHT.leak.value.set(LOOK.light.leak);
K.enableSoftShadows(lights.key, { softness: LOOK.light.softness, maxPenumbra: LOOK.light.maxPenumbra, blockerSamples: 10, filterSamples: 14 });   // was 16 + 24 taps
lights.key.shadow.camera.layers.set(1);   // the shadow pass draws layer 1 only: live casters + one merged caster per baked tile
const castOnLayer1 = (root) => root.traverse((o) => { if (o.isMesh && o.castShadow) o.layers.enable(1); });
const post = new K.PaperPost(renderer, scene, camera, LOOK.lens);
post.rtScene.samples = Number(Q.get('msaa') ?? 2);   // ×2 MSAA (was ×4): the tilt-shift blurs half the frame anyway

// the endless open book: plain page beyond the printed tiles (world-locked texture), under everything
const farMap = paper.map.clone(); farMap.wrapS = farMap.wrapT = THREE.RepeatWrapping; farMap.repeat.set(120, 120); farMap.needsUpdate = true;
const page = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), K.paperMaterial({ color: LOOK.page, map: farMap }));
page.rotation.x = -Math.PI / 2; page.position.y = -0.02; page.receiveShadow = true; scene.add(page);

// ---- sound, stream, hero ----------------------------------------------------------------------------------------------
const sound = createSound();
if (Q.has('mute')) sound.setMuted(true);   // set by the start menu
const landmarks = await preloadLandmarks({ THREE, P2, K, paper, renderer });
const stream = createStream({ THREE, P2, K, paper, scene, seed: FLAGS.SEED, sound, landmarks });
const labels = createLabels({ K, paper, scene, wfc: stream.wfc, stream, sound, seed: FLAGS.SEED });   // area-name banners
const npcs = createNPCs({ THREE, P2, K, paper, scene, stream, wfc: stream.wfc, sound, labels, seed: FLAGS.SEED });
const bubbles = createBubbles({ th: Q.get('lang') === 'th', touch: !FLAGS.CAPTURE && wantsTouch(), onBlip: (v, k) => sound.cue('voice', { role: v.role, side: v.side, k: k + (v.n || 0) }) });
const quests = createQuests({ P2, K, paper, scene, stream, sound, seed: FLAGS.SEED });
// the traveller playing (chosen on the start menu, src/boot.js); capture runs never load or save
const PLAYER = FLAGS.CAPTURE || !window.__atlasPlayer ? null : getPlayer(window.__atlasPlayer);
const hud = createHud({ th: Q.get('lang') === 'th', name: PLAYER?.name });
// a conversation: { n (the NPC), lines, i, blend 0..1 (the zoom) }; blend eases back to 0 after it ends
const talk = { n: null, steps: [], i: 0, blend: 0, pending: null };
const ctxHero = { THREE, P2, K, paper };
const hero = await createTraveller(ctxHero);
const heroRoot = new THREE.Group(); heroRoot.add(hero.group); scene.add(heroRoot);
heroRoot.scale.setScalar(1.18);   // round-1 critic: the hero got lost; ~11 % of the frame height
hero.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); castOnLayer1(hero.group);
const HERO_H = hero.height || 3.6;
K.PAPER_LIGHT.windK.value = 0.6 / HERO_H;

// ---- life: this world's (lantern-lit atlas): drifting leaves, birds over the trees, cloud shadows -------------------
let life = null;
if (!FLAGS.NOLIFE) {
  life = createLife({ scene, camera, heroHeight: HERO_H, seed: 41, wind: [0.94, 0.34], box: { w: 46, d: 40, h: 8 } });
  life.fallers({ count: 46, cut: 'leaf', colors: ['#c9643a', '#d99a46', '#e8b864', '#a8452a'], size: [0.2, 0.3], land: 9 });
  // birds: the user's wing sample as each flock crosses, panned along its flight (screen x = world x under this camera)
  life.flock({ size: 5, height: 3.6, colors: ['#f6efe0', '#e9e0cc'], onCross: ({ dir }) => sound.sample('bird-wing', { gain: 0.55, pan: [-Math.cos(dir) * 0.6, Math.cos(dir) * 0.6] }) });
  castOnLayer1(scene);
}

// ---- practical light: the lanterns and lit windows near him pool warm light on the page (a fixed pool of point lights
// re-aimed at the nearest lamps of risen tiles: the light count never changes, so nothing recompiles) ----------------
const POOL = Array.from({ length: 4 }, () => { const L = new THREE.PointLight('#ffb466', 0, 9, 1.2); scene.add(L); return L; });
const chimneySlots = Array.from({ length: 6 }, () => ({ object: null, offset: [0, 0.15, 0] }));
const NOWHERE = new THREE.Object3D(); NOWHERE.rotation.x = Math.PI; NOWHERE.updateMatrixWorld();   // an empty slot: 'upside down' = skipped
for (const c of chimneySlots) c.object = NOWHERE;
// round 3: chimney puffs removed (the flat white spiral discs read as a bug); the lit windows carry the homes
let practicalT = 0;
function practical(dt) {
  practicalT -= dt;
  if (practicalT <= 0) {
    practicalT = 0.25;
    const lamps = [], chims = [];
    for (const rec of stream.tiles.values()) {
      if (!rec.up) continue;
      for (const l of rec.t.lamps || []) lamps.push([Math.hypot(l[0] - heroPos.x, l[2] - heroPos.z), l]);
      for (const c of rec.t.chimneys || []) { c.getWorldPosition(_cw); chims.push([Math.hypot(_cw.x - heroPos.x, _cw.z - heroPos.z), c]); }
    }
    lamps.sort((a, b) => a[0] - b[0]); chims.sort((a, b) => a[0] - b[0]);
    POOL.forEach((L, k) => { const e = lamps[k]; if (e && e[0] < 26) { L.position.set(e[1][0], e[1][1] + 0.4, e[1][2]); L.userData.want = 5.5 * (e[1][3] ?? 1); } else L.userData.want = 0; });
    chimneySlots.forEach((c, k) => { c.object = chims[k] && chims[k][0] < 30 ? chims[k][1] : NOWHERE; });
  }
  for (const L of POOL) L.intensity += ((L.userData.want || 0) - L.intensity) * (1 - Math.exp(-dt * 3));   // lamps warm up, never pop
}
const _cw = new THREE.Vector3();

// ---- state ------------------------------------------------------------------------------------------------------------
const view = { yaw: 0, pitch: LOOK.view.pitch, dist: LOOK.view.dist };
const target = new THREE.Vector3(), tVel = new THREE.Vector3();
const heroPos = new THREE.Vector3(), vel = new THREE.Vector3();
let heading = Math.PI, walked = 0, gait = 0, lean = 0, leanV = 0, yawRate = 0, time = 0, goal = null, steering = null, moved = false;
const keys = new Set();
// round-1 critic: no scurry, no 9 g starts, no flick turns: 4.6 m/s, ~0.28 s to 90 %, stops in ~0.19 s, 0.2 s turn constant
const SPEED = 4.0, ACCEL = 14.5, DECEL = 24, TURN = 5;
const lead = new THREE.Vector3(), leadV = new THREE.Vector3();   // camera look-ahead (its own slower spring)
const kd = () => view.dist / 66;
// zoom (mobile pinch / + − buttons, desktop wheel): a factor on the camera distance, eased in talkStep
const zoom = { k: 1, want: 1, min: 0.35, max: 1.3 };   // min is low for tall phone screens (the lens widens there)
const setZoom = (k) => { zoom.want = THREE.MathUtils.clamp(k, zoom.min, zoom.max); };
const followGoal = (out) => out.set(heroPos.x + LOOK.view.follow[0] * kd(), 1.5 + heroPos.y * 0.5, heroPos.z + LOOK.view.follow[1] * kd());
function placeCamera() {
  const yaw = THREE.MathUtils.degToRad(view.yaw), pit = THREE.MathUtils.degToRad(view.pitch);
  camera.position.set(target.x + Math.sin(yaw) * Math.cos(pit) * view.dist, target.y + Math.sin(pit) * view.dist, target.z + Math.cos(yaw) * Math.cos(pit) * view.dist);
  camera.lookAt(target); camera.updateMatrixWorld();
}
const shadowAt = new THREE.Vector3(1e9, 0, 0);

function startSpot() {   // the road nearest the origin (he starts on his way); else any free spot
  for (let r = 0; r < 30; r++) for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, x = S * 0.5 + Math.cos(a) * r, z = S * 0.5 + Math.sin(a) * r;
    const rec = stream.tileAt(x, z); if (!rec) continue;
    if (rec.cell.tile.edges.includes('p') && !stream.blocked(x, z) && rec.t.onRoad?.(x, z)) return [x, z];
  }
  for (let r = 0; r < 30; r += 0.5) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = S * 0.5 + Math.cos(a) * r, z = S * 0.5 + Math.sin(a) * r; if (!stream.blocked(x, z)) return [x, z]; }
  return [S * 0.5, S * 0.5];
}
function restart() {
  stream.reset(); labels.reset(); npcs.reset(); quests.reset(); talk.n = null; talk.last = null; talk.pending = null; talk.blend = 0; bubbles.hideSide(); bubbles.hideBottom(); time = 0;
  heroPos.set(S * 0.5, 0, S * 0.5);
  stream.update(heroPos.x, heroPos.z, 0, 0, 0, false);
  const [sx, sz] = startSpot(); heroPos.set(sx, 0, sz);
  stream.update(heroPos.x, heroPos.z, 0, 0, 0, false);
  vel.set(0, 0, 0); lead.set(0, 0, 0); leadV.set(0, 0, 0); walked = 0; gait = 0; lean = leanV = yawRate = 0; heading = Math.PI; goal = null; steering = null; moved = false; keys.clear();
  hero.stride(0, 0); sync();
  followGoal(target); tVel.set(0, 0, 0); placeCamera(); refitShadow(true);
  life?.reset(target);
}
function refitShadow(force) { if (force || target.distanceTo(shadowAt) > 2) { shadowAt.copy(target); K.fitShadow(lights, shadowAt); } }
function sync() {
  heroRoot.position.copy(heroPos); heroRoot.position.y += 0.02;
  hero.group.rotation.y = heading;
  hero.group.rotation.x = lean; hero.group.rotation.z = -THREE.MathUtils.clamp(0.05 * yawRate, -0.09, 0.09);   // lean into turns (≤ 5°)
}

// ---- input: WASD / arrows; click (or tap) the page to walk there; drag nudges the view ------------------------------
const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', (e) => {
  lastInput = performance.now();
  if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) players.show(true); return; }   // hold Tab: who's online
  sound.unlock(); if (e.code === 'KeyM') { sound.setMuted(!sound.muted); return; }
  if (talk.n && bubbles.choosing) {   // a choice on screen: 1-3 pick, up/down (or W/S) move, E/Space/Enter confirm
    const dg = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code];
    if (dg != null) { choose(dg); e.preventDefault(); return; }
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowLeft' || e.code === 'KeyA') { bubbles.moveSel(-1); e.preventDefault(); return; }
    if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ArrowRight' || e.code === 'KeyD') { bubbles.moveSel(1); e.preventDefault(); return; }
  }
  if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { if (talk.n) advanceTalk(); else if (e.code === 'KeyE') interact(); e.preventDefault(); return; }
  if (e.code === 'Escape') { endTalk(); return; }
  if (!KEYS[e.code] || e.metaKey || e.ctrlKey || e.altKey) return;
  if (talk.n) endTalk();                                   // walking away ends a conversation
  keys.add(e.code); goal = null; talk.pending = null; e.preventDefault();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Tab') players.show(false); });
addEventListener('blur', () => { keys.clear(); players.show(false); });
addEventListener('pointerdown', () => { lastInput = performance.now(); }, true);
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  sound.unlock(); down = { x: e.clientX, y: e.clientY, moved: 0 };
  pinch.pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch.pts.size === 2) { down = null; pinch.d0 = pinchDist(); pinch.k0 = zoom.want; }   // two fingers: a pinch, not a tap
});
addEventListener('pointermove', (e) => {
  if (down) down.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
  if (pinch.pts.has(e.pointerId)) { pinch.pts.set(e.pointerId, [e.clientX, e.clientY]); if (pinch.pts.size === 2 && pinch.d0 > 0) setZoom(pinch.k0 * pinch.d0 / Math.max(1, pinchDist())); }
});
const pinch = { pts: new Map(), d0: 0, k0: 1 };
const pinchDist = () => { const [a, b] = [...pinch.pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
const pinchEnd = (e) => { pinch.pts.delete(e.pointerId); if (pinch.pts.size < 2) pinch.d0 = 0; };
addEventListener('pointercancel', pinchEnd);
renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(zoom.want * Math.exp(e.deltaY * 0.0015)); }, { passive: false });
addEventListener('pointerup', (e) => {
  pinchEnd(e);
  if (!down) return; const click = down.moved < 8; down = null; if (!click) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }, camera);
  if (talk.n) { advanceTalk(); return; }                   // in a conversation a click continues it
  const hitN = npcs.pick(ray);                             // clicked an interactable NPC: talk (walk over first if far)
  if (hitN) { if (Math.hypot(hitN.x - heroPos.x, hitN.z - heroPos.z) < npcs.TALK) startTalk(hitN); else { const dx = heroPos.x - hitN.x, dz = heroPos.z - hitN.z, l = Math.hypot(dx, dz) || 1; goal = [hitN.x + dx / l * 2.4, hitN.z + dz / l * 2.4]; talk.pending = hitN; } return; }
  talk.pending = null;
  const p = new THREE.Vector3(); if (ray.ray.intersectPlane(plane, p)) { goal = [p.x, p.z]; showMarker(p.x, p.z); }
});
// the click marker: a small printed paper pin that folds up where you clicked (a paper piece, not UI chrome)
const marker = (() => {
  const pts = P2.shape.radial(P2.rng(9), { cy: 0.62, rx: 0.32, ry: 0.32, lobes: 5, depth: 0.12, stalk: { w: 0.09, base: 0 } });
  const card = K.makeCard(pts, { paper, thickness: 0.05, edgeWidth: 0.04, pxPerUnit: 64, back: 'mirror', paint: (P) => { P.gradient('#e05a3a', '#b8432a', 0.4); P.marks('dot', { color: '#f6e6c2', alpha: 0.8, size: 0.12 }); P.innerShade('#2e1d12', { alpha: 0.3, blurPx: 4 }); } });
  card.scale.setScalar(1.3);
  const h = K.hinge(card, { open: 0, size: 0.15 }); h.group.visible = false; castOnLayer1(h.group); scene.add(h.group); return h;
})();
function showMarker(x, z) { marker.group.position.set(x, 0.03, z); marker.group.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z); marker.group.visible = true; marker.reset(0); marker.set(1, 0); }

// ---- conversations ----------------------------------------------------------------------------------------------------
// a conversation is a script of steps { text, name?, choices?: [{ label, act() -> more steps | null }], fx?() }
function startTalk(n) {
  const steps = quests.scriptFor(n) || npcs.conversation(n, heroPos.x, heroPos.z).map((text) => ({ text }));
  openScript(n, steps);
}
function interact() {   // E: a quest piece within reach (a note, a chest) first, else the nearest NPC who talks
  const th = quests.thingNear(heroPos.x, heroPos.z);
  if (th) { openScript(th, th.script()); return; }
  const n = npcs.nearestTalkable(heroPos.x, heroPos.z); if (n) startTalk(n);
}
function openScript(who, steps) {
  talk.n = who; talk.steps = steps; talk.i = 0; talk.pending = null;
  goal = null; steering = null; keys.clear(); bubbles.hideSide();
  showStep();
}
function showStep() {
  const st = talk.steps[talk.i]; if (!st) { endTalk(); return; }
  st.fx?.();
  const last = talk.i === talk.steps.length - 1;
  bubbles.bottom(st.name || talk.n.name, st.text, { last, key: talk.n.name + ':' + talk.i + ':' + st.text, choices: st.choices ? st.choices.map((c) => c.label) : null, pick: (i) => choose(i), voice: talk.n.role ? { role: talk.n.role, n: talk.i * 97 } : null });
}
function choose(i) {
  const st = talk.steps[talk.i]; if (!st || !st.choices || !st.choices[i]) return;
  if (bubbles.typing()) bubbles.finishTyping();
  const more = st.choices[i].act();
  if (!more || !more.length) { endTalk(); return; }
  talk.steps = more; talk.i = 0; showStep();
}
function advanceTalk() {
  if (!talk.n) return;
  if (bubbles.typing()) { bubbles.finishTyping(); return; }   // first press completes the line
  const st = talk.steps[talk.i];
  if (st && st.choices) { choose(bubbles.sel); return; }   // E on a choice confirms the highlighted one
  talk.i++;
  if (talk.i >= talk.steps.length) { endTalk(); return; }
  showStep();
}
function endTalk() { if (!talk.n) return; talk.n = null; bubbles.hideBottom(); }
function talkStep(dt) {
  if (talk.pending && !talk.n && npcs.canTalk(talk.pending, heroPos.x, heroPos.z)) { startTalk(talk.pending); }
  talk.blend += ((talk.n ? 1 : 0) - talk.blend) * (1 - Math.exp(-dt * 3.2));   // the zoom eases in and out
  zoom.k += (zoom.want - zoom.k) * (1 - Math.exp(-dt * 8));
  const base = LOOK.view.dist * zoom.k;
  view.dist = base + (Math.min(24, base) - base) * talk.blend;   // a conversation still closes in to 24
  view.pitch = LOOK.view.pitch + (44 - LOOK.view.pitch) * talk.blend;
  // the camera swings round to look ACROSS the pair (both in profile, side by side), never along the line between them
  const tn = talk.n || talk.last;
  if (tn) {
    const dx = tn.x - heroPos.x, dz = tn.z - heroPos.z; let ox = -dz, oz = dx; if (oz < 0) { ox = -ox; oz = -oz; }
    const yawWant = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(Math.atan2(ox, oz)), -55, 55);
    view.yaw = yawWant * talk.blend;
  } else view.yaw = 0;
  if (talk.n) {   // he turns to the speaker
    const camYaw = Math.atan2(camera.position.x - heroPos.x, camera.position.z - heroPos.z);
    let want = Math.atan2(talk.n.x - heroPos.x, talk.n.z - heroPos.z); want += wrapA(camYaw - want) * 0.5;   // 3/4 toward the lens
    heading = wrapA(heading + wrapA(want - heading) * (1 - Math.exp(-dt * 6))); sync();
  }
  // ambient chatter: the nearest risen NPC within earshot, mid-right
  const sp = npcs.step(dt, time, heroPos.x, heroPos.z, talk.n, Math.atan2(camera.position.x - (talk.n ? talk.n.x : 0), camera.position.z - (talk.n ? talk.n.z : 0)));
  quests.update(dt, time, heroPos.x, heroPos.z);
  const toast = quests.toast, near = !talk.n && !toast ? quests.thingNear(heroPos.x, heroPos.z) : null;
  if (!talk.n && toast) bubbles.side(toast.name, toast.text, { key: 'toast:' + toast.text });
  else if (near) bubbles.side(near.name, '', { hint: near.hint, key: 'thing:' + near.x + near.z });
  else if (!talk.n && sp) bubbles.side(sp.name, npcs.sayLine(sp, dt, heroPos.x, heroPos.z), { voice: { role: sp.role, side: true, n: sp.lineK * 31 }, talkHint: npcs.canTalk(sp, heroPos.x, heroPos.z), key: sp.key + ':' + sp.lineK + ':' + npcs.canTalk(sp, heroPos.x, heroPos.z) });
  else if (!talk.n) bubbles.hideSide();
  bubbles.tick(dt);
}

// ---- the walk ---------------------------------------------------------------------------------------------------------
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function walkStep(dt) {
  let ix = 0, iz = 0;
  if (talk.n) { keys.clear(); goal = null; steering = null; }
  for (const c of keys) { ix += KEYS[c][0]; iz += KEYS[c][1]; }
  if (!ix && !iz && steering) [ix, iz] = steering;
  if (!ix && !iz && goal) { const dx = goal[0] - heroPos.x, dz = goal[1] - heroPos.z, d = Math.hypot(dx, dz); if (d < 0.35) { goal = null; marker.set(0, 0); } else { ix = dx / d * Math.min(1, d / 1.2); iz = dz / d * Math.min(1, d / 1.2); } }
  const il = Math.hypot(ix, iz), wx = il ? ix / Math.max(1, il) : 0, wz = il ? iz / Math.max(1, il) : 0;
  if (il) moved = true;
  const dvx = wx * SPEED - vel.x, dvz = wz * SPEED - vel.z, dvl = Math.hypot(dvx, dvz), maxDv = (wx * vel.x + wz * vel.z > 0 || !il ? (il ? ACCEL : DECEL) : DECEL) * dt;
  if (dvl <= maxDv) vel.set(wx * SPEED, 0, wz * SPEED); else { vel.x += dvx / dvl * maxDv; vel.z += dvz / dvl * maxDv; }
  const sp = Math.hypot(vel.x, vel.z);
  let dh = 0;
  if (il || sp > 0.05) { const want = il ? Math.atan2(wx, wz) : Math.atan2(vel.x, vel.z); dh = wrapA(want - heading) * (1 - Math.exp(-TURN * dt)); heading = wrapA(heading + dh); }
  yawRate += (dh / Math.max(dt, 1e-4) - yawRate) * (1 - Math.exp(-20 * dt));
  const x0 = heroPos.x, z0 = heroPos.z, nx = x0 + vel.x * dt, nz = z0 + vel.z * dt;
  // blocked: slide round it - try the move turned a little either way (round trunks, rocks), then each axis
  if (!stream.blocked(nx, nz)) heroPos.set(nx, heroPos.y, nz);
  else {
    const mx = vel.x * dt, mz = vel.z * dt; let done = false;
    for (const a of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
      const c = Math.cos(a), s = Math.sin(a), k = Math.cos(a) * 0.9, tx = x0 + (mx * c - mz * s) * k, tz = z0 + (mx * s + mz * c) * k;
      if (!stream.blocked(tx, tz)) { heroPos.x = tx; heroPos.z = tz; done = true; break; }
    }
    if (!done) { if (!stream.blocked(nx, z0)) heroPos.x = nx; else if (!stream.blocked(x0, nz)) heroPos.z = nz; }
  }
  const d = Math.hypot(heroPos.x - x0, heroPos.z - z0); walked += d;
  if (dt > 0 && sp > 1e-4 && d < sp * dt * 0.98) { vel.set((heroPos.x - x0) / dt, 0, (heroPos.z - z0) / dt); if (goal && d < 1e-3) { goal = null; marker.set(0, 0); } }
  const y = stream.deckY(heroPos.x, heroPos.z) ?? 0; heroPos.y += (y - heroPos.y) * (1 - Math.exp(-dt * 18));
  gait += ((d > 1e-4 ? 1 : 0) - gait) * (1 - Math.exp(-dt * 10));
  const leanTo = 3.5 * Math.PI / 180 * Math.min(1, sp / SPEED), n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, W = 2 * Math.PI * 3.4;
  for (let k = 0; k < n; k++) { leanV += (W * W * (leanTo - lean) - 2 * 0.75 * W * leanV) * h; lean += leanV * h; }
  hero.stride(walked, gait);
  if (gait > 0.5) sound.step?.({ walked, stepLen: hero.stepLen, surface: stream.deckY(heroPos.x, heroPos.z) != null ? 'wood' : 'paper' });
  sync();
}
// the follow camera: a still zone round the walker, critically damped chase (0.3 s), never overshoots
function camFollow(dt) {
  // look-ahead: lead by ~0.7 s of travel (≤ 4 m) on a slower critically damped spring (0.6 s), so the camera shows what
  // is rising ahead of him and does not swing on quick turns
  const want = new THREE.Vector3(vel.x, 0, vel.z).multiplyScalar(0.7).clampLength(0, 4), om2 = 2 / 0.6, e2 = Math.exp(-om2 * dt);
  for (const ax of ['x', 'z']) { const d = lead[ax] - want[ax], tmp = (leadV[ax] + om2 * d) * dt; leadV[ax] = (leadV[ax] - om2 * tmp) * e2; lead[ax] = want[ax] + (d + tmp) * e2; }
  const g = followGoal(new THREE.Vector3()).add(lead), om = 2 / 0.32, e = Math.exp(-om * dt);
  if (talk.blend > 0.001) {   // in a conversation the camera frames the two of them (eases with the zoom)
    const n = talk.n || talk.last; if (n) { const mx = (heroPos.x + n.x) / 2, mz = (heroPos.z + n.z) / 2; g.x += (mx - g.x) * talk.blend; g.z += (mz - g.z) * talk.blend; g.y += (2.1 - g.y) * talk.blend; }
  }
  if (talk.n) talk.last = talk.n;
  for (const ax of ['x', 'y', 'z']) { const d = target[ax] - g[ax], tmp = (tVel[ax] + om * d) * dt; tVel[ax] = (tVel[ax] - om * tmp) * e; target[ax] = g[ax] + (d + tmp) * e; }
}

// ---- the fixed-step simulation ---------------------------------------------------------------------------------------
const swayFn = (x, z) => windSway(time, x, z, { amp: 1.6, heroHeight: HERO_H });
let budget = true;
function step(dt) {
  time += dt; K.PAPER_LIGHT.windT.value = time;
  walkStep(dt);
  stream.update(heroPos.x, heroPos.z, dt, vel.x, vel.z, budget);
  labels.update(dt, heroPos.x, heroPos.z, !budget); labels.step(dt);
  npcs.update(dt, heroPos.x, heroPos.z, !budget); if (quests.ghosts) quests.hydrate(npcs.npcs); talkStep(dt);
  stream.step(dt, swayFn);
  marker.update(dt); practical(dt);
  hero.group.parent.rotation.y = 0;
  camFollow(dt); placeCamera(); refitShadow(false); stream.setView(camera.position.x, camera.position.z, heroPos.x, heroPos.z, view.pitch);
  sound.setListener?.(heroPos.x, heroPos.z);
  life?.update(dt, target);
  saveStep(dt);
  if ((onlineT += dt) > 1) { onlineT = 0; onlineStep(); }
}
let onlineT = 0;
const _tf = new THREE.Vector3(), _ha = new THREE.Vector3(), _hb = new THREE.Vector3();
function updateHud() {
  const info = quests.hud(heroPos.x, heroPos.z); let dir = null, dist = null;
  if (info.target) {
    _ha.set(heroPos.x, 1, heroPos.z).project(camera); _hb.set(info.target[0], 1, info.target[1]).project(camera);
    dir = Math.atan2(-(_hb.y - _ha.y) / camera.aspect, _hb.x - _ha.x); dist = Math.hypot(info.target[0] - heroPos.x, info.target[1] - heroPos.z);
  }
  hud.update(info, dir, dist);
}
function render() {
  updateHud();
  post.focus.set(heroPos.x - 2.5 * kd() + lead.x * 1.2, 1.6 + heroPos.y, heroPos.z - 3.2 * kd() + lead.z * 1.2);   // focus a little ahead of him, where things rise
  const tn = talk.n || talk.last; if (tn && talk.blend > 0.001) post.focus.lerp(_tf.set((heroPos.x + tn.x) / 2, 1.9, (heroPos.z + tn.z) / 2), talk.blend);   // a conversation: focus on the pair
  post.render(time);
}
// adaptive resolution (live only): the pixel ratio follows the measured frame time so a mid-range laptop holds 60 fps
// (the paper look survives 0.8x; the tilt-shift blur hides most of the loss). ?pr= pins it.
const PR_MAX = Number(Q.get('pr')) || Math.min(devicePixelRatio, 1.25);
let prNow = Math.min(1, PR_MAX);   // start at 1.0; adapt up to 1.25 only when frames are fast
const adapt = { acc: 0, n: 0, cool: 0 };
function adaptRes(dt) {
  if (SIZE || Q.get('pr')) return;
  adapt.acc += dt; adapt.n++; adapt.cool -= dt;
  if (adapt.acc < 1 || adapt.cool > 0) return;
  const ms = adapt.acc / adapt.n * 1000; adapt.acc = 0; adapt.n = 0;
  let next = prNow;
  if (ms > 18.5) next = Math.max(0.7, prNow - 0.15); else if (ms < 15.5 && prNow < PR_MAX) next = Math.min(PR_MAX, prNow + 0.1);
  if (next !== prNow) { prNow = next; adapt.cool = 1.5; resize(); }
}
function resize() {
  const w = SIZE ? SIZE[0] : innerWidth, h = SIZE ? SIZE[1] : innerHeight, pr = SIZE ? 1 : prNow;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  const k = SIZE ? Math.min(1, innerWidth / w, innerHeight / h) : 1;
  Object.assign(renderer.domElement.style, { position: 'absolute', width: w * k + 'px', height: h * k + 'px', left: (innerWidth - w * k) / 2 + 'px', top: (innerHeight - h * k) / 2 + 'px' });
  const a = w / h; camera.aspect = a;
  // the lens keeps its short side: a frame taller than 16:9 widens the vertical fov
  camera.fov = a >= 16 / 9 ? LOOK.view.fov : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(LOOK.view.fov / 2)) * (16 / 9) / a));
  camera.updateProjectionMatrix(); post.setSize(w * pr, h * pr);
}
addEventListener('resize', resize); resize();
restart();

// ---- save: progress goes to localStorage every few seconds, on every Golden Page, and when the tab is hidden/closed -----
let saveT = 0, savedPages = -1;
function persist() {
  if (!PLAYER) return;
  savePlayer(PLAYER.name, { seed: FLAGS.SEED, pos: [+heroPos.x.toFixed(2), +heroPos.z.toFixed(2), +heading.toFixed(3)], ...quests.serialize() });
  savedPages = quests.pages; saveT = 0;
}
function saveStep(dt) { if (PLAYER && ((saveT += dt) > 5 || quests.pages !== savedPages)) persist(); }
function loadSave(p) {
  quests.restore({ pages: p.pages, quests: p.quests }); savedPages = quests.pages;
  if (!Array.isArray(p.pos) || !Number.isFinite(p.pos[0]) || !Number.isFinite(p.pos[1])) return;
  heroPos.set(p.pos[0], 0, p.pos[1]); heading = Number.isFinite(p.pos[2]) ? p.pos[2] : heading;
  stream.update(heroPos.x, heroPos.z, 0, 0, 0, false);
  if (stream.blocked(heroPos.x, heroPos.z)) {   // the saved spot is taken: the nearest free spot around it
    const x0 = heroPos.x, z0 = heroPos.z;
    search: for (let r = 0.5; r < 12; r += 0.5) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r; if (!stream.blocked(x, z)) { heroPos.set(x, 0, z); break search; } }
  }
  sync(); followGoal(target); tVel.set(0, 0, 0); placeCamera(); refitShadow(true); life?.reset(target);
}
addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persist(); });
if (PLAYER) loadSave(PLAYER);

// ---- online: name + status of everyone playing right now (Firebase presence, src/net/online.js) ------------------------
var lastInput = performance.now();
const online = PLAYER ? (() => { try { return connectOnline({ name: PLAYER.name, seed: FLAGS.SEED, lang: Q.get('lang') || 'en' }); } catch (e) { console.warn('[online]', e); return null; } })() : null;
const TOUCH = !FLAGS.CAPTURE && wantsTouch();
const players = createPlayersPanel({ th: Q.get('lang') === 'th', online, seed: FLAGS.SEED, touch: TOUCH });
function onlineStep() {
  if (!online) return;
  const status = document.visibilityState === 'hidden' ? 'away' : talk.n ? 'talking' : performance.now() - lastInput > 60_000 ? 'idle' : 'exploring';
  online.setStatus({ status, pages: quests.pages, quest: quests.hud(heroPos.x, heroPos.z).title || '' });
}
document.addEventListener('visibilitychange', onlineStep);

// ---- touch: thumb-pad to walk, a button to talk / use (src/ui/touch.js) -------------------------------------------------
if (TOUCH) {
  createTouchControls({
    th: Q.get('lang') === 'th', muted: sound.muted,
    onMove(v) { lastInput = performance.now(); if (v && talk.n) endTalk(); if (v) { goal = null; talk.pending = null; marker.set(0, 0); } steering = v; },
    onAction() { lastInput = performance.now(); sound.unlock(); if (talk.n) advanceTalk(); else interact(); },
    onPlayers() { players.toggle(); },
    onMute() { sound.unlock(); sound.setMuted(!sound.muted); return sound.muted; },
    onZoom(d) { setZoom(zoom.want * (d > 0 ? 0.8 : 1.25)); },
  });
}
renderer.compile(scene, camera);   // pre-warm the shader programs (no hitch on the first rise)

// ---- loop + perf meter ------------------------------------------------------------------------------------------------
let last = performance.now(), auto = true;
const perf = { frames: 0, cpu: 0, worst: 0, dts: [] };
renderer.setAnimationLoop((now) => {
  if (!auto) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  const t0 = performance.now(); step(dt); render(); const c = performance.now() - t0; adaptRes(dt);
  perf.frames++; perf.cpu += c; perf.worst = Math.max(perf.worst, c); perf.dts.push(dt); if (perf.dts.length > 600) perf.dts.shift();
  if (FLAGS.STATS && perf.frames % 30 === 0) statsEl.textContent = `${(perf.dts.length / perf.dts.reduce((a, b) => a + b, 0)).toFixed(0)} fps · cpu ${(perf.cpu / perf.frames).toFixed(1)} ms · pr ${prNow.toFixed(2)}`;
});
const statsEl = FLAGS.STATS ? Object.assign(document.body.appendChild(document.createElement('div')), { style: 'position:fixed;left:8px;top:8px;font:12px monospace;color:#2e1d12;z-index:9' }) : null;

// ---- capture hook -----------------------------------------------------------------------------------------------------
window.__atlas = {
  ready: true, labels, npcs, bubbles, quests, talk: () => ({ n: talk.n && talk.n.name, i: talk.i, steps: talk.steps.length, text: talk.steps[talk.i]?.text, choices: talk.steps[talk.i]?.choices?.map((c) => c.label), blend: +talk.blend.toFixed(2) }), choose: (i) => choose(i), interact: () => interact(), teleport: (x, z) => { heroPos.set(x, 0, z); sync(); followGoal(target); placeCamera(); }, startTalk: () => { const n = npcs.nearestTalkable(heroPos.x, heroPos.z, 99); if (n) startTalk(n); return n && n.name; }, advanceTalk: () => advanceTalk(), endTalk: () => endTalk(), THREE, scene, camera, renderer, post, stream, heroPos, target, view, lights, LOOK,
  restart() { auto = false; budget = false; restart(); render(); return 0; },
  /** advance the fixed clock by sec (60 Hz), build without budget, render once */
  step(sec, fps = 60) { auto = false; budget = false; const n = Math.round(sec * fps); for (let k = 0; k < n; k++) step(1 / fps); render(); return time; },
  steer(x, z) { steering = x == null ? null : [x, z]; },
  goTo(x, z) { goal = [x, z]; },
  resume() { budget = true; last = performance.now(); auto = true; },
  time: () => time,
  stats() { renderer.info.autoReset = false; renderer.info.reset(); render(); renderer.info.autoReset = true; return { ...stream.stats(), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, hero: heroPos.toArray().map((v) => +v.toFixed(2)) }; },
  perf: () => ({ frames: perf.frames, avgCpuMs: +(perf.cpu / Math.max(1, perf.frames)).toFixed(2), worstCpuMs: +perf.worst.toFixed(1), fps: +(perf.dts.length / Math.max(1e-6, perf.dts.reduce((a, b) => a + b, 0))).toFixed(1) }),
  resetPerf() { perf.frames = 0; perf.cpu = 0; perf.worst = 0; perf.dts.length = 0; },
  sound, player: PLAYER, save: persist, zoom: (k) => (k == null ? zoom.k : setZoom(k)),
};
