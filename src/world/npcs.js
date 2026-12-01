// Pop-up Atlas — NPCs (user request 2026-11-28: "add NPCs with subtitle text as chat bubbles mid-right; an
// interactable NPC zooms the camera in and shows its bubble bottom-centre").
// Paper puppets in the same construction as the traveller (a printed front card + a profile card behind it, so they
// read from the side), eight roles with their own costume, prop and lines, standing by the roads. They rise on a hinge
// like every piece (same spring + page-flip) when he comes within RISE m, turn to face him when he is near, and talk:
//   ambient NPCs: a line in the mid-right bubble while he is within SAY m (a new line every few seconds)
//   interactable NPCs (a small paper "…" tag above the head): E / click starts a conversation (main.js zooms in;
//   the bubble moves to the bottom centre).
// Placement: one candidate per 2 × 2 tiles (20 m), beside a road, off solids and water, seeded (same world, same NPCs).
import * as THREE from 'three';
import { makeSpring } from './motion.js';

const AREA = 2, S = 10, RISE = 30, FOLD = 38, DROP = 80, SAY = 9, TALK = 5.5;
const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---- the cast ---------------------------------------------------------------------------------------------------------
const ROLES = {
  farmer: { coat: '#5f7d4e', trim: '#3f5a36', apron: null, hat: 'straw', hair: '#7a4a24', prop: 'basket', name: ['Farmer Tibbs', 'ลุงทิบส์ชาวนา'] },
  baker: { coat: '#e9dcc0', trim: '#c9643a', apron: '#fbf5e8', hat: 'cap', hair: '#3b2416', prop: 'bread', name: ['Mrs. Crumb the Baker', 'ป้าครัมบ์คนทำขนมปัง'] },
  miller: { coat: '#8a5a36', trim: '#5e3a22', apron: '#e8dcc2', hat: 'beret', hair: '#d8d0c0', prop: 'sack', name: ['Old Miller Grist', 'ตาเกรสต์คนสีข้าว'] },
  shepherd: { coat: '#4e6a8a', trim: '#2f4a66', apron: '#efe4cc', hat: 'bonnet', hair: '#a05a2a', prop: 'crook', name: ['Wren the Shepherd', 'เรนคนเลี้ยงแกะ'] },
  lamplighter: { coat: '#2f3e5a', trim: '#c9a24a', apron: null, hat: 'top', hair: '#5a3a22', prop: 'lantern', name: ['Lamplighter Fenwick', 'เฟนวิกคนจุดตะเกียง'] },
  fisher: { coat: '#d9a83a', trim: '#8a6a22', apron: null, hat: 'rain', hair: '#4a3020', prop: 'rod', name: ['Pike the Fisher', 'ไพก์คนหาปลา'] },
  child: { coat: '#c9463a', trim: '#8a2a22', apron: null, hat: 'none', hair: '#e0b050', prop: 'kite', name: ['Little Pip', 'น้องพิป'], scale: 0.74 },
  postie: { coat: '#a8453a', trim: '#e8c25a', apron: null, hat: 'cap2', hair: '#2e1d12', prop: 'satchel', name: ['Postie Quill', 'ควิลล์บุรุษไปรษณีย์'] },
};
const ROLE_KEYS = Object.keys(ROLES);
// lines: [english, thai]; {area} = where he stands
const SAYS = {
  farmer: [['Fine folding weather today.', 'วันนี้อากาศดี เหมาะกับการพับกระดาษจริง ๆ'], ['Mind the turnips, traveller!', 'ระวังเหยียบหัวผักกาดนะ นักเดินทาง!'], ['The fields rise earlier every year.', 'ทุ่งนาตั้งขึ้นเร็วกว่าเดิมทุกปีเลย']],
  baker: [['Smell that? Fresh paper-bread!', 'ได้กลิ่นไหม ขนมปังกระดาษอบใหม่!'], ['Rolls are crisp at the edges today.', 'วันนี้ขอบขนมปังกรอบกำลังดี'], ['Don\'t let the crumbs fold you.', 'อย่าให้เศษขนมปังพับตัวเธอล่ะ']],
  miller: [['The sails turn when the page breathes.', 'ใบกังหันหมุนเมื่อหน้ากระดาษหายใจ'], ['Flour, flour, everywhere.', 'แป้ง แป้ง เต็มไปหมดเลย'], ['Wind\'s from the gutter side today.', 'วันนี้ลมพัดมาจากฝั่งสันหนังสือ']],
  shepherd: [['Have you seen a paper sheep?', 'เห็นแกะกระดาษหลงมาทางนี้ไหม'], ['They wander off the edge of the map.', 'พวกมันชอบเดินออกนอกขอบแผนที่'], ['Baa. Sorry, habit.', 'แบ๊ะ… ขอโทษ ติดปาก']],
  lamplighter: [['Evening comes early in an atlas.', 'ในสมุดแผนที่ ค่ำมาเร็วเสมอ'], ['Every lantern is a little sun.', 'ตะเกียงทุกดวงคือดวงอาทิตย์ดวงเล็ก'], ['Keep to the lit roads.', 'เดินตามถนนที่มีไฟนะ']],
  fisher: [['The river is printed, but the fish are real.', 'แม่น้ำเป็นแค่ลายพิมพ์ แต่ปลาตัวจริงนะ'], ['Shh, they\'re biting.', 'ชู่ว ปลากำลังกินเหยื่อ'], ['Caught a fold-fish this morning!', 'เช้านี้ได้ปลาพับมาตัวนึง!']],
  child: [['Race you to the windmill!', 'มาแข่งกันไปกังหันลมไหม!'], ['I folded a dragon once.', 'เคยพับมังกรได้ด้วยนะ'], ['Is the world flat? It is here!', 'โลกแบนไหม ที่นี่แบนนะ!']],
  postie: [['Letter for {area}! Anyone?', 'จดหมายถึง{area}! มีใครอยู่ไหม'], ['Paper roads, paper post.', 'ถนนกระดาษ จดหมายกระดาษ'], ['Mind the creases on the road.', 'ระวังรอยพับบนถนนด้วย']],
};
const TALKS = {
  farmer: [['Ah, a traveller! Welcome to {area}.', 'อ้าว นักเดินทาง! ยินดีต้อนรับสู่{area}'], ['Everything here folds up when someone comes near. Even me!', 'ทุกอย่างที่นี่จะตั้งขึ้นเมื่อมีคนเดินเข้ามาใกล้ รวมถึงฉันด้วย!'], ['Walk on, and the page will unfold in front of you.', 'เดินต่อไปเถอะ แล้วหน้ากระดาษจะคลี่ออกตรงหน้าเธอเอง']],
  baker: [['Hungry? Take a roll for the road.', 'หิวไหม เอาขนมปังไปกินระหว่างทางสิ'], ['I bake them flat and they puff up when you open the oven.', 'อบแบน ๆ แล้วมันจะพองตอนเปิดเตา'], ['Just like this whole country, really.', 'เหมือนทั้งประเทศนี้แหละนะ']],
  miller: [['My mill grinds paper into flour.', 'โรงสีของข้าบดกระดาษเป็นแป้ง'], ['When the wind is right, you can hear the pages turn.', 'ถ้าลมพัดถูกทาง เจ้าจะได้ยินเสียงหน้ากระดาษพลิก'], ['That sound? That\'s the world being read.', 'เสียงนั้นน่ะหรือ คือเสียงโลกกำลังถูกอ่านอยู่']],
  shepherd: [['Oh! You startled me. Are you lost too?', 'อุ๊ย ตกใจหมด หลงทางเหมือนกันเหรอ'], ['My flock slipped between two pages last night.', 'ฝูงแกะของฉันลื่นหายเข้าไปในซอกหน้ากระดาษเมื่อคืน'], ['If you find a woolly bookmark, it\'s mine!', 'ถ้าเจอที่คั่นหนังสือขนปุย นั่นของฉันนะ!']],
  lamplighter: [['Good evening — or is it morning? Hard to tell in here.', 'สวัสดีตอนค่ำ… หรือตอนเช้านะ ในนี้บอกยาก'], ['I light the lanterns so the roads can find each other.', 'ฉันจุดตะเกียงไว้ ให้ถนนหากันเจอ'], ['Follow the warm light. It always leads to a door.', 'เดินตามแสงอุ่น ๆ ไป มันจะพาไปถึงประตูเสมอ']],
  fisher: [['Quiet now… there\'s a big one under the bridge.', 'เบา ๆ… มีตัวใหญ่อยู่ใต้สะพาน'], ['The river\'s only ink, but it runs all the way to the gutter.', 'แม่น้ำเป็นแค่หมึก แต่ไหลยาวไปจนถึงสันหนังสือ'], ['Come back at dusk, the fish glow then.', 'กลับมาตอนพลบค่ำนะ ปลาจะเรืองแสง']],
  child: [['Are you the one who makes the trees stand up?', 'พี่คือคนที่ทำให้ต้นไม้ลุกขึ้นใช่ไหม'], ['Every time you walk by, whoosh! Up they go!', 'ทุกครั้งที่พี่เดินผ่าน วู้ช! มันก็ตั้งขึ้นมาเลย'], ['Can I come with you? …Maybe tomorrow.', 'ขอไปด้วยได้ไหม… หรือพรุ่งนี้ดีกว่า']],
  postie: [['Special delivery for the traveller!', 'พัสดุด่วนถึงนักเดินทาง!'], ['It says: "The map goes on as long as you keep walking."', 'ในนั้นเขียนว่า "แผนที่จะไม่มีวันจบ ตราบใดที่เธอยังเดินต่อไป"'], ['No return address. Funny, that.', 'ไม่มีที่อยู่ผู้ส่งด้วยนะ แปลกดี']],
};

