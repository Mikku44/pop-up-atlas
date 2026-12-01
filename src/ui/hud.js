// Pop-up Atlas — QUEST CARD (user request 2026-11-29): a small paper card top-left with the current quest, its
// objective, a paper arrow pointing where to go (screen direction) with the distance, and the Golden Pages found.
const CSS = `
.pa-quest{position:fixed;left:18px;top:18px;z-index:19;pointer-events:none;font-family:Atlas,Georgia,"Times New Roman","Noto Serif Thai",Tahoma,serif;color:#3a2618;
  min-width:220px;max-width:min(34vw,340px);padding:12px 16px 12px 14px;background:#f6eedb;
  background-image:radial-gradient(rgba(120,90,50,.07) 1px,transparent 1.2px),linear-gradient(180deg,#f9f2e2,#efe3c8);background-size:5px 5px,100% 100%;
  border:1.5px solid rgba(58,38,24,.55);border-radius:10px 14px 12px 10px;box-shadow:0 2px 0 rgba(120,80,40,.25),0 10px 22px rgba(50,30,12,.2),inset 0 0 0 4px rgba(255,250,236,.6);
  transform-origin:0 0;transform:perspective(700px) rotateY(-70deg);opacity:0;transition:transform .45s cubic-bezier(.2,1.5,.45,1),opacity .2s}
.pa-quest.on{transform:perspective(700px) rotateY(0);opacity:1}
.pa-quest .qt{font-style:italic;font-size:15px;letter-spacing:.04em;opacity:.85}
.pa-quest .qo{display:flex;align-items:center;gap:10px;font-size:16.5px;margin-top:5px;line-height:1.3}
.pa-quest .qa{flex:none;width:30px;height:30px;border-radius:50%;border:1.2px solid rgba(58,38,24,.5);display:grid;place-items:center;background:#fbf5e6}
.pa-quest .qa svg{width:22px;height:22px;display:block}
.pa-quest .qd{font-size:12.5px;opacity:.65;font-style:italic;margin-top:2px}
.pa-quest .qx{font-size:12.5px;opacity:.6;margin-top:6px}
.pa-pages{position:fixed;right:18px;top:18px;z-index:19;pointer-events:none;font:italic 15px Atlas,Georgia,"Noto Serif Thai",serif;color:#3a2618;padding:6px 12px;background:#f6eedb;border:1.5px solid rgba(58,38,24,.5);border-radius:10px;box-shadow:0 2px 0 rgba(120,80,40,.25);opacity:0;transition:opacity .3s}
.pa-pages.on{opacity:1}
.pa-pages b{color:#b8862a;font-style:normal}
.pa-pages .who{font-style:normal;opacity:.8;display:inline-flex;align-items:center;gap:4px;vertical-align:-2px}
`;
import { icon } from './icons.js';
export function createHud({ th = false, name = '' } = {}) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const card = document.createElement('div'); card.className = 'pa-quest';
  card.innerHTML = '<div class="qt"></div><div class="qo"><div class="qa"><svg viewBox="-10 -10 20 20"><path d="M8,0 L-6,-6 L-2.5,0 L-6,6 Z" fill="#b8432a" stroke="#6a2414" stroke-width=".8" stroke-linejoin="round"/></svg></div><div><div class="qob"></div><div class="qd"></div></div></div><div class="qx"></div>';
  document.body.appendChild(card);
  const pg = document.createElement('div'); pg.className = 'pa-pages'; document.body.appendChild(pg);
  let last = '', lastPages = -1;
  return {
    /** info = quests.hud(); dir = screen angle (rad, 0 = right, + = down) or null; dist m */
    update(info, dir, dist) {
      const key = info.title ? info.title + '|' + info.obj + '|' + info.others.join(',') : '';
      if (key !== last) {
        last = key;
        if (!info.title) card.classList.remove('on');
        else {
          card.querySelector('.qt').textContent = '❧ ' + info.title; card.querySelector('.qob').textContent = info.obj;
          card.querySelector('.qx').textContent = info.others.length ? (th ? 'เควสอื่น: ' : 'Also: ') + info.others.join(' · ') : '';
          card.classList.add('on');
        }
      }
      const a = card.querySelector('.qa'); a.style.visibility = dir == null ? 'hidden' : 'visible';
      if (dir != null) a.querySelector('path').setAttribute('transform', `rotate(${(dir * 180 / Math.PI).toFixed(1)})`);
      card.querySelector('.qd').textContent = dist != null ? (dist < 3 ? (th ? 'อยู่ตรงนี้' : 'right here') : `${Math.round(dist)} m`) : '';
      if (info.pages !== lastPages) {   // the traveller's name (from the save) and the Golden Pages found
        lastPages = info.pages; pg.textContent = '';
        if (name) { const w = document.createElement('span'); w.className = 'who'; w.innerHTML = icon('name'); w.append(name + (info.pages > 0 ? ' · ' : '')); pg.appendChild(w); }
        if (info.pages > 0) { pg.append(th ? 'หน้ากระดาษทองคำ ' : 'Golden Pages '); const b = document.createElement('b'); b.textContent = '✦ ' + info.pages; pg.appendChild(b); }
        pg.classList.toggle('on', !!name || info.pages > 0);
      }
    },
  };
}
