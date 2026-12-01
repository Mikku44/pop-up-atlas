// Tiny boot: shows the start menu (no three.js / glTF / audio) and lazy-loads the game on Start.
const T = {
  en: {
    sub: 'A paper traveller and an endless book', start: 'Start', soundOn: 'Sound: on', soundOff: 'Sound: off',
    seedKeep: 'World: classic', seedNew: 'World: new', how: 'How to play', loading: 'Unfolding the atlas…', back: 'Back',
    hint: 'WASD / arrows to walk · click to walk there · E to talk · M mutes', lang: 'ภาษาไทย',
    hControls: 'Controls', hQuests: 'Quests', hTips: 'Tips', click: 'Click',
    kWalk: 'Walk', kClick: 'Walk to that spot', kTalk: 'Talk to a villager, pick things up, open a chest',
    kChoose: 'Choose an answer in a conversation', kMute: 'Mute / unmute',
    qCollect: 'Gather', qCollectT: 'Collect what a villager asks for, then bring it back to them.',
    qChest: 'Treasure', qChestT: 'Follow the quest arrow to a treasure chest and open it.',
    qRiddle: 'Riddle', qRiddleT: 'Find the scattered notes, read the story, and answer the riddle.',
    t1: 'The land unfolds ahead of you and folds flat behind you — just keep walking.',
    t2: 'The card at the top left shows your quest and points the way; Golden Pages are counted at the top right.',
    t3: 'A wrong riddle answer is fine — think again and try once more.'
  },
  th: {
    sub: 'นักเดินทางกระดาษกับสมุดที่ไม่มีวันจบ', start: 'เริ่มเล่น', soundOn: 'เสียง: เปิด', soundOff: 'เสียง: ปิด',
    seedKeep: 'โลก: แบบเดิม', seedNew: 'โลก: สุ่มใหม่', how: 'วิธีเล่น', loading: 'กำลังคลี่สมุดแผนที่…', back: 'กลับ',
    hint: 'WASD / ลูกศร เดิน · คลิกเพื่อเดินไป · E คุย · M ปิดเสียง', lang: 'English',
    hControls: 'การควบคุม', hQuests: 'เควสต์', hTips: 'เคล็ดลับ', click: 'คลิก',
    kWalk: 'เดิน', kClick: 'เดินไปยังจุดที่คลิก', kTalk: 'คุยกับชาวบ้าน เก็บของ เปิดหีบ',
    kChoose: 'เลือกคำตอบในบทสนทนา', kMute: 'ปิด / เปิดเสียง',
    qCollect: 'เก็บของ', qCollectT: 'รวบรวมของที่ชาวบ้านขอ แล้วนำกลับไปให้',
    qChest: 'หีบสมบัติ', qChestT: 'เดินตามลูกศรเควสต์ไปหาหีบสมบัติแล้วเปิดมัน',
    qRiddle: 'ปริศนา', qRiddleT: 'ตามหาบันทึกที่กระจัดกระจาย อ่านเรื่องราว แล้วตอบปริศนา',
    t1: 'แผ่นดินจะคลี่ขึ้นข้างหน้าและพับเก็บข้างหลัง — เดินต่อไปได้เรื่อย ๆ',
    t2: 'การ์ดมุมซ้ายบนบอกเควสต์และชี้ทาง ส่วนจำนวนหน้าทองคำอยู่มุมขวาบน',
    t3: 'ตอบปริศนาผิดไม่เป็นไร — คิดใหม่แล้วลองอีกครั้ง'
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
  newWorld: store.get('newWorld') === '1'
};
if (!T[S.lang]) S.lang = 'en';

const $ = (id) => document.getElementById(id);
const menu = $('menu');

function paint() {
  const t = T[S.lang];
  document.documentElement.lang = S.lang;
  document.querySelectorAll('[data-t]').forEach((el) => {
    const k = el.dataset.t;
    if (t[k]) el.textContent = t[k];
  });
  $('b-lang').lastElementChild.textContent = t.lang;
  $('b-sound').lastElementChild.textContent = S.muted ? t.soundOff : t.soundOn;
  $('b-seed').lastElementChild.textContent = S.newWorld ? t.seedNew : t.seedKeep;
}

let started = false;
async function start() {
  if (started) return; started = true;
  menu.classList.add('busy');
  if (!Q.has('capture')) {
    Q.set('lang', S.lang);
    if (S.muted) Q.set('mute', '1'); else Q.delete('mute');
    if (!Q.has('seed')) Q.set('seed', S.newWorld ? String(1 + Math.floor(Math.random() * 99999)) : '7');
    history.replaceState(null, '', url);
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // let "loading" paint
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

if (Q.has('capture') || Q.has('play')) {
  menu.remove();
  start();
} else {
  paint();
  $('b-start').onclick = start;
  $('b-lang').onclick = () => { S.lang = S.lang === 'th' ? 'en' : 'th'; store.set('lang', S.lang); paint(); };
  $('b-sound').onclick = () => { S.muted = !S.muted; store.set('muted', S.muted ? '1' : '0'); paint(); };
  $('b-seed').onclick = () => { S.newWorld = !S.newWorld; store.set('newWorld', S.newWorld ? '1' : '0'); paint(); };
  const view = (how) => {
    menu.classList.toggle('how', how);
    $('v-main').classList.toggle('off', how); $('v-how').classList.toggle('off', !how);
    $('v-main').setAttribute('aria-hidden', how); $('v-how').setAttribute('aria-hidden', !how);
    (how ? $('b-back') : $('b-how')).focus({ preventScroll: true });
  };
  $('b-how').onclick = () => view(true);
  $('b-back').onclick = () => view(false);
  addEventListener('keydown', (e) => {
    if (started) return;
    if (e.code === 'Escape' && menu.classList.contains('how')) view(false);
    else if (e.code === 'Enter' && document.activeElement === document.body) start();
  });
  requestAnimationFrame(() => menu.classList.add('ready'));
  $('b-start').focus({ preventScroll: true });
}
