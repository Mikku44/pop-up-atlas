// Pop-up Atlas — QUESTS (user request 2026-11-29: "quests from NPCs: go collect things, open a treasure chest, look
// for information (story) to solve a riddle").
// Every interactable NPC offers the quest of its role once; accepting places the quest's paper pieces around it:
//   collect  (postie: letters, shepherd: sheep, farmer: turnips, baker: wheat) — walk up to each piece to pick it up,
//            then bring them back
//   chest    (lamplighter, child) — find the paper chest, press E: its lid folds open
//   riddle   (miller, fisher) — read three torn atlas pages pinned around (the story of the Cartographer, and the
//            clues), go back and answer the riddle (a choice in the bubble)
// The reward of each is a GOLDEN PAGE of the Cartographer's atlas (the thread through all of them). The pieces are
// paper like everything else: they pop up on a hinge (same spring + page-flip) when he comes near, a small gold star
// card turns above each objective, and picking one up folds it flat into the page.
import * as THREE from 'three';
import { makeSpring } from './motion.js';

const T2 = (en, th) => [en, th];
const COLLECT = {
  postie: { item: 'letter', n: 5, title: T2('Lost Letters', 'จดหมายที่หายไป'), what: T2('letters', 'จดหมาย'),
    offer: [T2('Oh dear, oh dear. The wind took my satchel and scattered the letters all over the page!', 'แย่แล้ว ลมพัดกระเป๋าฉันจนจดหมายปลิวกระจายไปทั่วหน้ากระดาษ!'), T2('Five letters. Could you find them for me?', 'มีห้าฉบับ ช่วยตามหาให้หน่อยได้ไหม')],
    pickup: T2('Picked up a letter', 'เก็บจดหมายได้หนึ่งฉบับ'),
    done: [T2('All five! Not a single crease. Thank you, traveller.', 'ครบทั้งห้าฉบับ! ไม่ยับสักนิด ขอบคุณนะนักเดินทาง'), T2('One of them was addressed to you, I think. It glows a little…', 'มีฉบับหนึ่งจ่าหน้าถึงเธอด้วยนะ มันเรืองแสงนิด ๆ…')] },
  shepherd: { item: 'sheep', n: 4, title: T2('Strayed Sheep', 'แกะหลงฝูง'), what: T2('sheep', 'แกะ'),
    offer: [T2('My sheep slipped out between the pages again.', 'แกะของฉันลื่นหลุดออกไประหว่างหน้ากระดาษอีกแล้ว'), T2('Four of them. They\'re paper, so they don\'t run far. Will you fetch them?', 'สี่ตัว พวกมันเป็นกระดาษ วิ่งไปได้ไม่ไกลหรอก ช่วยตามกลับมาได้ไหม')],
    pickup: T2('Found a sheep', 'เจอแกะแล้วหนึ่งตัว'),
    done: [T2('Baa-rilliant! Every last one.', 'เยี่ยมไปเลย ครบทุกตัว!'), T2('One of them was chewing on something golden. Here, it\'s yours.', 'ตัวหนึ่งกำลังเคี้ยวอะไรสีทองอยู่ เอาไปเถอะ ของเธอ')] },
  farmer: { item: 'turnip', n: 6, title: T2('Turnip Harvest', 'เก็บเกี่ยวหัวผักกาด'), what: T2('turnips', 'หัวผักกาด'),
    offer: [T2('The turnips popped up all over the place this year.', 'ปีนี้หัวผักกาดงอกขึ้นมาทั่วไปหมด'), T2('Pick six for me and I\'ll share something special.', 'เก็บมาให้หกหัว แล้วฉันจะแบ่งของพิเศษให้')],
    pickup: T2('Pulled a turnip', 'ถอนหัวผักกาดได้หนึ่งหัว'),
    done: [T2('Six fine turnips! Look at that purple.', 'หัวผักกาดงาม ๆ หกหัว! ดูสีม่วงนั่นสิ'), T2('This was growing under the biggest one. A golden page!', 'อันนี้อยู่ใต้หัวที่ใหญ่ที่สุด หน้ากระดาษทองคำ!')] },
  baker: { item: 'wheat', n: 5, title: T2('Wheat for Bread', 'ข้าวสาลีสำหรับขนมปัง'), what: T2('sheaves', 'ฟ่อนข้าวสาลี'),
    offer: [T2('I\'m out of wheat and the ovens are warm!', 'ข้าวสาลีหมดแล้ว แต่เตายังร้อนอยู่เลย!'), T2('Bring me five sheaves from around here, would you?', 'ช่วยหาฟ่อนข้าวสาลีแถวนี้มาให้ห้าฟ่อนได้ไหม')],
    pickup: T2('Gathered a sheaf', 'เก็บฟ่อนข้าวสาลีได้หนึ่งฟ่อน'),
    done: [T2('Wonderful! Now I can bake.', 'วิเศษมาก ทีนี้ก็อบขนมได้แล้ว'), T2('I found this golden page folded in the flour sack. Take it.', 'ฉันเจอหน้ากระดาษทองนี้พับอยู่ในถุงแป้ง เอาไปสิ')] },
};
const CHEST = {
  lamplighter: { title: T2('The Lamplighter\'s Chest', 'หีบของคนจุดตะเกียง'),
    offer: [T2('Long ago I hid a chest out on the page, by lantern light.', 'นานมาแล้ว ฉันซ่อนหีบใบหนึ่งไว้บนหน้ากระดาษใต้แสงตะเกียง'), T2('My eyes aren\'t what they were. Would you find it and open it?', 'ตาฉันไม่ดีเหมือนก่อน ช่วยหาแล้วเปิดมันให้หน่อยได้ไหม')],
    open: [T2('The lid folds back. Inside, wrapped in tissue paper…', 'ฝาหีบพับเปิดออก ข้างในห่อด้วยกระดาษสา…'), T2('…a Golden Page, with a tiny lantern drawn in gold ink.', '…หน้ากระดาษทองคำ มีรูปตะเกียงเล็ก ๆ วาดด้วยหมึกทอง')],
    done: [T2('You found it! Keep the page. It belongs with the atlas.', 'เธอเจอแล้ว! เก็บหน้ากระดาษนั้นไว้เถอะ มันเป็นของสมุดแผนที่')] },
  child: { title: T2('Pip\'s Treasure', 'สมบัติของน้องพิป'),
    offer: [T2('I buried a treasure chest! A real one!', 'หนูฝังหีบสมบัติไว้ด้วยนะ ของจริงเลย!'), T2('But I forgot where. Can you find it? Pleeease?', 'แต่ลืมไปแล้วว่าที่ไหน ช่วยหาหน่อยนะ ได้โปรด')],
    open: [T2('The lid pops open. A paper crown, three marbles…', 'ฝาเด้งเปิดออก มีมงกุฎกระดาษ ลูกแก้วสามลูก…'), T2('…and a Golden Page! Pip must have found it first.', '…และหน้ากระดาษทองคำ! น้องพิปคงเจอมันก่อน')],
    done: [T2('You found my treasure! You can keep the shiny page. I like the crown better.', 'เจอสมบัติหนูแล้ว! เอาหน้ากระดาษวิบวับไปได้เลย หนูชอบมงกุฎมากกว่า')] },
};
const RIDDLE = {
  miller: { title: T2('The Cartographer\'s Riddle', 'ปริศนาของนักทำแผนที่'),
    offer: [T2('They say the Cartographer who drew this atlas left a riddle in its pages.', 'ว่ากันว่านักทำแผนที่ผู้วาดสมุดแผนที่เล่มนี้ ทิ้งปริศนาไว้ในหน้ากระดาษ'), T2('Torn pages of her journal are pinned around here. Read them, then come back.', 'หน้าบันทึกของเธอที่ถูกฉีกถูกปักไว้รอบ ๆ นี้ อ่านให้ครบแล้วกลับมานะ')],
    notes: [T2('"I drew roads where no cart has ever rolled," the Cartographer wrote.', 'นักทำแผนที่เขียนไว้ว่า "ข้าวาดถนนที่ไม่เคยมีเกวียนสักคันแล่นผ่าน"'),
      T2('"…and rivers that hold no water, and forests without a single plank of wood."', '"…และแม่น้ำที่ไม่มีน้ำ กับป่าที่ไม่มีไม้สักแผ่น"'),
      T2('"Fold me and I am a book. Open me and I am a whole country."', '"พับข้าแล้วข้าคือหนังสือ เปิดข้าแล้วข้าคือทั้งประเทศ"')],
    q: T2('I have roads but no carts, rivers but no water, forests but no wood. What am I?', 'ข้ามีถนนแต่ไม่มีเกวียน มีแม่น้ำแต่ไม่มีน้ำ มีป่าแต่ไม่มีไม้ ข้าคืออะไร'),
    choices: [T2('A map', 'แผนที่'), T2('A dream', 'ความฝัน'), T2('A painting', 'ภาพวาด')], answer: 0,
    right: [T2('A map! Of course. You\'re standing on one.', 'แผนที่! แน่นอนอยู่แล้ว เธอกำลังยืนอยู่บนมันไง'), T2('The Cartographer would want you to have this: a Golden Page.', 'นักทำแผนที่คงอยากให้เธอได้สิ่งนี้ หน้ากระดาษทองคำ')],
    wrong: [T2('Hmm… not quite. Read the pages again and think.', 'อืม… ยังไม่ใช่ ลองอ่านหน้ากระดาษอีกครั้งแล้วคิดดูนะ')] },
  fisher: { title: T2('The River\'s Secret', 'ความลับของแม่น้ำ'),
    offer: [T2('The river whispered a riddle to me this morning.', 'เช้านี้แม่น้ำกระซิบปริศนาให้ฉันฟัง'), T2('The answer is written on pages along the bank. Find them, then tell me.', 'คำตอบเขียนอยู่บนหน้ากระดาษตามริมฝั่ง หาให้เจอแล้วกลับมาบอกฉันนะ')],
    notes: [T2('"The traveller leaves something behind with every step," says the page.', 'หน้ากระดาษเขียนว่า "นักเดินทางทิ้งบางอย่างไว้ทุกครั้งที่ก้าวเดิน"'),
      T2('"The further he walks, the more of them there are."', '"ยิ่งเดินไกล ก็ยิ่งมีมากขึ้น"'),
      T2('"Yet he never carries a single one."', '"แต่เขาไม่เคยแบกมันไปด้วยเลยสักอัน"')],
    q: T2('The more you take, the more you leave behind. What are they?', 'ยิ่งเอาไปมาก ยิ่งทิ้งไว้มาก สิ่งนั้นคืออะไร'),
    choices: [T2('Footsteps', 'รอยเท้า'), T2('Pages', 'หน้ากระดาษ'), T2('Breaths', 'ลมหายใจ')], answer: 0,
    right: [T2('Footsteps! Ha, the river was right about you.', 'รอยเท้า! ฮา แม่น้ำพูดถูกเรื่องเธอจริง ๆ'), T2('I fished this out at dawn. A Golden Page — it\'s yours.', 'ฉันตกได้นี่ตอนรุ่งสาง หน้ากระดาษทองคำ ของเธอแล้ว')],
    wrong: [T2('Not that one. The pages by the river know.', 'ไม่ใช่อันนั้น หน้ากระดาษริมแม่น้ำรู้คำตอบ')] },
};
const UI = {
  accept: T2('I\'ll help', 'ช่วยได้สิ'), decline: T2('Not now', 'ไว้ก่อนนะ'), later: T2('Come back when you change your mind.', 'เปลี่ยนใจเมื่อไหร่ก็กลับมานะ'),
  busy: T2('You look busy already. Finish your other errands first.', 'ดูเธอยุ่งอยู่นะ ทำธุระอื่นให้เสร็จก่อนเถอะ'),
  remind: T2('Still looking? There are {left} {what} left.', 'ยังหาอยู่เหรอ เหลืออีก {left} {what}'),
  return: T2('Bring them back to {name}', 'นำกลับไปให้ {name}'), find: T2('Find the {what} ({got}/{n})', 'ตามหา{what} ({got}/{n})'),
  chestFind: T2('Find the old chest and open it', 'หาหีบเก่าแล้วเปิดมัน'), notesFind: T2('Read the torn pages ({got}/3)', 'อ่านหน้ากระดาษที่ถูกฉีก ({got}/3)'),
  answer: T2('Return to {name} and answer', 'กลับไปตอบปริศนากับ {name}'), ask: T2('Ready to answer?', 'พร้อมจะตอบหรือยัง'),
  note: T2('A torn atlas page', 'หน้าสมุดแผนที่ที่ถูกฉีก'), chest: T2('An old paper chest', 'หีบกระดาษใบเก่า'),
  read: T2('press <b>E</b> to read', 'กด <b>E</b> เพื่ออ่าน'), open: T2('press <b>E</b> to open', 'กด <b>E</b> เพื่อเปิด'),
  page: T2('✦ A Golden Page! ({n} found)', '✦ ได้หน้ากระดาษทองคำ! (รวม {n} หน้า)'), thanks: T2('Thank you again, traveller.', 'ขอบคุณอีกครั้งนะนักเดินทาง'),
};

