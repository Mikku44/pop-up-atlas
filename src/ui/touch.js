// Pop-up Atlas — TOUCH CONTROLS (mobile): a paper thumb-pad bottom-left to walk, a round "talk / use" button
// bottom-right (= E / Space), small buttons for the online list and sound, and + / − zoom above the pad (pinch works too).
// Tap-to-walk on the page still works. Icons: react-icons (src/ui/icons.js).
import { icon } from './icons.js';
const CSS = `
.pa-touch{position:fixed;inset:auto 0 0 0;height:0;z-index:25;pointer-events:none;font-family:Atlas,Georgia,"Noto Serif Thai",serif;color:#3a2618;
  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.pa-pad{position:fixed;left:calc(22px + env(safe-area-inset-left));bottom:calc(26px + env(safe-area-inset-bottom));width:132px;height:132px;border-radius:50%;pointer-events:auto;touch-action:none;
  background:radial-gradient(circle,rgba(251,241,214,.55) 0 55%,rgba(239,223,184,.6) 56% 100%);border:2px solid rgba(90,58,34,.45);box-shadow:0 8px 16px -8px rgba(25,12,4,.5),inset 0 0 0 4px rgba(255,250,236,.35)}
.pa-pad::before{content:'';position:absolute;inset:14px;border-radius:50%;border:1.5px dashed rgba(90,58,34,.28)}
.pa-knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;
  background:linear-gradient(180deg,#fbf1d6,#e7d3a6);border:2.5px solid #5a3a22;box-shadow:0 5px 8px -3px rgba(25,12,4,.55),inset 0 0 0 2px #f8ecd0;transition:transform .12s}
.pa-pad.active .pa-knob{transition:none}
.pa-act{position:fixed;right:calc(24px + env(safe-area-inset-right));bottom:calc(34px + env(safe-area-inset-bottom));width:84px;height:84px;border-radius:50%;pointer-events:auto;touch-action:none;
  display:grid;place-items:center;font-size:15px;line-height:1.05;text-align:center;color:#fff4e0;
  background:linear-gradient(180deg,#d6694b,#b94d33);border:3px solid #6e2616;box-shadow:0 8px 14px -6px rgba(25,12,4,.6),inset 0 0 0 2px rgba(255,230,200,.35)}
.pa-act span{display:flex;flex-direction:column;align-items:center;gap:2px}
.pa-act:active,.pa-act.down{transform:scale(.93)}
.pa-small{position:fixed;right:calc(24px + env(safe-area-inset-right));bottom:calc(132px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;pointer-events:auto}
.pa-zoom{position:fixed;left:calc(22px + env(safe-area-inset-left));bottom:calc(172px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;pointer-events:auto}
.pa-touch-btn{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;font-size:22px;touch-action:manipulation;
  background:linear-gradient(180deg,#fbf1d6,#efdfb8);border:2px solid #5a3a22;box-shadow:0 5px 9px -5px rgba(25,12,4,.6);padding:0;color:#3a2618}
.pa-touch-btn:active{transform:scale(.92)}
@media (orientation:landscape) and (max-height:500px){.pa-pad{width:112px;height:112px}.pa-act{width:72px;height:72px}.pa-small{bottom:calc(112px + env(safe-area-inset-bottom))}.pa-zoom{left:calc(146px + env(safe-area-inset-left));bottom:calc(26px + env(safe-area-inset-bottom))}}
`;

/** true on phones / tablets (coarse pointer, no hover) or with ?touch in the URL */
export function wantsTouch() {
  return new URLSearchParams(location.search).has('touch') || matchMedia('(hover: none) and (pointer: coarse)').matches;
}

/**
 * createTouchControls({ th, onMove([x, z] | null), onAction(), onPlayers(), onMute() -> muted, onZoom(+1 in | -1 out), muted })
 * onMove gets the pad direction in screen terms: x right, z down (= the world's +x / +z under the follow camera).
 */
export function createTouchControls({ th = false, onMove, onAction, onPlayers, onMute, onZoom, muted = false }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const root = document.createElement('div'); root.className = 'pa-touch';
  root.innerHTML = `<div class="pa-pad" aria-label="${th ? 'แป้นเดิน' : 'Walk pad'}"><div class="pa-knob"></div></div>
    <div class="pa-zoom"><button class="pa-touch-btn" data-k="in" aria-label="${th ? 'ซูมเข้า' : 'Zoom in'}">${icon('zoomIn')}</button>
    <button class="pa-touch-btn" data-k="out" aria-label="${th ? 'ซูมออก' : 'Zoom out'}">${icon('zoomOut')}</button></div>
    <div class="pa-small"><button class="pa-touch-btn" data-k="players" aria-label="${th ? 'ผู้เล่นออนไลน์' : 'Players online'}">${icon('players')}</button>
    <button class="pa-touch-btn" data-k="mute" aria-label="${th ? 'เสียง' : 'Sound'}"></button></div>
    <button class="pa-act" aria-label="${th ? 'คุย / ใช้' : 'Talk / use'}"><span>${icon('talk', 30)}${th ? 'คุย' : 'Talk'}</span></button>`;
  document.body.appendChild(root);
  const pad = root.querySelector('.pa-pad'), knob = root.querySelector('.pa-knob'), act = root.querySelector('.pa-act');
  const muteBtn = root.querySelector('[data-k="mute"]');
  const paintMute = (m) => { muteBtn.innerHTML = icon(m ? 'muted' : 'sound'); };
  paintMute(muted);

  // ---- thumb-pad: the knob follows the finger within the ring; direction + strength go to onMove ----
  let pid = null;
  const R = () => pad.clientWidth * 0.36;
  function move(e) {
    const r = pad.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy), max = R();
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const k = Math.min(1, d / max);
    onMove(k < 0.18 ? null : [dx / max, dy / max]);   // small dead zone so a resting thumb doesn't drift
  }
  function end(e) {
    if (e.pointerId !== pid) return; pid = null; pad.classList.remove('active');
    knob.style.transform = ''; onMove(null);
  }
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pid = e.pointerId; pad.setPointerCapture(pid); pad.classList.add('active'); move(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end); pad.addEventListener('lostpointercapture', end);

  act.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); act.classList.add('down'); onAction(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) act.addEventListener(ev, () => act.classList.remove('down'));
  root.querySelector('[data-k="players"]').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); onPlayers(); });
  for (const [k, d] of [['in', 1], ['out', -1]]) root.querySelector(`[data-k="${k}"]`).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); onZoom?.(d); });
  muteBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); paintMute(onMute()); });
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  return { root };
}
