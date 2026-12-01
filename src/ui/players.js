// Pop-up Atlas — TRAVELLERS ONLINE: hold Tab (or tap the badge / the 👥 button on mobile) to see everyone playing now.
// A paper notice in the middle of the screen; a small "● N online" badge sits under the Golden Pages card.
const CSS = `
.pa-online{position:fixed;right:18px;top:58px;z-index:19;font:italic 13.5px Atlas,Georgia,"Noto Serif Thai",serif;color:#3a2618;padding:4px 11px;background:#f6eedb;
  border:1.5px solid rgba(58,38,24,.45);border-radius:10px;box-shadow:0 2px 0 rgba(120,80,40,.2);cursor:pointer;user-select:none;-webkit-user-select:none}
.pa-online i{display:inline-block;width:8px;height:8px;margin-right:6px;border-radius:50%;background:#6f9a4c;box-shadow:0 0 0 2px rgba(111,154,76,.25);vertical-align:1px}
.pa-online.off i{background:#a89a86;box-shadow:none}
.pa-online kbd{font:11px ui-monospace,Menlo,monospace;padding:0 4px;margin-left:6px;border:1px solid #8a6a48;border-bottom-width:2px;border-radius:3px;background:#fff8e6;font-style:normal}
.pa-players{position:fixed;left:50%;top:50%;z-index:30;width:min(440px,92vw);max-height:72vh;overflow:auto;box-sizing:border-box;padding:18px 22px 14px;
  font-family:Atlas,Georgia,"Times New Roman","Noto Serif Thai",serif;color:#3a2618;
  background:repeating-linear-gradient(91deg,rgba(120,80,40,.04) 0 2px,transparent 2px 6px),linear-gradient(180deg,#fbf1d6,#efdfb8);
  border:3px solid #5a3a22;border-radius:6px;box-shadow:inset 0 0 0 2px #f8ecd0,inset 0 0 0 4px rgba(90,58,34,.3),0 18px 30px -12px rgba(25,12,4,.7);
  transform:translate(-50%,-50%) perspective(800px) rotateX(70deg);opacity:0;pointer-events:none;transition:transform .35s cubic-bezier(.2,1.5,.45,1),opacity .18s}
.pa-players.on{transform:translate(-50%,-50%);opacity:1;pointer-events:auto}
.pa-players h2{margin:0 0 2px;text-align:center;font-weight:normal;font-size:24px;letter-spacing:.03em}
.pa-players .sub{margin:0 0 12px;text-align:center;font-style:italic;font-size:13px;opacity:.7}
.pa-players ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.pa-players li{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:10px;padding:7px 12px;background:rgba(255,250,235,.75);border:1px solid rgba(90,58,34,.3);border-radius:4px}
.pa-players li.me{border-color:#b94d33;background:rgba(255,244,226,.95)}
.pa-players .dot{width:9px;height:9px;border-radius:50%;background:#6f9a4c}
.pa-players .dot.talking{background:#d6a43a}.pa-players .dot.idle{background:#b9a98e}.pa-players .dot.away{background:#a89a86;opacity:.6}
.pa-players .nm{font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pa-players .nm small{display:block;font-size:12.5px;font-style:italic;opacity:.68;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pa-players .pg{font-size:14px;color:#b8862a;white-space:nowrap}
.pa-players .foot{margin:10px 0 0;text-align:center;font-size:12.5px;font-style:italic;opacity:.6}
`;
const TX = {
  en: { title: 'Travellers online', sub: (n) => (n === 1 ? 'Just you on the road right now' : `${n} travellers on the road`), you: 'you',
    exploring: 'exploring', talking: 'talking', idle: 'resting', away: 'away', on: (q) => `on “${q}”`, same: 'same world', other: (s) => `world #${s}`,
    badge: (n) => `${n} online`, offline: 'offline', err: 'Can’t reach the online list right now.', foot: 'Hold Tab to keep this open', footTouch: 'Tap outside to close' },
  th: { title: 'นักเดินทางที่ออนไลน์', sub: (n) => (n === 1 ? 'ตอนนี้มีคุณคนเดียวบนเส้นทาง' : `นักเดินทาง ${n} คนกำลังเดินทาง`), you: 'คุณ',
    exploring: 'กำลังสำรวจ', talking: 'กำลังคุย', idle: 'พักอยู่', away: 'ไม่อยู่', on: (q) => `เควสต์ “${q}”`, same: 'โลกเดียวกัน', other: (s) => `โลก #${s}`,
    badge: (n) => `ออนไลน์ ${n} คน`, offline: 'ออฟไลน์', err: 'ตอนนี้เชื่อมต่อรายชื่อออนไลน์ไม่ได้', foot: 'กด Tab ค้างไว้เพื่อดู', footTouch: 'แตะข้างนอกเพื่อปิด' },
};

export function createPlayersPanel({ th = false, online = null, seed = 7, touch = false } = {}) {
  const T = TX[th ? 'th' : 'en'];
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const badge = document.createElement('div'); badge.className = 'pa-online off'; badge.setAttribute('role', 'button'); badge.tabIndex = -1; document.body.appendChild(badge);
  const panel = document.createElement('div'); panel.className = 'pa-players'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', T.title);
  panel.innerHTML = '<h2></h2><p class="sub"></p><ul></ul><p class="foot"></p>'; document.body.appendChild(panel);
  panel.querySelector('h2').textContent = T.title; panel.querySelector('.foot').textContent = touch ? T.footTouch : T.foot;
  let open = false;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function paint() {
    const list = online ? online.players() : [];
    const live = online && online.connected && !online.error;
    badge.classList.toggle('off', !live);
    badge.textContent = ''; badge.appendChild(el('i'));
    badge.append(live ? T.badge(list.length) : T.offline);
    if (!touch) badge.appendChild(el('kbd', null, 'Tab'));
    if (!open) return;
    panel.querySelector('.sub').textContent = online?.error ? T.err : T.sub(list.length);
    const ul = panel.querySelector('ul'); ul.textContent = '';
    for (const p of list) {
      const li = el('li', p.me ? 'me' : '');
      li.appendChild(el('span', 'dot ' + p.status));
      const nm = el('div', 'nm', p.name + (p.me ? ` (${T.you})` : ''));
      const bits = [T[p.status] || T.exploring]; if (p.quest) bits.push(T.on(p.quest)); bits.push(Number(p.seed) === Number(seed) ? T.same : T.other(p.seed));
      nm.appendChild(el('small', null, bits.join(' · '))); li.appendChild(nm);
      li.appendChild(el('span', 'pg', p.pages ? '✦ ' + p.pages : ''));
      ul.appendChild(li);
    }
  }
  function show(on) { if (on === open) return; open = on; panel.classList.toggle('on', on); paint(); }
  badge.addEventListener('pointerdown', (e) => { e.stopPropagation(); show(!open); });
  addEventListener('pointerdown', (e) => { if (open && !panel.contains(e.target) && !e.target.closest?.('.pa-online, .pa-touch-btn')) show(false); }, true);
  online?.onChange(paint); paint();
  return { show, toggle: () => show(!open), get open() { return open; } };
}
