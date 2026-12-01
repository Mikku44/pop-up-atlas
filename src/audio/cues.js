// Pop-up Atlas — UI / story cues (user 2026-12-01: "sounds for collecting stars, NPCs talking, and finishing a quest").
// Small Web Audio synths built from nodes, so the same code plays live and inside the OfflineAudioContext of renderWav.
//   pick  { i, n }          a soft glass-bell "ting" + a paper whisk; i-th of n climbs a major pentatonic (progress you can hear)
//   voice { role, k, side } one babble syllable (formant-filtered triangle), pitch + vowel per NPC role, seeded by k
//   done  {}                quest complete: a four-note bell arpeggio, a soft chord and a few sparkles (~1.6 s)
// Everything is seeded (no Math.random) so captures are deterministic. All of it goes into the shared bus
// (room -> compressor -> master), so mute and the limiter apply.
import { hashSeed } from '../papercraft/lib/paper-sound.js';

export const CUE = { pick: 0.0065, done: 0.0075, voice: 0.0027, voiceSide: 0.0011 };   // linear gains into the bus (tuned against the footsteps)

// voice per role: base pitch (Hz) and brightness (formant shift)
export const VOICES = {
  postie: [250, 1.05], shepherd: [190, 0.95], farmer: [165, 0.9], baker: [290, 1.1],
  lamplighter: [145, 0.85], child: [410, 1.25], miller: [180, 0.92], fisher: [215, 1.0],
};
const VOWELS = [[800, 1200], [500, 1850], [330, 2250], [520, 920], [380, 820]];
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** a struck bell: fundamental + two inharmonic partials, exponential decay */
function bell(ctx, out, f, when, gain, decay = 0.35, pan = 0) {
  const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out);
  const parts = [[1, 1, decay], [2.76, 0.22, decay * 0.45], [5.4, 0.07, decay * 0.2]];
  let end = when;
  for (const [m, g, d] of parts) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * m;
    const e = ctx.createGain(); e.gain.setValueAtTime(0, when); e.gain.linearRampToValueAtTime(gain * g, when + 0.004);
    e.gain.setTargetAtTime(0, when + 0.004, d);
    o.connect(e); e.connect(p); o.start(when); o.stop(when + 0.004 + d * 6); end = Math.max(end, when + d * 6);
    o.onended = () => { o.disconnect(); e.disconnect(); };
  }
  return end;
}

/** a short band-passed noise whisk (the paper part) */
function whisk(ctx, out, when, gain, hz = 3200, dur = 0.07, seed = 1) {
  const sr = ctx.sampleRate, n = Math.ceil(dur * sr), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), r = rng(seed);
  for (let i = 0; i < n; i++) { const t = i / n; d[i] = (r() * 2 - 1) * Math.sin(Math.PI * t) ** 2; }
  const s = ctx.createBufferSource(); s.buffer = b;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = hz; bp.Q.value = 0.9;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(bp); bp.connect(g); g.connect(out); s.start(when);
  s.onended = () => { s.disconnect(); bp.disconnect(); g.disconnect(); };
}

export function playCue(ctx, out, e, when) {
  when = Math.max(when, ctx.currentTime);
  if (e.cue === 'pick') {
    const i = Math.max(0, Math.min(PENTA.length - 1, (e.i ?? 1) - 1)), f = 784 * PENTA[i], G = CUE.pick;
    whisk(ctx, out, when, G * 0.5, 3400, 0.06, hashSeed('pickw', e.i ?? 0));
    bell(ctx, out, f, when + 0.015, G, 0.3, 0.1);
    bell(ctx, out, f * 1.5, when + 0.085, G * 0.45, 0.25, 0.2);   // the little sparkle on top
    if (e.n && e.i >= e.n) bell(ctx, out, f * 2, when + 0.16, G * 0.35, 0.3, -0.1);   // the last one rings once more
  } else if (e.cue === 'done') {
    const G = CUE.done, base = 523.25, r = rng(hashSeed('done', e.k ?? 0));
    whisk(ctx, out, when, G * 0.6, 2600, 0.12, 7);
    [1, 5 / 4, 3 / 2, 2].forEach((m, j) => bell(ctx, out, base * m, when + 0.02 + j * 0.115, G * (0.75 + j * 0.1), 0.32, -0.3 + j * 0.2));
    const tc = when + 0.5;
    [2, 5 / 2, 3].forEach((m, j) => bell(ctx, out, base * m, tc + j * 0.012, G * 0.55, 0.6, (j - 1) * 0.4));
    for (let j = 0; j < 5; j++) bell(ctx, out, base * 4 * PENTA[Math.floor(r() * 6)], tc + 0.12 + j * 0.11 + r() * 0.05, G * 0.12, 0.15, r() * 1.2 - 0.6);
  } else if (e.cue === 'voice') {
    const [hz, bright] = VOICES[e.role] || [220, 1], r = rng(hashSeed('voice', e.role || '', e.k ?? 0));
    const f = hz * Math.pow(2, (r() * 7 - 3) / 12), dur = 0.055 + r() * 0.035, G = e.side ? CUE.voiceSide : CUE.voice;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(f * 1.04, when); o.frequency.exponentialRampToValueAtTime(f * 0.93, when + dur);
    const env = ctx.createGain(); env.gain.setValueAtTime(0, when); env.gain.linearRampToValueAtTime(G, when + 0.008);
    env.gain.setValueAtTime(G, when + dur * 0.6); env.gain.linearRampToValueAtTime(0, when + dur);
    const [f1, f2] = VOWELS[Math.floor(r() * VOWELS.length)];
    const sum = ctx.createGain(); sum.gain.value = 1;
    const b1 = ctx.createBiquadFilter(); b1.type = 'bandpass'; b1.frequency.value = f1 * bright; b1.Q.value = 3;
    const b2 = ctx.createBiquadFilter(); b2.type = 'bandpass'; b2.frequency.value = f2 * bright; b2.Q.value = 4;
    const g2 = ctx.createGain(); g2.gain.value = 0.55;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const g0 = ctx.createGain(); g0.gain.value = 0.35;
    const p = ctx.createStereoPanner(); p.pan.value = e.side ? 0.35 : 0;
    o.connect(env); env.connect(b1); env.connect(b2); env.connect(lp); b1.connect(sum); b2.connect(g2); g2.connect(sum); lp.connect(g0); g0.connect(sum);
    sum.gain.value = 2.2; sum.connect(p); p.connect(out);
    o.start(when); o.stop(when + dur + 0.02);
    o.onended = () => [o, env, b1, b2, g2, lp, g0, sum, p].forEach((x) => x.disconnect());
  }
}