export function createNPCs({ THREE: T = THREE, P2, K, paper, scene, stream, wfc, sound = null, labels = null, seed = 7 }) {
  const th = new URLSearchParams(location.search).get('lang') === 'th', L = th ? 1 : 0;
  const D = P2.draw2;
  // ---- the puppets: printed once per role, cloned (shared geometry + materials) per NPC ------------------------------
  function hatDraw(g, ink, R, side) {
    const c = R.trim;
    switch (R.hat) {
      case 'straw': g.fillStyle = ink('#e3c06a'); D.ell(g, 0, 2.66, side ? 0.5 : 0.62, 0.09); D.rect(g, -0.3, 2.66, 0.6, 0.3, 0.1); g.fillStyle = ink('#c9463a', 'print'); D.rect(g, -0.3, 2.7, 0.6, 0.07); break;
      case 'cap': g.fillStyle = ink('#fbf5e8'); D.ell(g, 0, 2.82, 0.4, 0.26); D.rect(g, -0.36, 2.62, 0.72, 0.16, 0.05); break;
      case 'beret': g.fillStyle = ink('#6a3e24'); D.ell(g, side ? -0.05 : 0.06, 2.78, 0.44, 0.17); break;
      case 'bonnet': g.fillStyle = ink('#f1e6cf'); D.ell(g, 0, 2.6, 0.48, 0.42); g.fillStyle = ink(c, 'print'); D.rect(g, -0.42, 2.38, 0.84, 0.06); break;
      case 'top': g.fillStyle = ink('#22242e'); D.rect(g, -0.42, 2.66, 0.84, 0.08); D.rect(g, -0.26, 2.72, 0.52, 0.5, 0.04); g.fillStyle = ink(c, 'print'); D.rect(g, -0.26, 2.78, 0.52, 0.07); break;
      case 'rain': g.fillStyle = ink('#e8b23a'); D.poly(g, [[-0.56, 2.56], [0.56, 2.56], [0.34, 2.9], [-0.3, 2.94]]); break;
      case 'cap2': g.fillStyle = ink(R.coat); D.rect(g, -0.34, 2.68, 0.68, 0.22, 0.08); g.fillStyle = ink('#2e1d12'); D.rect(g, side ? 0.05 : -0.1, 2.64, side ? 0.4 : 0.52, 0.06, 0.03); break;
      default: g.fillStyle = ink(R.hair); D.ell(g, 0, 2.6, 0.42, 0.28);
    }
  }
  function propDraw(g, ink, R) {
    switch (R.prop) {
      case 'basket': g.fillStyle = ink('#b58a4a'); D.rect(g, 0.5, 0.95, 0.42, 0.32, 0.06); g.fillStyle = ink('#c9463a', 'print'); D.ell(g, 0.62, 1.3, 0.07, 0.07); D.ell(g, 0.78, 1.3, 0.07, 0.07); break;
      case 'bread': g.fillStyle = ink('#d99a46'); D.ell(g, 0.64, 1.25, 0.24, 0.13); break;
      case 'sack': g.fillStyle = ink('#e6dbc4'); D.rect(g, 0.46, 0.55, 0.5, 0.7, 0.18); break;
      case 'crook': g.fillStyle = ink('#7a4a2a'); D.rect(g, 0.62, 0, 0.07, 2.4); D.ell(g, 0.78, 2.42, 0.16, 0.13); break;
      case 'lantern': g.fillStyle = ink('#3a2a1a'); D.rect(g, 0.6, 0.9, 0.04, 0.3); D.rect(g, 0.5, 0.62, 0.24, 0.32, 0.04); g.fillStyle = ink('#ffc46a', 'print'); D.rect(g, 0.55, 0.67, 0.14, 0.2); break;
      case 'rod': g.fillStyle = ink('#7a4a2a'); D.poly(g, [[0.58, 1.1], [0.64, 1.1], [1.1, 3.1], [1.06, 3.12]]); break;
      case 'kite': g.fillStyle = ink('#e8c25a'); D.poly(g, [[0.7, 2.6], [1.0, 3.05], [1.3, 2.6], [1.0, 2.15]]); g.fillStyle = ink('#3a2618', 'print'); D.rect(g, 0.62, 1.2, 0.025, 1.0); break;
      case 'satchel': g.fillStyle = ink('#7a4a2a'); D.rect(g, 0.36, 1.0, 0.36, 0.32, 0.06); break;
    }
  }
  function frontDraw(R) {
    return (g, ink) => {
      propDraw(g, ink, R);
      g.fillStyle = ink('#3a2a20'); D.rect(g, -0.3, 0, 0.24, 0.6, 0.06); D.rect(g, 0.06, 0, 0.24, 0.6, 0.06);                   // boots
      g.fillStyle = ink(R.coat); D.poly(g, [[-0.52, 0.5], [0.52, 0.5], [0.4, 2.02], [-0.4, 2.02]]);                         // coat / dress
      g.fillStyle = ink(R.trim); D.rect(g, -0.52, 0.5, 1.04, 0.1); D.rect(g, -0.4, 1.94, 0.8, 0.1, 0.04);
      if (R.apron) { g.fillStyle = ink(R.apron); D.poly(g, [[-0.3, 0.66], [0.3, 0.66], [0.24, 1.6], [-0.24, 1.6]]); }
      g.fillStyle = ink(R.coat); D.rect(g, -0.62, 1.12, 0.2, 0.82, 0.08); D.rect(g, 0.42, 1.12, 0.2, 0.82, 0.08);             // arms
      g.fillStyle = ink('#f1d9b8'); D.ell(g, -0.52, 1.08, 0.1, 0.09); D.ell(g, 0.52, 1.08, 0.1, 0.09);                      // hands
      g.fillStyle = ink('#f1d9b8'); D.ell(g, 0, 2.36, 0.36, 0.38);                                                         // head
      g.fillStyle = ink(R.hair, 'print'); D.rect(g, -0.32, 2.52, 0.64, 0.14, 0.06);
      g.fillStyle = ink('#2a1608', 'print'); D.ell(g, -0.12, 2.36, 0.04, 0.05); D.ell(g, 0.12, 2.36, 0.04, 0.05);
      g.fillStyle = ink('#e39a80', 'print'); D.ell(g, -0.21, 2.24, 0.06, 0.04); D.ell(g, 0.21, 2.24, 0.06, 0.04);
      g.fillStyle = ink('#8a3a22', 'print'); D.rect(g, -0.07, 2.17, 0.14, 0.03, 0.015);
      hatDraw(g, ink, R, false);
    };
  }
  function sideDraw(R) {
    return (g, ink) => {
      g.fillStyle = ink('#3a2a20'); D.rect(g, -0.16, 0, 0.36, 0.6, 0.08);
      g.fillStyle = ink(R.trim); D.poly(g, [[-0.26, 0.5], [0.26, 0.5], [0.2, 2.02], [-0.22, 2.02]]);
      g.fillStyle = ink('#e8ceac'); D.ell(g, 0.02, 2.36, 0.33, 0.37);
      g.fillStyle = ink(R.hair); D.ell(g, -0.12, 2.44, 0.24, 0.3);
      g.fillStyle = ink('#2a1608', 'print'); D.ell(g, 0.22, 2.36, 0.03, 0.045);
      hatDraw(g, ink, R, true);
    };
  }
  const designs = {};
  function design(role) {
    if (designs[role]) return designs[role];
    const R = ROLES[role], grp = new T.Group();
    const [fp, fpaint] = P2.drawnPiece(frontDraw(R), { w: 2.6, h: 3.4, name: role });
    const front = K.makeCard(fp, { paint: fpaint, paper, thickness: 0.05, edgeWidth: 0.04, pxPerUnit: 64, back: 'mirror', folds: [] });
    front.position.z = 0.06; grp.add(front);
    const [sp, spaint] = P2.drawnPiece(sideDraw(R), { w: 1.2, h: 3.2, name: role + ' side' });
    const side = K.makeCard(sp, { paint: spaint, paper, thickness: 0.05, edgeWidth: 0.04, pxPerUnit: 64, back: 'mirror', folds: [] });
    side.rotation.y = -Math.PI / 2; side.position.z = -0.24; grp.add(side);
    // the talk tag: a little paper speech card above the head (interactable NPCs only; hidden by default)
    const tagPts = [[-0.34, 0.18], [0.34, 0.18], [0.34, 0.56], [-0.34, 0.56]].concat([]);
    const [tp, tpaint] = P2.drawnPiece((g, ink) => { g.fillStyle = ink('#fbf3e0'); D.rect(g, -0.4, 0.14, 0.8, 0.46, 0.14); D.poly(g, [[-0.12, 0.16], [0.08, 0.16], [-0.16, 0]]); g.fillStyle = ink('#3a2618', 'print'); for (const x of [-0.18, 0, 0.18]) D.ell(g, x, 0.37, 0.055, 0.055); }, { w: 0.9, h: 0.7, name: 'tag' });
    void tagPts;
    const tag = K.makeCard(tp, { paint: tpaint, paper, thickness: 0.04, edgeWidth: 0.03, pxPerUnit: 80, back: 'mirror', folds: [] });
    tag.position.set(0, 3.25, 0.1); tag.name = 'tag'; grp.add(tag);
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    designs[role] = { grp, R };
    return designs[role];
  }

  // ---- placement ------------------------------------------------------------------------------------------------------
  const npcs = new Map();
  function spotBy(i, j, r) {
    const rec = stream.tileAt((i + 0.5) * S, (j + 0.5) * S); if (!rec || !rec.t.onRoad) return null;
    for (let k = 0; k < 18; k++) {
      const x = (i + 0.12 + r() * 0.76) * S, z = (j + 0.12 + r() * 0.76) * S;
      if (rec.t.onRoad(x, z) || stream.blocked(x, z, 1.1) || rec.t.water(x, z)) continue;
      let near = false; for (let a = 0; a < 8 && !near; a++) { const q = a / 8 * Math.PI * 2; near = rec.t.onRoad(x + Math.cos(q) * 2.2, z + Math.sin(q) * 2.2); }
      if (near) return [x, z];
    }
    return null;
  }
  function make(I, J) {
    let rnd = (() => { let s = (hash(I, J, seed + 101) * 4294967296) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
    const cells = [];
    for (let i = I * AREA; i < I * AREA + AREA; i++) for (let j = J * AREA; j < J * AREA + AREA; j++) { const c = wfc.get(i, j); if (!c || !stream.tileAt((i + 0.5) * S, (j + 0.5) * S)) return null; cells.push(c); }
    const village = cells.some((c) => c.tile.biome === 'village'), road = cells.filter((c) => c.tile.edges.includes('p'));
    if (!road.length || rnd() > (village ? 0.95 : 0.6)) return { none: true };
    const c = road[Math.floor(rnd() * road.length)], at = spotBy(c.i, c.j, rnd); if (!at) return { none: true };
    const biome = c.tile.biome, pool = biome === 'village' ? ['baker', 'postie', 'lamplighter', 'child'] : biome === 'fields' ? ['farmer', 'miller', 'child'] : biome === 'meadow' ? ['shepherd', 'child', 'postie', 'farmer'] : biome === 'forest' ? ['lamplighter', 'postie', 'shepherd'] : biome === 'orchard' ? ['farmer', 'baker', 'child'] : ['shepherd', 'miller', 'postie'];
    const role = cells.some((q) => q.tile.edges.includes('r')) && rnd() < 0.5 ? 'fisher' : pool[Math.floor(rnd() * pool.length)];
    const d = design(role), node = d.grp.clone(), talkable = rnd() < 0.45;
    node.getObjectByName('tag').visible = talkable;
    const sc = d.R.scale || 1; node.scale.setScalar(sc * 1.12);
    node.traverse((o) => { if (o.isMesh) o.layers.enable(1); });
    const yaw0 = (rnd() - 0.5) * 0.4;
    const h = K.hinge(node, { at: new T.Vector3(at[0], 0.02, at[1]), yaw: yaw0, open: 0, size: 0.32, rest: 0 });
    h.spring = makeSpring(0.32, I * 13 + J); h.reset(0); h.size = 0.32; h.x = at[0]; h.z = at[1];
    h.onStart = (hh) => sound?.flap({ size: 0.32, up: hh.open === 1, key: 'npc' + I + ',' + J, x: at[0], z: at[1] });
    scene.add(h.group);
    stream.solid?.(at[0], at[1], 0.45);
    const lineK = Math.floor(rnd() * 3);
    return { h, node, role, talkable, x: at[0], z: at[1], yaw0, face: 0, lineK, sayT: 0, name: d.R.name[L], key: I + ',' + J };
  }
  let t = 0;
  function update(dt, x, z, force = false) {
    t -= dt; if (t > 0 && !force) return; t = 0.25;
    const I0 = Math.floor(x / (AREA * S)), J0 = Math.floor(z / (AREA * S));
    for (let I = I0 - 2; I <= I0 + 2; I++) for (let J = J0 - 2; J <= J0 + 2; J++) {
      const k = I + ',' + J; if (npcs.has(k)) continue;
      if (Math.hypot((I + 0.5) * AREA * S - x, (J + 0.5) * AREA * S - z) > 50) continue;
      const n = make(I, J); if (n) npcs.set(k, n);
    }
    for (const [k, n] of npcs) {
      if (n.none) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d > DROP && n.h.p < 0.001) { scene.remove(n.h.group); npcs.delete(k); continue; }
      const want = d < RISE ? 1 : d > FOLD ? 0 : n.h.open;
      if (want !== n.h.open) n.h.set(want, want ? 0.08 : 0);
    }
  }
  /** per frame: hinges, facing the walker when near, the tag bobbing; returns the speaker for the side bubble */
  function step(dt, time, hx, hz, talking = null, camYaw = null) {
    let best = null, bd = Infinity;
    for (const n of npcs.values()) {
      if (n.none) continue;
      n.h.update(dt);
      const d = Math.hypot(n.x - hx, n.z - hz), near = d < 11 && n.h.p > 0.9;
      // face him when near (the whole puppet turns on the page, reading from the side as it goes)
      let want = near ? Math.atan2(hx - n.x, hz - n.z) - n.yaw0 : 0;
      if (n === talking && camYaw != null) {   // in a conversation: three-quarters toward the lens, so the face reads
        const toCam = camYaw - n.yaw0, d0 = Math.atan2(Math.sin(toCam - want), Math.cos(toCam - want)); want += d0 * 0.5;
      }
      const da = Math.atan2(Math.sin(want - n.face), Math.cos(want - n.face));
      n.face += da * (1 - Math.exp(-dt * 5)); n.node.rotation.y = n.face;
      const tag = n.node.children[2]; if (tag && tag.visible) { tag.rotation.z = Math.sin(time * 2.2 + n.x) * 0.06; tag.position.y = 3.25 + Math.sin(time * 1.6 + n.z) * 0.05; }
      if (n.h.p > 0.9 && d < bd && (d < SAY || n === talking)) { bd = d; best = n; }
    }
    return best;
  }
  const areaName = (x, z) => labels?.here?.(x, z)?.text || (th ? 'ที่นี่' : 'these parts');
  /** the ambient line of npc n (cycles every few seconds) */
  function sayLine(n, dt, x, z) {
    n.sayT += dt;
    if (n.sayT > 5.5) { n.sayT = 0; n.lineK = (n.lineK + 1) % SAYS[n.role].length; }
    return SAYS[n.role][n.lineK][L].replace('{area}', areaName(x, z));
  }
  function conversation(n, x, z) { return TALKS[n.role].map((l) => l[L].replace('{area}', areaName(x, z))); }
  const canTalk = (n, hx, hz) => n && n.talkable && n.h.p > 0.9 && Math.hypot(n.x - hx, n.z - hz) < TALK;
  /** the interactable NPC under a ray (click / tap), if any */
  function pick(ray) {
    const list = []; for (const n of npcs.values()) if (!n.none && n.talkable && n.h.p > 0.9) list.push(n);
    let hit = null, hd = Infinity;
    for (const n of list) { const r = ray.intersectObject(n.node, true); if (r.length && r[0].distance < hd) { hd = r[0].distance; hit = n; } }
    return hit;
  }
  function nearestTalkable(hx, hz, r = TALK) { let b = null, bd = r; for (const n of npcs.values()) { if (n.none || !n.talkable || n.h.p < 0.9) continue; const d = Math.hypot(n.x - hx, n.z - hz); if (d < bd) { bd = d; b = n; } } return b; }
  function reset() { for (const n of npcs.values()) if (!n.none) scene.remove(n.h.group); npcs.clear(); }
  return { update, step, sayLine, conversation, canTalk, pick, nearestTalkable, reset, npcs, TALK };
}