export function createQuests({ P2, K, paper, scene, stream, sound = null, seed = 7 }) {
  const th = new URLSearchParams(location.search).get('lang') === 'th', L = th ? 1 : 0;
  const t = (pair, vars = {}) => pair[L].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const D = P2.draw2;
  // ---- the paper pieces ---------------------------------------------------------------------------------------------
  const DRAW = {
    letter: (g, ink) => { g.fillStyle = ink('#f4ead2'); D.rect(g, -0.55, 0.08, 1.1, 0.72, 0.04); g.fillStyle = ink('#e2d3b0'); D.poly(g, [[-0.55, 0.8], [0.55, 0.8], [0, 0.36]]); g.fillStyle = ink('#b8322a'); D.ell(g, 0, 0.4, 0.11, 0.11); g.fillStyle = ink('#7a4a2a'); D.rect(g, -0.04, 0, 0.08, 0.12); },
    sheep: (g, ink) => { g.fillStyle = ink('#3a2a20'); for (const x of [-0.35, -0.15, 0.2, 0.38]) D.rect(g, x, 0, 0.09, 0.4); g.fillStyle = ink('#f3ecdc'); for (const [x, y, r] of [[-0.3, 0.62, 0.3], [0, 0.72, 0.32], [0.3, 0.62, 0.3], [-0.12, 0.48, 0.3], [0.16, 0.48, 0.3]]) D.ell(g, x, y, r, r * 0.85); g.fillStyle = ink('#3a2a20'); D.ell(g, 0.62, 0.68, 0.17, 0.14); g.fillStyle = ink('#f3ecdc', 'print'); D.ell(g, 0.66, 0.71, 0.03, 0.03); },
    turnip: (g, ink) => { g.fillStyle = ink('#5f8a4a'); for (const a of [-0.5, 0, 0.5]) D.poly(g, [[-0.05, 0.6], [0.05, 0.6], [Math.sin(a) * 0.5 + 0.08, 1.3], [Math.sin(a) * 0.5 - 0.08, 1.3]]); g.fillStyle = ink('#f1e6dc'); D.ell(g, 0, 0.36, 0.34, 0.34); g.fillStyle = ink('#9a4a8a'); D.ell(g, 0, 0.5, 0.34, 0.2); g.fillStyle = ink('#f1e6dc'); D.poly(g, [[-0.06, 0.06], [0.06, 0.06], [0, -0.0]]); },
    wheat: (g, ink) => { g.fillStyle = ink('#c99a3a'); for (const a of [-0.25, -0.1, 0.05, 0.2]) D.poly(g, [[-0.04, 0], [0.04, 0], [Math.sin(a) * 1.4 + 0.03, 1.2], [Math.sin(a) * 1.4 - 0.03, 1.2]]); g.fillStyle = ink('#e3be62'); for (const a of [-0.25, -0.1, 0.05, 0.2]) D.ell(g, Math.sin(a) * 1.5, 1.32, 0.08, 0.22, -a); g.fillStyle = ink('#8a5a2a'); D.rect(g, -0.16, 0.42, 0.32, 0.1, 0.03); },
    note: (g, ink) => { g.fillStyle = ink('#7a4a2a'); D.rect(g, -0.07, 0, 0.14, 1.6); g.fillStyle = ink('#f6edd6'); D.poly(g, [[-0.6, 1.0], [0.55, 0.96], [0.62, 2.0], [0.2, 1.94], [-0.05, 2.06], [-0.58, 1.98]]); g.fillStyle = ink('#3a2618', 'print'); for (let k = 0; k < 4; k++) D.rect(g, -0.42, 1.2 + k * 0.17, 0.78 - (k % 2) * 0.22, 0.035); g.fillStyle = ink('#b8322a'); D.ell(g, 0, 1.86, 0.06, 0.06); },
    star: (g, ink) => { g.fillStyle = ink('#e8b83a'); const p = []; for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.16 : 0.38; p.push([Math.cos(a) * r, 0.38 + Math.sin(a) * r]); } D.poly(g, p); },
    chest: (g, ink) => { g.fillStyle = ink('#8a5634'); D.rect(g, -0.9, 0, 1.8, 0.9, 0.06); g.fillStyle = ink('#c9a24a'); D.rect(g, -0.9, 0.38, 1.8, 0.1); D.rect(g, -0.62, 0, 0.12, 0.9); D.rect(g, 0.5, 0, 0.12, 0.9); g.fillStyle = ink('#e8c25a'); D.rect(g, -0.12, 0.55, 0.24, 0.26, 0.04); g.fillStyle = ink('#3a2618', 'print'); D.ell(g, 0, 0.68, 0.035, 0.05); },
    lid: (g, ink) => { g.fillStyle = ink('#9a6038'); D.rect(g, -0.94, 0, 1.88, 0.5, 0.18); g.fillStyle = ink('#c9a24a'); D.rect(g, -0.62, 0, 0.12, 0.5); D.rect(g, 0.5, 0, 0.12, 0.5); },
    glow: (g, ink) => { g.fillStyle = ink('#f6d36a'); D.rect(g, -0.75, 0, 1.5, 0.2); },
  };
  const SIZE = { letter: [1.4, 1.0], sheep: [1.8, 1.2], turnip: [1.4, 1.5], wheat: [1.6, 1.7], note: [1.4, 2.2], star: [0.9, 0.9], chest: [2.0, 1.0], lid: [2.0, 0.6], glow: [1.6, 0.3] };
  const SCALE = { letter: 1.3, sheep: 1.5, turnip: 1.3, wheat: 1.5, note: 1.5, chest: 1.6 };
  const protos = {};
  function card(kind) {
    if (!protos[kind]) { const [pts, paint] = P2.drawnPiece(DRAW[kind], { w: SIZE[kind][0], h: SIZE[kind][1], name: kind }); protos[kind] = K.makeCard(pts, { paint, paper, thickness: 0.05, edgeWidth: 0.04, pxPerUnit: 70, back: 'mirror', folds: kind === 'lid' ? ['bottom'] : ['bottom'] }); }
    const m = protos[kind].clone(); m.castShadow = true; m.receiveShadow = true; m.layers.enable(1); return m;
  }
  const things = [];   // every quest piece in the world: { q, kind, h, node, x, z, star, done }
  function piece(q, kind, x, z) {
    const node = new THREE.Group(), c = card(kind); node.add(c); node.scale.setScalar(SCALE[kind] || 1.3);
    let lid = null;
    if (kind === 'chest') {   // the lid: hinged on the box's top back edge, it folds open when the chest is opened
      lid = new THREE.Group(); lid.position.set(0, 0.9, -0.06); const lc = card('lid'); lid.add(lc); node.add(lid);
      const glow = card('glow'); glow.position.set(0, 0.86, -0.02); glow.rotation.x = -Math.PI / 2; node.add(glow); node.userData.glow = glow; glow.visible = false;
    }
    const star = card('star'); star.position.set(0, kind === 'note' ? 2.5 : kind === 'chest' ? 1.7 : 1.6, 0); node.add(star);
    const yaw = Math.atan2(-x + x, 1) + (Math.random() - 0.5) * 0;   // face the camera (+z)
    const h = K.hinge(node, { at: new THREE.Vector3(x, 0.02, z), yaw, open: 0, size: 0.25, rest: 0 });
    h.spring = makeSpring(0.25, things.length * 7 + 3); h.reset(0); h.size = 0.25; h.x = x; h.z = z;
    h.onStart = (hh) => sound?.flap({ size: 0.25, up: hh.open === 1, key: 'quest' + things.length, x, z });
    scene.add(h.group);
    const th0 = { q, kind, h, node, x, z, star, lid, lidP: 0, lidWant: 0, done: false };
    things.push(th0);
    return th0;
  }
  function freeSpots(cx, cz, n, rMin, rMax, rnd) {
    const out = [];
    for (let k = 0; k < 400 && out.length < n; k++) {
      const a = rnd() * Math.PI * 2, r = rMin + rnd() * (rMax - rMin), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!stream.tileAt(x, z) || stream.blocked(x, z, 1.2)) continue;
      if (out.some(([px, pz]) => Math.hypot(px - x, pz - z) < 6)) continue;
      out.push([x, z]);
    }
    return out;
  }
  // ---- quest state --------------------------------------------------------------------------------------------------
  const quests = new Map();   // npc key -> quest
  let pages = 0, active = [], toast = null;
  const rngFor = (s) => { let v = s >>> 0 || 1; return () => { v = (v + 0x6D2B79F5) | 0; let r = Math.imul(v ^ (v >>> 15), 1 | v); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
  function kindOf(role) { return COLLECT[role] ? 'collect' : CHEST[role] ? 'chest' : RIDDLE[role] ? 'riddle' : null; }
  function start(n, saved = null) {
    const kind = kindOf(n.role), rnd = rngFor(Math.floor(n.x * 131 + n.z * 977) ^ seed), q = { kind, npc: n, role: n.role, state: 'active', got: 0, things: [] };
    if (kind === 'collect') { const C = COLLECT[n.role]; q.n = C.n; q.title = t(C.title); for (const [x, z] of freeSpots(n.x, n.z, C.n, 10, 34, rnd)) q.things.push(piece(q, C.item, x, z)); q.n = q.things.length; }
    if (kind === 'chest') { q.title = t(CHEST[n.role].title); const s = freeSpots(n.x, n.z, 1, 22, 40, rnd)[0] || freeSpots(n.x, n.z, 1, 8, 24, rnd)[0]; if (s) q.things.push(piece(q, 'chest', s[0], s[1])); }
    if (kind === 'riddle') { q.title = t(RIDDLE[n.role].title); freeSpots(n.x, n.z, 3, 10, 32, rnd).forEach(([x, z], i) => { const p = piece(q, 'note', x, z); p.note = i; q.things.push(p); }); }
    quests.set(n.key, q);
    if (saved) {   // a quest restored from the save: same pieces (same rng), the ones already found stay folded away
      q.got = Math.min(saved.got, q.n ?? 3);
      for (const i of saved.done || []) if (q.things[i]) q.things[i].done = true;
      const at = active.indexOf(saved); if (at >= 0) active[at] = q; else active.push(q);
    } else active.push(q);
    return q;
  }
  // ---- save / restore (src/save.js) -----------------------------------------------------------------------------------
  // A restored quest is a "ghost" until its villager's page unfolds again; then hydrate() rebuilds its pieces.
  const titleOf = (kind, role) => t((kind === 'collect' ? COLLECT : kind === 'chest' ? CHEST : RIDDLE)[role].title);
  function serialize() {
    const list = [];
    for (const [key, q] of quests) list.push({
      key, role: q.role, x: +q.npc.x.toFixed(2), z: +q.npc.z.toFixed(2), name: q.npc.name, state: q.state, got: q.got,
      done: q.ghost ? q.done : q.things.map((p, i) => (p.done ? i : -1)).filter((i) => i >= 0), order: active.indexOf(q),
    });
    return { pages, quests: list };
  }
  function restore(data) {
    pages = Math.max(0, data?.pages | 0);
    const list = (Array.isArray(data?.quests) ? data.quests : []).filter((r) => r && r.key && kindOf(r.role)).sort((a, b) => (a.order ?? -1) - (b.order ?? -1));
    for (const r of list) {
      const kind = kindOf(r.role);
      const q = { ghost: true, key: r.key, kind, role: r.role, npc: { x: +r.x || 0, z: +r.z || 0, name: r.name || '' }, state: r.state === 'done' ? 'done' : 'active', got: r.got | 0, done: r.done || [], things: [],
        title: titleOf(kind, r.role), n: kind === 'collect' ? COLLECT[r.role].n : kind === 'riddle' ? 3 : 1 };
      quests.set(r.key, q); if (q.state === 'active') active.push(q);
    }
  }
  /** per frame: rebuild restored active quests whose villager exists again (npcs.npcs: key -> npc) */
  function hydrate(npcMap) {
    for (const q of active.slice()) if (q.ghost) { const n = npcMap.get(q.key); if (n && !n.none && n.role === q.role) start(n, q); }
  }
  function reward() { pages++; toast = { text: t(UI.page, { n: pages }), t: 3.2, name: '✦' }; sound?.cue?.('done', { k: pages }); sound?.flap({ size: 0.6, up: true, key: 'reward', x: undefined, z: undefined }); }
  function finish(q) { q.state = 'done'; active = active.filter((a) => a !== q); reward(); for (const p of q.things) if (!p.done) { p.done = true; if (p.kind !== 'chest') p.h.set(0, 0); } }   // an opened chest stays standing, lid open
  /** the conversation script with an NPC: steps { text, choices?: [{ label, act() -> steps | null }], fx?() } */
  function scriptFor(n) {
    const kind = kindOf(n.role); if (!kind || !n.talkable) return null;
    const q = quests.get(n.key), name = n.name;
    if (!q) {
      const S = kind === 'collect' ? COLLECT[n.role] : kind === 'chest' ? CHEST[n.role] : RIDDLE[n.role];
      const offer = S.offer.map((l) => ({ text: t(l) }));
      if (active.length >= 3) return [...offer.slice(0, 1), { text: t(UI.busy) }];
      offer[offer.length - 1].choices = [
        { label: t(UI.accept), act: () => { start(n); return null; } },
        { label: t(UI.decline), act: () => [{ text: t(UI.later) }] },
      ];
      return offer;
    }
    if (q.state === 'done') return [{ text: t(UI.thanks) }];
    if (kind === 'collect') {
      const C = COLLECT[n.role];
      if (q.got >= q.n) return C.done.map((l, i) => ({ text: t(l), fx: i === 0 ? () => finish(q) : null }));
      return [{ text: t(UI.remind, { left: q.n - q.got, what: t(C.what) }) }];
    }
    if (kind === 'chest') return [{ text: t(CHEST[n.role].offer[1]) }];
    if (kind === 'riddle') {
      const R = RIDDLE[n.role];
      if (q.got < 3) return [{ text: t(UI.notesFind, { got: q.got }) }];
      return [{ text: t(UI.ask) }, { text: t(R.q), choices: R.choices.map((c, i) => ({ label: t(c), act: () => (i === R.answer ? R.right.map((l, k) => ({ text: t(l), fx: k === R.right.length - 1 ? () => finish(q) : null })) : R.wrong.map((l) => ({ text: t(l) }))) })) }];
    }
    return null;
  }
  /** a quest piece he can interact with (a note to read, a chest to open) within reach */
  function thingNear(hx, hz, r = 2.8) {
    let best = null, bd = r;
    for (const p of things) { if (p.done || p.h.p < 0.9 || (p.kind !== 'note' && p.kind !== 'chest')) continue; const d = Math.hypot(p.x - hx, p.z - hz); if (d < bd) { bd = d; best = p; } }
    if (!best) return null;
    const p = best, q = p.q;
    if (p.kind === 'note') return { x: p.x, z: p.z, name: t(UI.note), hint: t(UI.read), script: () => [{ text: t(RIDDLE[q.role].notes[p.note]), fx: () => { if (!p.done) { p.done = true; q.got++; p.h.set(0, 0.6); sound?.cue?.('pick', { i: q.got, n: 3 }); } } }].concat(q.got + 1 >= 3 ? [{ text: t(UI.answer, { name: q.npc.name }) }] : []) };
    return { x: p.x, z: p.z, name: t(UI.chest), hint: t(UI.open), script: () => CHEST[q.role].open.map((l, i) => ({ text: t(l), fx: i === 0 ? () => { p.lidWant = 1; p.node.userData.glow.visible = true; sound?.flap({ size: 0.7, up: true, key: 'chest', x: p.x, z: p.z }); sound?.cue?.('pick', { i: 6 }); } : i === CHEST[q.role].open.length - 1 ? () => { finish(q); } : null })).concat([{ text: t(CHEST[q.role].done[0]) }]) };
  }
  /** per frame: pieces rise near him, collectables are picked up, stars turn, the chest lid swings */
  function update(dt, time, hx, hz) {
    for (const p of things) {
      const d = Math.hypot(p.x - hx, p.z - hz);
      if (!p.done || p.kind === 'chest') { const want = d < 30 ? 1 : d > 38 ? 0 : p.h.open; if (want !== p.h.open) p.h.set(want, 0.05); }
      p.h.update(dt);
      p.star.rotation.y = time * 1.6; p.star.position.y += (((p.kind === 'note' ? 2.5 : p.kind === 'chest' ? 1.7 : 1.6) + Math.sin(time * 2 + p.x) * 0.08) - p.star.position.y) * 0.2;
      p.star.visible = !p.done;
      if (p.lid) { p.lidP += (p.lidWant - p.lidP) * (1 - Math.exp(-dt * 5)); p.lid.rotation.x = -p.lidP * 1.9; }
      // collectables: picked up when he walks over (folds flat into the page)
      if (!p.done && p.q.kind === 'collect' && p.h.p > 0.9 && d < 1.9) {
        p.done = true; p.h.set(0, 0); p.q.got++; sound?.cue?.('pick', { i: p.q.got, n: p.q.n });
        const C = COLLECT[p.q.role];
        toast = { name: p.q.title, text: `${t(C.pickup)} (${p.q.got}/${p.q.n})`, t: 2.4 };
      }
    }
    // pieces of finished quests fold away and leave
    for (let i = things.length - 1; i >= 0; i--) { const p = things[i]; if (p.done && p.h.p < 0.001 && p.q.state === 'done' && Math.hypot(p.x - hx, p.z - hz) > 12) { scene.remove(p.h.group); things.splice(i, 1); } }
    if (toast) { toast.t -= dt; if (toast.t <= 0) toast = null; }
  }
  /** what the quest card shows: the newest active quest, its objective, where to go */
  function hud(hx, hz) {
    const q = active[active.length - 1];
    const base = { pages, count: active.length, others: active.slice(0, -1).map((a) => a.title) };
    if (!q) return { ...base, title: null };
    let obj = '', target = null;
    const open = q.things.filter((p) => !p.done);
    const nearest = () => { let b = null, bd = Infinity; for (const p of open) { const d = Math.hypot(p.x - hx, p.z - hz); if (d < bd) { bd = d; b = p; } } return b; };
    if (q.kind === 'collect') { if (q.got < q.n) { obj = t(UI.find, { what: t(COLLECT[q.role].what), got: q.got, n: q.n }); const b = nearest(); target = b && [b.x, b.z]; } else { obj = t(UI.return, { name: q.npc.name }); target = [q.npc.x, q.npc.z]; } }
    if (q.kind === 'chest') { obj = t(UI.chestFind); const b = nearest(); target = b && [b.x, b.z]; }
    if (q.kind === 'riddle') { if (q.got < 3) { obj = t(UI.notesFind, { got: q.got }); const b = nearest(); target = b && [b.x, b.z]; } else { obj = t(UI.answer, { name: q.npc.name }); target = [q.npc.x, q.npc.z]; } }
    if (q.ghost) target = [q.npc.x, q.npc.z];   // pieces not rebuilt yet: head back toward the villager's page
    return { ...base, title: q.title, obj, target };
  }
  function reset() { for (const p of things) scene.remove(p.h.group); things.length = 0; quests.clear(); active = []; pages = 0; toast = null; }
  return { scriptFor, thingNear, update, hud, reset, serialize, restore, hydrate, get ghosts() { return active.some((q) => q.ghost); }, get toast() { return toast; }, get pages() { return pages; }, quests, things, kindOf };
}
