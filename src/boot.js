// Tiny boot: shows the start menu (no three.js / glTF / audio) and lazy-loads the game on Start.
// The traveller writes a name before the first walk; progress is saved under it (src/save.js) and remembered next time.
import { lastPlayer, listPlayers, choosePlayer, forgetPlayer, getPlayer, cleanName } from './save.js';
const T = {
  en: {
    sub: 'A paper traveller and an endless book', start: 'Start', soundOn: 'Sound: on', soundOff: 'Sound: off',
    seedKeep: 'World: classic', seedNew: 'World: new', how: 'How to play', loading: 'Unfolding the atlas…', back: 'Back',
    hint: 'WASD / arrows to walk · click to walk there · E to talk · M mutes', lang: 'ภาษาไทย',
    hControls: 'Controls', hQuests: 'Quests', hTips: 'Tips', click: 'Click',
    kWalk: 'Walk', kClick: 'Walk to that spot', kTalk: 'Talk to a villager, pick things up, open a chest',
    kChoose: 'Choose an answer in a conversation', kMute: 'Mute / unmute', kTab: 'Hold to see who is online',
    hintTouch: 'Drag the left pad to walk · tap to walk there · pinch or + / − to zoom · Talk button to talk',
    qCollect: 'Gather', qCollectT: 'Collect what a villager asks for, then bring it back to them.',
    qChest: 'Treasure', qChestT: 'Follow the quest arrow to a treasure chest and open it.',
    qRiddle: 'Riddle', qRiddleT: 'Find the scattered notes, read the story, and answer the riddle.',
    t1: 'The land unfolds ahead of you and folds flat behind you — just keep walking.',
    t2: 'The card at the top left shows your quest and points the way; Golden Pages are counted at the top right.',
    t3: 'A wrong riddle answer is fine — think again and try once more.',
    cont: 'Continue', welcome: 'Welcome back, {name}', who: 'Traveller: {name}', whoH: 'Who is travelling?',
    whoP: 'Write your name in the atlas. It will remember where you left off.', whoPh: 'Your name', whoSaves: 'Saved travellers',
    begin: 'Begin', resume: 'Continue', needName: 'Please write a name first.', pages: '✦ {n} pages', fresh: 'new journey',
    forget: 'Forget {name}? Their saved journey will be erased.', forgetT: 'Forget this traveller', worldOld: 'World: saved'
  },
  th: {
    sub: 'นักเดินทางกระดาษกับสมุดที่ไม่มีวันจบ', start: 'เริ่มเล่น', soundOn: 'เสียง: เปิด', soundOff: 'เสียง: ปิด',
    seedKeep: 'โลก: แบบเดิม', seedNew: 'โลก: สุ่มใหม่', how: 'วิธีเล่น', loading: 'กำลังคลี่สมุดแผนที่…', back: 'กลับ',
    hint: 'WASD / ลูกศร เดิน · คลิกเพื่อเดินไป · E คุย · M ปิดเสียง', lang: 'English',
    hControls: 'การควบคุม', hQuests: 'เควสต์', hTips: 'เคล็ดลับ', click: 'คลิก',
    kWalk: 'เดิน', kClick: 'เดินไปยังจุดที่คลิก', kTalk: 'คุยกับชาวบ้าน เก็บของ เปิดหีบ',
    kChoose: 'เลือกคำตอบในบทสนทนา', kMute: 'ปิด / เปิดเสียง', kTab: 'กดค้างเพื่อดูผู้เล่นที่ออนไลน์',
    hintTouch: 'ลากแป้นซ้ายเพื่อเดิน · แตะเพื่อเดินไป · จีบนิ้วหรือ + / − เพื่อซูม · ปุ่มคุยเพื่อคุย',
    qCollect: 'เก็บของ', qCollectT: 'รวบรวมของที่ชาวบ้านขอ แล้วนำกลับไปให้',
    qChest: 'หีบสมบัติ', qChestT: 'เดินตามลูกศรเควสต์ไปหาหีบสมบัติแล้วเปิดมัน',
    qRiddle: 'ปริศนา', qRiddleT: 'ตามหาบันทึกที่กระจัดกระจาย อ่านเรื่องราว แล้วตอบปริศนา',
    t1: 'แผ่นดินจะคลี่ขึ้นข้างหน้าและพับเก็บข้างหลัง — เดินต่อไปได้เรื่อย ๆ',
    t2: 'การ์ดมุมซ้ายบนบอกเควสต์และชี้ทาง ส่วนจำนวนหน้าทองคำอยู่มุมขวาบน',
    t3: 'ตอบปริศนาผิดไม่เป็นไร — คิดใหม่แล้วลองอีกครั้ง',
    cont: 'เล่นต่อ', welcome: 'ยินดีต้อนรับกลับมา {name}', who: 'นักเดินทาง: {name}', whoH: 'ใครคือนักเดินทาง?',
    whoP: 'เขียนชื่อของคุณลงในสมุดแผนที่ แล้วมันจะจำได้ว่าคุณเดินมาถึงไหน', whoPh: 'ชื่อของคุณ', whoSaves: 'นักเดินทางที่บันทึกไว้',
    begin: 'ออกเดินทาง', resume: 'เล่นต่อ', needName: 'กรุณาเขียนชื่อก่อนนะ', pages: '✦ {n} หน้า', fresh: 'การเดินทางใหม่',
    forget: 'ลืม {name} ใช่ไหม? การเดินทางที่บันทึกไว้จะถูกลบ', forgetT: 'ลืมนักเดินทางคนนี้', worldOld: 'โลก: ที่บันทึกไว้'
  }
};

