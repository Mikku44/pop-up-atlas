// Pop-up Atlas — SPEECH BUBBLES (user request 2026-11-28): NPC lines as paper speech bubbles.
//   side:   ambient chatter of a nearby NPC, mid-right of the screen (tail pointing left, into the scene)
//   bottom: a conversation with an interactable NPC, bottom centre (the camera has zoomed in)
// Each bubble is a cut card of cream paper (ink rule, a soft lift shadow) that folds up into view (rotateX from the
// page, a springy overshoot) and folds away; text types in. Advance: E / Space / Enter / click.
const CSS = `
.pa-bubble{position:fixed;z-index:20;pointer-events:none;font-family:Atlas,Georgia,"Times New Roman","Noto Serif Thai",Tahoma,serif;color:#3a2618;
  background:#f6eedb;background-image:radial-gradient(rgba(120,90,50,.07) 1px,transparent 1.2px),linear-gradient(180deg,#f9f2e2,#efe3c8);
  background-size:5px 5px,100% 100%;border:1.5px solid rgba(58,38,24,.55);border-radius:16px;
  box-shadow:0 2px 0 rgba(120,80,40,.25),0 12px 26px rgba(50,30,12,.22),inset 0 0 0 4px rgba(255,250,236,.6),inset 0 0 0 5px rgba(58,38,24,.18);
  transform-origin:50% 100%;opacity:0;transform:perspective(700px) rotateX(78deg) translateY(6px);
  transition:transform .42s cubic-bezier(.2,1.5,.45,1),opacity .18s ease-out}
.pa-bubble.on{opacity:1;transform:perspective(700px) rotateX(0deg) translateY(0)}
.pa-bubble .nm{font-style:italic;font-size:14px;letter-spacing:.06em;opacity:.8;margin-bottom:4px}
.pa-bubble .tx{font-size:18px;line-height:1.4;min-height:1.4em}
.pa-bubble .pa-ht{font-size:12.5px;font-style:italic;opacity:.65;margin-top:8px;letter-spacing:.03em}
.pa-bubble .pa-ht b{display:inline-block;font-style:normal;font-weight:normal;border:1px solid rgba(58,38,24,.5);border-radius:5px;padding:0 5px;margin:0 2px;background:rgba(255,250,236,.7)}
.pa-side{right:3.5%;top:50%;max-width:min(30vw,360px);padding:14px 18px 14px 20px;margin-top:-40px}
.pa-side::before{content:"";position:absolute;left:-14px;top:42%;border:8px solid transparent;border-right:14px solid rgba(58,38,24,.55);border-left:0}
.pa-side::after{content:"";position:absolute;left:-11px;top:calc(42% + 1px);border:7px solid transparent;border-right:12px solid #f4ead4;border-left:0}
.pa-bottom{left:50%;bottom:5.5%;width:min(64vw,760px);padding:18px 26px 16px;margin-left:calc(-1 * min(32vw,380px));transform-origin:50% 100%}
.pa-bottom .tx{font-size:20px}
.pa-bottom .nm{font-size:15px}
.pa-ch{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;pointer-events:auto}
.pa-ch span{cursor:pointer;font-size:16px;padding:6px 14px 6px 12px;border:1.3px solid rgba(58,38,24,.45);border-radius:9px;background:#fbf5e6;box-shadow:0 2px 0 rgba(120,80,40,.2);transition:transform .12s,background .12s}
.pa-ch span.sel{background:#f2dcae;border-color:rgba(58,38,24,.8);transform:translateY(-2px)}
.pa-ch span em{font-style:normal;opacity:.6;margin-right:6px;font-size:13px}
.pa-bottom .more{position:absolute;right:18px;bottom:12px;font-size:16px;opacity:.7;animation:pa-blink 1s steps(2) infinite}
@keyframes pa-blink{50%{opacity:.15}}
@media (max-width:700px){.pa-side{max-width:46vw;right:3%}.pa-bubble .tx{font-size:16px}.pa-bottom{width:90vw;margin-left:-45vw}}
`;
export function createBubbles({ th = false, onBlip = null, touch = false } = {}) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const mk = (cls) => { const el = document.createElement('div'); el.className = 'pa-bubble ' + cls; el.innerHTML = '<div class="nm"></div><div class="tx"></div><div class="pa-ht"></div>'; document.body.appendChild(el); return el; };
  const side = mk('pa-side'), bottom = mk('pa-bottom');
  const more = document.createElement('div'); more.className = 'more'; more.textContent = '▸'; bottom.appendChild(more);
  const ch = document.createElement('div'); ch.className = 'pa-ch'; bottom.insertBefore(ch, bottom.querySelector('.pa-ht'));
  let onChoice = null, choiceN = 0, sel = 0;
  ch.addEventListener('pointerdown', (e) => { const el = e.target.closest('span'); if (el && onChoice) { e.stopPropagation(); onChoice(Number(el.dataset.i)); } });
  const paintSel = () => [...ch.children].forEach((c, i) => c.classList.toggle('sel', i === sel));
  const T = th ? { talk: 'กด <b>E</b> หรือคลิกเพื่อคุย', next: '<b>E</b> / <b>Space</b> / คลิก ต่อไป · <b>Esc</b> จบ', choose: '<b>1</b>–<b>3</b> / <b>↑↓</b> + <b>E</b> / คลิก เพื่อเลือก' } : { talk: 'press <b>E</b> or click to talk', next: '<b>E</b> / <b>Space</b> / click to continue · <b>Esc</b> to leave', choose: '<b>1</b>–<b>3</b>, or <b>↑↓</b> and <b>E</b>, or click to choose' };
  if (touch) Object.assign(T, th   // phones: the Talk button / a tap, no keyboard keys
    ? { talk: 'แตะปุ่ม <b>คุย</b> เพื่อคุย', next: 'แตะปุ่ม <b>คุย</b> หรือแตะจอ เพื่อไปต่อ', choose: 'แตะคำตอบเพื่อเลือก' }
    : { talk: 'tap <b>Talk</b> to talk', next: 'tap <b>Talk</b> or the page to continue', choose: 'tap an answer to choose' });
  // typewriter (on the sim clock via tick(dt), so captures are deterministic)
  // voice: { role, side } — while a line types, every 4th letter calls onBlip(voice, k) (one babble syllable)
  const LET = /\p{L}/u;
  const typer = (el) => ({ el, full: '', shown: 0, voice: null, letters: 0, k: 0,
    set(s, voice = null) { this.full = s; this.shown = 0; this.voice = voice; this.letters = 0; this.k = 0; el.textContent = ''; },
    tick(dt) {
      if (this.shown >= this.full.length) return;
      const a = Math.ceil(this.shown); this.shown = Math.min(this.full.length, this.shown + dt * 42); const b = Math.ceil(this.shown);
      if (this.voice && onBlip) for (let i = a; i < b; i++) if (LET.test(this.full[i]) && (this.letters++ % 4 === 0)) onBlip(this.voice, this.k++);
      el.textContent = this.full.slice(0, b);
    },
    done() { return this.shown >= this.full.length; }, finish() { this.shown = this.full.length; el.textContent = this.full; } });
  const sideT = typer(side.querySelector('.tx')), botT = typer(bottom.querySelector('.tx'));
  let sideKey = null, botKey = null;
  return {
    /** ambient line, mid-right. key: re-shows (re-folds) only when the speaker or the line changes. */
    side(name, text, { talkHint = false, hint = null, key = name + text, voice = null } = {}) {
      if (key !== sideKey) { sideKey = key; side.classList.remove('on'); void side.offsetWidth; side.querySelector('.nm').textContent = name; sideT.set(text, voice); side.querySelector('.pa-ht').innerHTML = hint || (talkHint ? T.talk : ''); side.classList.add('on'); }
    },
    hideSide() { if (sideKey !== null) { sideKey = null; side.classList.remove('on'); } },
    /** conversation line, bottom centre */
    bottom(name, text, { last = false, key = name + text, choices = null, pick = null, voice = null } = {}) {
      if (key !== botKey) {
        botKey = key; bottom.classList.remove('on'); void bottom.offsetWidth; bottom.querySelector('.nm').textContent = name; botT.set(text, voice);
        choiceN = choices ? choices.length : 0; sel = 0; onChoice = pick;
        ch.innerHTML = choices ? choices.map((c, i) => `<span data-i="${i}"><em>${i + 1}</em>${c}</span>`).join('') : ''; ch.style.display = choices ? 'flex' : 'none'; paintSel();
        bottom.querySelector('.pa-ht').innerHTML = choices ? T.choose : T.next; more.style.display = choices ? 'none' : ''; more.textContent = last ? '■' : '▸'; bottom.classList.add('on');
      }
    },
    /** choices on screen: move the highlight (dir ±1) or read it */
    get choosing() { return choiceN > 0 && botKey !== null; }, get sel() { return sel; },
    moveSel(d) { if (choiceN) { sel = (sel + d + choiceN) % choiceN; paintSel(); } },
    hideBottom() { if (botKey !== null) { botKey = null; bottom.classList.remove('on'); } },
    typing: () => !botT.done(), finishTyping: () => botT.finish(),
    tick(dt) { sideT.tick(dt); botT.tick(dt); },
    get sideOn() { return sideKey !== null; }, get bottomOn() { return botKey !== null; },
  };
}