const url = new URL(location.href);
const Q = url.searchParams;
const store = {
  get(k) { try { return localStorage.getItem('atlas.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('atlas.' + k, v); } catch { /* storage unavailable */ } }
};

const S = {
  lang: Q.get('lang') || store.get('lang') || ((navigator.language || '').startsWith('th') ? 'th' : 'en'),
  muted: Q.has('mute') || store.get('muted') === '1',
  newWorld: store.get('newWorld') === '1',
  player: lastPlayer()   // the traveller remembered from last time (null: ask for a name on Start)
};
const fill = (str, vars) => str.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
if (!T[S.lang]) S.lang = 'en';

const $ = (id) => document.getElementById(id);
const TOUCH = Q.has('touch') || matchMedia('(hover: none) and (pointer: coarse)').matches;   // same test as src/ui/touch.js
const menu = $('menu');

function paint() {
  const t = T[S.lang];
  document.documentElement.lang = S.lang;
  document.querySelectorAll('[data-t]').forEach((el) => {
    const k = el.dataset.t;
    if (t[k]) el.textContent = t[k];
  });
  if (TOUCH) $('hint').textContent = t.hintTouch;
  document.querySelectorAll('[data-ph]').forEach((el) => { el.placeholder = t[el.dataset.ph]; });
  $('b-lang').lastElementChild.textContent = t.lang;
  $('b-sound').lastElementChild.textContent = S.muted ? t.soundOff : t.soundOn;
  paintWho();
}
/** the parts that depend on who is travelling */
function paintWho() {
  const t = T[S.lang], p = S.player;
  $('b-start').lastElementChild.textContent = p ? t.cont : t.start;
  document.querySelector('.board p').textContent = p ? fill(t.welcome, { name: p.name }) : t.sub;
  $('p-who').style.display = p ? '' : 'none';
  if (p) $('b-who').lastElementChild.textContent = fill(t.who, { name: p.name });
  // the world sign is for a new traveller; a saved one keeps the world they started in
  const known = getPlayer($('i-name').value);
  $('b-seed').lastElementChild.textContent = known ? t.worldOld : S.newWorld ? t.seedNew : t.seedKeep;
  $('b-seed').disabled = !!known;
  $('b-begin').lastElementChild.textContent = known ? t.resume : t.begin;
  const list = listPlayers(), box = $('saves');
  $('h-saves').style.display = list.length ? '' : 'none';
  box.textContent = '';
  for (const pl of list) {
    const row = document.createElement('div'); row.className = 'save';
    const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'pick';
    const b = document.createElement('b'); b.textContent = pl.name;
    const sm = document.createElement('small'); sm.textContent = pl.pages ? fill(t.pages, { n: pl.pages }) : t.fresh;
    pick.append(b, sm);
    pick.onclick = () => begin(pl.name);
    const del = document.createElement('button'); del.type = 'button'; del.className = 'del'; del.textContent = '×'; del.title = del.ariaLabel = t.forgetT;
    del.onclick = () => {
      if (!confirm(fill(t.forget, { name: pl.name }))) return;
      forgetPlayer(pl.name); S.player = lastPlayer(); paintWho();
    };
    row.append(pick, del); box.appendChild(row);
  }
}

let started = false;
async function start() {
  if (started) return; started = true;
  menu.classList.add('busy');
  if (!Q.has('capture')) {
    Q.set('lang', S.lang);
    if (S.muted) Q.set('mute', '1'); else Q.delete('mute');
    if (S.player) { Q.set('seed', String(S.player.seed)); window.__atlasPlayer = S.player.name; }   // the traveller's own world
    else if (!Q.has('seed')) Q.set('seed', S.newWorld ? String(1 + Math.floor(Math.random() * 99999)) : '7');
    history.replaceState(null, '', url);
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // let "loading" paint
  // the area banners are drawn on canvas: both faces of "Atlas" (English + Thai) must be loaded first (≤ 4 s)
  await Promise.race([Promise.all([document.fonts.load('100px Atlas', 'Atlas'), document.fonts.load('100px Atlas', 'แผนที่')]).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  await import('./main.js');
  const t0 = performance.now();
  while (!(window.__atlas && window.__atlas.ready) && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 60));
  // Start was a user gesture; try to wake audio (the game also unlocks on first key/click).
  try { if (!S.muted) window.__atlas?.sound?.unlock?.(); } catch { /* ignore */ }
  menu.classList.add('gone');
  setTimeout(() => menu.remove(), 1000);
  const hint = $('hint');
  if (hint && !Q.has('capture')) { hint.style.opacity = .72; setTimeout(() => { hint.style.opacity = 0; }, 9000); }
}

let current = 'main';
function view(v) {
  current = v;
  menu.classList.toggle('how', v === 'how'); menu.classList.toggle('name', v === 'name');
  for (const [k, id] of [['main', 'v-main'], ['how', 'v-how'], ['name', 'v-name']]) { $(id).classList.toggle('off', v !== k); $(id).setAttribute('aria-hidden', v !== k); }
  if (v === 'name') { $('i-name').value = S.player ? S.player.name : ''; $('name-err').textContent = ''; paintWho(); setTimeout(() => $('i-name').focus({ preventScroll: true }), 50); }
  else (v === 'how' ? $('b-back') : $('b-start')).focus({ preventScroll: true });
}
/** pick or create the traveller by name, then start */
function begin(raw) {
  const name = cleanName(raw);
  if (!name) { $('name-err').textContent = T[S.lang].needName; $('i-name').focus(); return; }
  const seed = S.newWorld ? 1 + Math.floor(Math.random() * 99999) : 7;
  S.player = choosePlayer(name, seed) || { name, seed };   // storage blocked: still play, just unsaved
  start();
}

if (Q.has('capture') || Q.has('play')) {
  menu.remove();
  start();
} else {
  paint();
  $('b-start').onclick = () => (S.player ? start() : view('name'));
  $('b-who').onclick = () => view('name');
  $('b-lang').onclick = () => { S.lang = S.lang === 'th' ? 'en' : 'th'; store.set('lang', S.lang); paint(); };
  $('b-sound').onclick = () => { S.muted = !S.muted; store.set('muted', S.muted ? '1' : '0'); paint(); };
  $('b-seed').onclick = () => { S.newWorld = !S.newWorld; store.set('newWorld', S.newWorld ? '1' : '0'); paint(); };
  $('b-how').onclick = () => view('how');
  $('b-back').onclick = () => view('main');
  $('b-name-back').onclick = () => view('main');
  $('i-name').oninput = () => { $('name-err').textContent = ''; paintWho(); };
  $('f-name').onsubmit = (e) => { e.preventDefault(); begin($('i-name').value); };
  addEventListener('keydown', (e) => {
    if (started) return;
    if (e.code === 'Escape' && current !== 'main') view('main');
    else if (e.code === 'Enter' && document.activeElement === document.body && current === 'main') $('b-start').click();
  });
  requestAnimationFrame(() => menu.classList.add('ready'));
  $('b-start').focus({ preventScroll: true });
}
