// Pop-up Atlas — SOUND (C6, owned by the `sound` agent). Procedural paper foley on the kit's synths.
//
// CONTRACT (main.js / stream.js call this; keep it stable):
//   createSound() -> {
//     unlock()                         inside a pointerdown / keydown: creates the 48 kHz context, pre-renders the bank
//     flap({ size, up, key, x, z })    one hinge starting to move (size 0..1, up = rising, x/z = world position)
//     step({ walked, stepLen, surface }) every frame while walking; a footfall every stepLen (default STEP_LEN) m of `walked`
//     setListener(x, z)                every frame (the walker): distance falloff + pan, and drives the scheduler
//     cue(name, params)                'pick' {i, n} | 'voice' {role, k, side} | 'done' {} — UI / story cues (cues.js)
//     setMuted(bool), muted
//     // capture (the video is rendered offline on the fixed sim clock, so live audio is not recorded):
//     setClock(fn)                     fn() -> seconds on the sim clock (e.g. window.__atlas.time); stamps events
//     record(on = true)                on: clears and starts recording events (works without unlock); off: stops
//     events()                         [{ t, type: 'flap', size, up, key, x, z, lx, lz } | { t, type: 'step', surface, foot, n }]
//     renderWav(events = events(), duration, { offset = 0, base64 = true }) -> Promise<string base64 | ArrayBuffer>
//                                      48 kHz stereo 16-bit WAV through the SAME bank + scheduler + chain (OfflineAudioContext)
//     lastRender()                     stats of the last renderWav (voices, riffles/s, pitch spread in st, ...)
//   }
//
// Design (docs/SPEC.md SOUND; papercraft references/sound.md: soft, low, dull, sparse):
// - A wave of tiles starts 50-150 hinges a second. Every fold joins the texture, none machine-guns: fold events go
//   into a pool per direction (hinges > 20 m away never enter); a scheduler voices the pool as ONE "riffle" per slot
//   (slots 0.25-0.30 s apart, seeded jitter: <= 4 riffles/s). The lead is the best event (near, large, rising); up to 2
//   sub-flaps >= 7 dB under it, 15-28 ms behind, follow the pool's count (1 / 2-3 / 4+ events -> 0 / 1 / 2 subs).
// - Pitch: piece size (big = lower, +-4 st across 0..1) + seeded jitter (+-3.6 st), never within 0.8 st of the previous lead. Bank variants
//   are re-pitched with playbackRate, so every filter centre moves with it (the centroid follows the pitch).
// - Rise: crisp flap, +5 dB in 6-10 kHz (zero-phase band copy) + a tiny flutter (2 puffs at the ~4.5 Hz quiver).
//   Fold-back: duller (voice low-pass x0.45), -9 dB, one small slap as it lands.
// - Distance: gain 1 / (1 + (d / 8)^2), air low-pass 10 kHz -> 2.2 kHz over 20 m, pan from dx (half range). Voice cap 16.
// - Footsteps: soft paper scuffs / hollow wood taps, ~8-9 dB under the flaps, one per stepLen (STEP_LEN) m walked.
// - Chain: voices -> 50 ms "book on a table" room -> drive -> bus compressor (-34 dB, 4:1, 4 ms / 180 ms) -> makeup
//   -> master (mute) -> tanh soft limiter into a -12 dBFS ceiling. Walk RMS ~-29 dBFS.
//   A very quiet room tone (-62 dBFS RMS, 240 Hz low-pass) keeps the gaps from being digital black.
// - Everything is seeded; nothing calls Math.random.
import { playCue } from './cues.js';
import { synthFlap, synthStep, FLAP, SURFACES, hashSeed, noiseGen, grain, Biquad } from '../papercraft/lib/paper-sound.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- tuning ---------------------------------------------------------------------------------------------------------
/** The traveller's step length (m of `walked` per footfall). ONE constant: the lead sets it from the final stride. */
// ---- the page-flip sample (user 2026-11-27: "use this sound instead, quieter than the footsteps") --------------------
// public/audio/page-flip.wav: the user's page-flip-01a.mp3, trimmed to its active 0.53 s, mono 48 kHz. Decoded once
// (an OfflineAudioContext needs no user gesture); every fold plays it, its rate set by the piece's size (bigger =
// slower and lower), folds through a duller low-pass. Falls back to the procedural flip if it cannot load.
let FLIP = null;
const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';
export const flipReady = (async () => {
  try {
    const ab = await (await fetch(BASE + 'audio/page-flip.wav')).arrayBuffer();
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new OAC(1, 48000, 48000);
    const b = await oc.decodeAudioData(ab);
    FLIP = { pcm: b.getChannelData(0).slice(), sr: b.sampleRate };
  } catch (e) { console.warn('page-flip sample did not load; using the procedural flip', e); }
})();
function flipSample(up, sr) {
  let x = FLIP.pcm;
  if (FLIP.sr !== sr) { const k = FLIP.sr / sr, n = Math.floor(x.length / k), y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i * k, i0 = Math.floor(t), f = t - i0; y[i] = (x[i0] || 0) * (1 - f) + (x[i0 + 1] || 0) * f; } x = y; }
  if (up) return x.slice();
  const lp = new Biquad('lp', 3200, 0.7, sr), lp2 = new Biquad('lp', 3200, 0.7, sr), y = new Float32Array(x.length);   // fold: duller
  for (let i = 0; i < x.length; i++) y[i] = lp2.run(lp.run(x[i])) * 1.25;
  return y;
}

export const STEP_LEN = 1.75;   // lead, round 2: 1.75 m per footfall, top speed 4.0 m/s = 2.3 steps/s

export const SOUND = {
  // scheduler
  gapMin: 0.34, gapJit: 0.05,        // seconds between riffle leads (0.34-0.39 s -> <= 3 riffles in any 1 s)
  denseGap: 0.45, denseDuck: 0.708,  // a riffle within denseGap of the previous one: its subs a further -3 dB
  poolMaxAge: 0.5,                   // a pooled fold older than this was absorbed by the texture (dropped)
  subDelay: [0.015, 0.028],          // sub-flaps behind the lead (fuse with it: one riffle, one onset)
  subGain: 0.45, subDecay: 0.7,      // sub level vs the lead (-7 dB), and per further sub
  maxSubs: 2, voiceCap: 16, cullDist: 20,   // hinges beyond cullDist (m) never enter the pool
  densityGain: 0.1,                  // riffle level x (1 + densityGain * log2(count))
  minGain: 0.025,                    // silence, not quiet
  // pitch (semitones on the kit's pitch factor; FLAP centre 0.64 ~ -7.7 st)
  stCentre: 12 * Math.log2(0.64), stSize: -6, sizeRef: 0.5, stJitter: 1.5, stMinStep: 0.8, stRange: 7,
  // level + space
  flapGain: FLAP.gain * 0.25, flipCap: 0.3,   // user 2026-11-27: page flips quieter than the footsteps
  downDb: -9, falloff: 8, panSpan: 16, panScale: 0.5, airNear: 10000, airFar: 2200, airDist: 20,
  // flutter (rise) / slap (fold)
  quiverHz: 4.5, flutter: [0.1, 0.05], slap: 0.35,   // flutter: max 2 puffs (the retuned spring quivers ~2.5 cycles)
  // footsteps
  stepLen: STEP_LEN, stepGain: 0.008, stepJitSt: 1.2,   // footfall every stepLen m of `walked`, phase stepLen / 2
  // master
  master: 2.5, ceiling: 0.25,   // 2026-11-27: flips sit under the footsteps (flapGain + flipCap); master +8 dB so the quieter mix is still clear on laptop speakers
  knee: 0.16, roomTone: 0.0006,   // soft limit: tanh from -16 dBFS into a -12 dBFS ceiling
  // bus compression (lead's round-1 request: RMS ~-29 dBFS while walking, peaks <= -6 dBFS)
  drive: 0.5, makeup: 2.25, comp: { threshold: -40, knee: 10, ratio: 6, attack: 0.002, release: 0.2 },
  // rise snap: + this much of a zero-phase 6-10 kHz band copy (measured +5.3 dB there on the rise bank); folds get none
  foldAir: 0.45,   // folds: the voice low-pass x this (duller)
  snap: 2.0,
};
const PAPER_STEP = { bedHz: 1250, bedQ: 0.6, bedGain: 0.75, resHz: [800, 1500], resQ: [1.0, 1.1], grain: 0.16, scuffs: 3, lpHz: 1800, knock: 0, gain: 0.85 };
const WOOD_STEP = { ...SURFACES.wood, gain: 0.95 };

// ---- the bank: 24 flaps + 8 steps, pre-rendered once per sample rate ------------------------------------------------
const BANK_SIZES = [0.25, 0.5, 0.8], BANK_ST = [-1.5, -0.5, 0.5, 1.5];   // seeds differ; pitch comes from playbackRate
const banks = new Map();
function flapDur(size, pitch, r) { return lerp(FLAP.durMin, FLAP.durMax, Math.pow(size, FLAP.durCurve)) * Math.pow(pitch, -FLAP.durPitch) * (1 + (r * 2 - 1) * FLAP.durJitter); }
const UP_F = { ...FLAP, tick: 0.055, lpHz: 2900 };     // rise: a little crisper
const DOWN_F = { ...FLAP, lpHz: 2100 };                // fold: duller
// ---- page flip (user request 2026-11-26: "make the fold sound a paper flip, quieter") ---------------------------------
// A book page turning, in four parts: the finger lets the corner go (a tiny dry tick), the sheet sweeps through the air
// (band-passed noise whose centre rises then falls as the page passes the ear, a bell envelope), the paper crinkles
// while it bends (sparse grains + a ~28 Hz flutter of the swish), and the page settles on the stack (a soft low pat +
// two grains). Size = a longer, lower sweep; rise = airier, a lighter landing; fold = shorter, duller, a firmer landing.
function retune(f, type, hz, q, sr) { const n = new Biquad(type, hz, q, sr); f.b0 = n.b0; f.b1 = n.b1; f.b2 = n.b2; f.a1 = n.a1; f.a2 = n.a2; }
function synthPageFlip({ size = 0.5, up = true, pitch = 0.64, seed = 1, sr = 48000 }) {
  const r = mulberry32(seed ^ 0x5bd1e995), noise = noiseGen(seed | 1), k = pitch / 0.64;
  const swish = (0.16 + 0.2 * size) * (up ? 1.08 : 0.88) / Math.sqrt(k) * (0.92 + r() * 0.16);
  const t0 = 0.006, land = t0 + swish * 0.92, total = land + 0.09, n = Math.ceil(total * sr);
  const out = new Float32Array(n);
  // the corner lets go
  grain(out, sr, noise, 0.0015, 0.35, 0.0007); grain(out, sr, noise, 0.0035, 0.18, 0.0005);
  // the sweep: a bell of band-passed air, the band rising past the ear and falling away; a slight crinkle flutter
  const bp = new Biquad('bp', 1500, 1.1, sr), bp2 = new Biquad('bp', 3000, 1.4, sr), lo = (up ? 900 : 700) * k, hi = (up ? 3600 : 2600) * k * (1 - size * 0.25);
  const flutHz = 24 + r() * 10, ph = r() * 6.28, i0 = Math.floor(t0 * sr), m = Math.floor(swish * sr);
  for (let i = 0; i < m; i++) {
    const u = i / m;
    if (i % 32 === 0) { const c = lo + (hi - lo) * Math.sin(Math.PI * Math.min(1, u * 1.15)); retune(bp, 'bp', c, 1.1, sr); retune(bp2, 'bp', c * 1.9, 1.4, sr); }
    const env = Math.pow(Math.sin(Math.PI * u), 1.6) * (0.82 + 0.18 * Math.sin(2 * Math.PI * flutHz * i / sr + ph));
    const x = noise();
    out[i0 + i] += (bp.run(x) * 1.0 + bp2.run(x) * 0.45) * env;
  }
  // the crinkle: sparse paper grains while the sheet bends, densest mid-sweep
  const grains = Math.round((up ? 10 : 6) + size * 8);
  for (let g = 0; g < grains; g++) { const u = 0.15 + 0.7 * r(); grain(out, sr, noise, t0 + u * swish, (0.05 + r() * 0.08) * Math.sin(Math.PI * u), 0.0004 + r() * 0.0006); }
  // the page settles: a soft low pat + two small grains
  const pat = new Float32Array(n), pn = noiseGen((seed * 7) | 1);
  grain(pat, sr, pn, land, up ? 0.45 : 0.8, 0.004); grain(pat, sr, pn, land + 0.004, up ? 0.2 : 0.35, 0.003);
  const pl = new Biquad('lp', (up ? 900 : 650) * k, 0.7, sr), pb = new Biquad('bp', (up ? 420 : 320) * k, 1.0, sr);
  for (let i = 0; i < n; i++) out[i] += pl.run(pb.run(pat[i])) * 2.2;
  grain(out, sr, noise, land + 0.002, 0.06, 0.0006); grain(out, sr, noise, land + 0.011, 0.035, 0.0005);
  // gentle overall tone: no harsh top, no rumble
  const hp = new Biquad('hp', 140, 0.7, sr), lp = new Biquad('lp', up ? 7000 : 5000, 0.6, sr);
  let peak = 0; for (let i = 0; i < n; i++) { out[i] = lp.run(hp.run(out[i])); peak = Math.max(peak, Math.abs(out[i])); }
  const fi = Math.floor(0.001 * sr), fo = Math.floor(0.02 * sr), g = 0.9 / (peak || 1);
  for (let i = 0; i < n; i++) out[i] *= g * Math.min(1, i / fi, (n - 1 - i) / fo);
  return out;
}

function addFlutter(src, sr, dur, pitch, seed) {
  // the hinge quivers ~4.5 Hz after its overshoot: three soft air puffs at the turning points, decaying
  const half = 1 / (2 * SOUND.quiverHz), t0 = dur * 0.55, n = Math.ceil((t0 + half * SOUND.flutter.length + 0.05) * sr);
  const out = new Float32Array(Math.max(n, src.length)); out.set(src);
  const noise = noiseGen(seed | 1), rng = mulberry32(seed ^ 0x77), tmp = new Float32Array(out.length);
  SOUND.flutter.forEach((a, k) => {
    const tc = t0 + (k + 1) * half * (0.94 + rng() * 0.12), i0 = Math.floor(tc * sr), len = Math.floor(0.028 * sr);
    for (let i = 0; i < len && i0 + i < tmp.length; i++) { const t = i / sr, env = Math.min(1, t / 0.004) * Math.exp(-t / 0.009); tmp[i0 + i] += noise() * env * a; }
    for (let g = 0; g < 2; g++) grain(tmp, sr, noise, tc + 0.002 + rng() * 0.008, a * 0.6, 0.0006);
  });
  const bp = new Biquad('bp', 1400 * pitch / 0.64, 0.8, sr), lp = new Biquad('lp', 2200, 0.6, sr);
  for (let i = 0; i < tmp.length; i++) out[i] += lp.run(bp.run(tmp[i])) * 2.2;
  return out;
}
function addSnap(src, sr) {   // paper snap: + SOUND.snap x a ZERO-PHASE 6-10 kHz band copy (forward-backward), rise only
  const band = (x) => { const h = new Biquad('hp', 6000, 0.7, sr), l = new Biquad('lp', 10000, 0.7, sr), y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = l.run(h.run(x[i])); return y; };
  const y = band(band(src).reverse()).reverse(), out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = src[i] + SOUND.snap * y[i];
  return out;
}
function addSlap(src, sr, dur, pitch, seed) {
  // the card lands on the page: one small dull slap near the end
  const out = new Float32Array(src.length + Math.floor(0.03 * sr)); out.set(src);
  const noise = noiseGen(seed | 1), tmp = new Float32Array(out.length), tc = dur * 0.86;
  grain(tmp, sr, noise, tc, SOUND.slap, 0.003); grain(tmp, sr, noise, tc + 0.0025, SOUND.slap * 0.5, 0.002);
  const bp = new Biquad('bp', 560 * pitch / 0.64, 1.2, sr), lp = new Biquad('lp', 1500, 0.6, sr);
  for (let i = 0; i < tmp.length; i++) out[i] += lp.run(bp.run(tmp[i])) * 1.6;
  const nf = Math.floor(0.006 * sr); for (let i = 0; i < nf; i++) out[out.length - 1 - i] *= i / nf;
  return out;
}
/**
 * The bank for one sample rate. Built progressively: `fill(k)` synthesises k more variants (~1-6 ms each); the live
 * player fills one variant per (direction, size) at unlock and the rest on idle timers, the offline render fills all.
 */
export function buildBank(sr = 48000) {
  if (banks.has(sr)) return banks.get(sr);
  const jobs = [], bank = { sr, flaps: [], steps: [], ms: 0, get ready() { return jobs.length === 0; } };
  // order: one of each (direction, size) first, then the steps, then the other seeds
  BANK_ST.forEach((dst, k) => { for (const up of [true, false]) for (const size of BANK_SIZES) jobs.push(() => {
    const seed = hashSeed('atlas-flap', up, size, k), r = mulberry32(seed);
    const st = SOUND.stCentre + dst, pitch = Math.pow(2, st / 12), dur = flapDur(size, pitch, r());
    // the user's page-flip sample (procedural flip if it failed to load)
    const buf = FLIP ? flipSample(up, sr) : synthPageFlip({ size, up, pitch, seed: (r() * 4294967296) >>> 0 ^ (dur * 1e6 | 0), sr });
    bank.flaps.push({ buf, up, size, st, dur: buf.length / sr });
  }); if (k === 0) for (const [surface, V] of [['paper', PAPER_STEP], ['wood', WOOD_STEP]]) for (let j = 0; j < 4; j++) jobs.push(() => {
    SURFACES['atlas-' + surface] = V;
    const { buf, level } = synthStep({ surface: 'atlas-' + surface, foot: j & 1, seed: hashSeed('atlas-step', surface, j), sr });
    bank.steps.push({ buf, surface, foot: j & 1, level: level / 0.02, dur: buf.length / sr });
  }); });
  bank.fill = (k = Infinity) => { const t0 = performance.now(); while (k-- > 0 && jobs.length) jobs.shift()(); bank.ms += performance.now() - t0; return bank; };
  banks.set(sr, bank);
  return bank;
}
function pickFlap(bank, up, size, seed = 0) {   // nearest size bin, then one of its seeds (all bank seeds sit within +-1.5 st)
  let bs = null, bd = 1e9;
  for (const v of bank.flaps) if (v.up === up && Math.abs(v.size - size) < bd) { bd = Math.abs(v.size - size); bs = v.size; }
  const list = bank.flaps.filter((v) => v.up === up && v.size === bs);
  return list.length ? list[seed % list.length] : bank.flaps[seed % Math.max(1, bank.flaps.length)];   // (bank still filling)
}

// ---- the scheduler (pure: the same code drives the live context and the offline render) -----------------------------
export class Scheduler {
  constructor({ seed = 1, play }) {
    this.play = play; this.rng = mulberry32(seed); this.lx = 0; this.lz = 0;
    this.pools = { up: [], down: [] }; this.nextSlot = -1e9; this.lastSt = null; this.ends = [];
    this.stats = { events: 0, riffles: 0, subs: 0, dropped: 0, capped: 0, leadSt: [] };
  }
  listener(x, z) { this.lx = x; this.lz = z; }
  _space(x, z, lx = this.lx, lz = this.lz) {
    const dx = (x ?? lx) - lx, dz = (z ?? lz) - lz, d = Math.hypot(dx, dz);
    return { d, g: 1 / (1 + (d / SOUND.falloff) ** 2), pan: clamp(dx / SOUND.panSpan, -1, 1) * SOUND.panScale };
  }
  flap(e, t) {
    this.stats.events++;
    const sp = this._space(e.x, e.z, e.lx ?? this.lx, e.lz ?? this.lz), size = clamp(e.size ?? 0.4, 0, 1), up = e.up !== false;
    if (sp.d > SOUND.cullDist) { this.stats.culled = (this.stats.culled || 0) + 1; return; }
    const score = sp.g * (0.6 + 0.4 * size) * (up ? 1 : 0.7);
    (up ? this.pools.up : this.pools.down).push({ t, size, up, ...sp, score });
    this.flush(t);
  }
  _voices(t) { this.ends = this.ends.filter((e) => e > t); return this.ends.length; }
  flush(t) {
    for (const k of ['up', 'down']) { const p = this.pools[k], n = p.length; this.pools[k] = p.filter((e) => t - e.t < SOUND.poolMaxAge); this.stats.dropped += n - this.pools[k].length; }
    if (t < this.nextSlot) return;
    const U = this.pools.up, D = this.pools.down;
    if (!U.length && !D.length) return;
    const top = (p) => p.reduce((m, e) => Math.max(m, e.score), 0);
    const pool = (U.length && (!D.length || top(U) >= top(D) * 0.9)) ? U : D;
    if (pool === U) this.pools.up = []; else this.pools.down = [];
    this._riffle(pool, t);
  }
  _riffle(pool, t) {
    const r = this.rng;
    const dense = t - (this.prevT ?? -1e9) < SOUND.denseGap; this.prevT = t;
    this.nextSlot = t + SOUND.gapMin + r() * SOUND.gapJit;
    pool.sort((a, b) => b.score - a.score);
    const lead = pool[0], count = pool.length;
    const dens = 1 + SOUND.densityGain * Math.log2(count);
    // user 2026-11-27: never louder than a footstep: the nearest, biggest flips are capped at flipCap of flapGain
    const lvl = (e) => Math.min(SOUND.flapGain * SOUND.flipCap, SOUND.flapGain * lerp(FLAP.sizeGainMin, 1, e.size) * (e.up ? 1 : Math.pow(10, SOUND.downDb / 20)) * e.g * dens);
    if (lvl(lead) < SOUND.minGain * SOUND.flapGain) { this.stats.dropped += count; return; }
    if (this._voices(t) >= SOUND.voiceCap) { this.stats.capped += count; return; }
    // lead pitch: size + seeded jitter, never within stMinStep of the previous lead
    const stOf = (e) => clamp(SOUND.stCentre + SOUND.stSize * (e.size - SOUND.sizeRef) + (r() * 2 - 1) * SOUND.stJitter, SOUND.stCentre - SOUND.stRange, SOUND.stCentre + SOUND.stRange);
    let st = stOf(lead);
    if (this.lastSt != null && Math.abs(st - this.lastSt) < SOUND.stMinStep) {
      const dir = st >= this.lastSt ? 1 : -1; let c = this.lastSt + dir * SOUND.stMinStep * 1.5;
      if (Math.abs(c - SOUND.stCentre) > SOUND.stRange) c = this.lastSt - dir * SOUND.stMinStep * 1.5;
      st = c;
    }
    this.lastSt = st; this.stats.riffles++; this.stats.leadSt.push(st); (this.stats.leadT ||= []).push(t);
    const jit = 0.004 + r() * 0.018;                          // off the 60 Hz frame grid
    this.ends.push(this.play({ when: t + jit, up: lead.up, size: lead.size, st, gain: lvl(lead), pan: lead.pan, d: lead.d, seed: (r() * 4294967296) >>> 0 }));
    // subs: density follows the count
    const nSub = Math.min(SOUND.maxSubs, Math.floor(Math.log2(count)), count - 1);
    let when = t + jit, g = SOUND.subGain * (dense ? SOUND.denseDuck : 1);
    for (let k = 1; k <= nSub; k++) {
      if (this._voices(t) >= SOUND.voiceCap - 1) { this.stats.capped++; break; }
      const e = pool[Math.min(pool.length - 1, k + Math.floor(r() * Math.max(1, (pool.length - 1) / nSub)))];
      when += lerp(SOUND.subDelay[0], SOUND.subDelay[1], r());
      const s = stOf(e) + (r() < 0.5 ? -1 : 1) * 0.6;
      this.ends.push(this.play({ when, up: e.up, size: e.size, st: s, gain: lvl(e) * g, pan: e.pan, d: e.d, seed: (r() * 4294967296) >>> 0, sub: true }));
      g *= SOUND.subDecay; this.stats.subs++;
    }
  }
  step(e, t) {   // a footfall (already detected from `walked`)
    const r = mulberry32(hashSeed('stepv', e.n ?? 0));
    return this.play({ when: t + 0.002, step: true, surface: e.surface, foot: e.foot, st: (r() * 2 - 1) * SOUND.stepJitSt, gain: SOUND.stepGain * Math.pow(10, (r() * 2 - 1) * 1.5 / 20), pan: (e.foot ? 0.07 : -0.07) * SOUND.panScale, d: 0, seed: (r() * 4294967296) >>> 0 });
  }
}

// ---- the audio graph (shared by live + offline) -------------------------------------------------------------------
function roomIR(ctx, seed = 7) {   // 50 ms "book on a small wooden table" (papercraft references/sound.md §6)
  const sr = ctx.sampleRate, n = Math.ceil(0.05 * sr), ir = ctx.createBuffer(2, n, sr), r = mulberry32(seed);
  const taps = [[0.0013, 0.26, 0], [0.0049, 0.13, -0.6], [0.0071, 0.12, 0.6], [0.0117, 0.08, -0.8], [0.0143, 0.075, 0.8], [0.0196, 0.05, -0.4], [0.0233, 0.045, 0.5]];
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); d[0] = 1;
    let lp = 0; const a = 1 - Math.exp((-2 * Math.PI * 3200) / sr);
    for (let i = Math.round(0.003 * sr); i < n; i++) { lp += a * (r() * 2 - 1 - lp); const t = i / sr - 0.003; d[i] += lp * 0.03 * Math.exp(-t / 0.009) * Math.min(1, t / 0.002); }
    for (const [t, g, pan] of taps) { const i = Math.round(t * sr), gg = g * Math.min(1, ch ? 1 + pan : 1 - pan); d[i - 1] += gg * 0.25; d[i] += gg * 0.5; d[i + 1] += gg * 0.25; }
    for (let i = n - Math.round(0.004 * sr); i < n; i++) d[i] *= (n - i) / (0.004 * sr);
  }
  return ir;
}
function limiterCurve() {   // linear to `knee`, tanh into the ceiling
  const c = SOUND.ceiling, k = SOUND.knee, curve = new Float32Array(8193);
  for (let i = 0; i < curve.length; i++) { const x = i / 4096 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a <= k ? a : k + (c - k) * Math.tanh((a - k) / (c - k))); }
  return curve;
}
function buildGraph(ctx, bank, { tone: withTone = true } = {}) {
  const bus = ctx.createGain();
  const conv = ctx.createConvolver(); conv.normalize = false; conv.buffer = roomIR(ctx);
  const comp = ctx.createDynamicsCompressor(), C = SOUND.comp;
  comp.threshold.value = C.threshold; comp.knee.value = C.knee; comp.ratio.value = C.ratio; comp.attack.value = C.attack; comp.release.value = C.release;
  const makeup = ctx.createGain(); makeup.gain.value = SOUND.makeup;
  const drive = ctx.createGain(); drive.gain.value = SOUND.drive;   // into the compressor: less drive = more crest (clear leads)
  const master = ctx.createGain(); master.gain.value = SOUND.master;
  const lim = ctx.createWaveShaper(); lim.curve = limiterCurve(); lim.oversample = '2x';
  bus.connect(conv); conv.connect(drive); drive.connect(comp); comp.connect(makeup); makeup.connect(master); master.connect(lim); lim.connect(ctx.destination);
  // room tone: 4 s seeded noise loop, 240 Hz low-pass, rumble removed, 1.5 s fade-in; R = L shifted by 2 s
  function startTone() {
    const sr = ctx.sampleRate, n = 4 * sr, tb = ctx.createBuffer(2, n, sr), d = tb.getChannelData(0), d1 = tb.getChannelData(1);
    const nz = noiseGen(0x5eed), lp1 = new Biquad('lp', 240, 0.6, sr), lp2 = new Biquad('lp', 240, 0.6, sr), hp = new Biquad('hp', 45, 0.7, sr);
    const xf = Math.floor(0.25 * sr), v = new Float32Array(n + xf), warm = Math.floor(0.2 * sr);
    for (let i = 0; i < n + xf + warm; i++) { const y = hp.run(lp2.run(lp1.run(nz()))); if (i >= warm) v[i - warm] = y; }
    for (let i = 0; i < n; i++) { if (i < xf) { const u = i / xf; d[i] = v[i] * Math.sqrt(u) + v[n + i] * Math.sqrt(1 - u); } else d[i] = v[i]; }  // seamless loop
    let ss = 0; for (let i = 0; i < n; i++) ss += d[i] * d[i]; const g = 1 / Math.sqrt(ss / n);
    for (let i = 0; i < n; i++) d[i] *= g;
    for (let i = 0; i < n; i++) d1[i] = d[(i + n / 2) % n];
    const tone = ctx.createBufferSource(); tone.buffer = tb; tone.loop = true;
    const t0 = ctx.currentTime, tg = ctx.createGain(); tg.gain.setValueAtTime(0, t0); tg.gain.linearRampToValueAtTime(SOUND.roomTone, t0 + 1.5);
    tone.connect(tg); tg.connect(master); tone.start(t0);
  }
  if (withTone === true) startTone();
  // AudioBuffers of the bank for this context
  const ab = new Map(), toAB = (v) => { let b = ab.get(v); if (!b) { b = ctx.createBuffer(1, v.buf.length, ctx.sampleRate); b.getChannelData(0).set(v.buf); ab.set(v, b); } return b; };
  /** play one scheduler command; returns its end time */
  function play(cmd) {
    let v, rate;
    if (cmd.step) {
      const list = bank.steps.filter((s) => s.surface === (cmd.surface === 'wood' ? 'wood' : 'paper') && s.foot === (cmd.foot & 1));
      if (!list.length) return cmd.when;
      v = list[cmd.seed % list.length]; rate = Math.pow(2, cmd.st / 12);
    } else {
      v = pickFlap(bank, cmd.up, cmd.size, cmd.seed); if (!v) return cmd.when;
      rate = Math.pow(2, clamp(cmd.st - v.st, -9, 9) / 12);
    }
    const when = Math.max(cmd.when, ctx.currentTime);
    const src = ctx.createBufferSource(); src.buffer = toAB(v); src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = cmd.gain * (cmd.step ? v.level : 1);
    const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.Q.value = 0.5;
    air.frequency.value = lerp(SOUND.airNear, SOUND.airFar, clamp(cmd.d / SOUND.airDist, 0, 1)) * (cmd.step || cmd.up ? 1 : SOUND.foldAir);
    const p = ctx.createStereoPanner(); p.pan.value = clamp(cmd.pan, -1, 1);
    src.connect(air); air.connect(g); g.connect(p); p.connect(bus);
    src.start(when);
    src.onended = () => { src.disconnect(); air.disconnect(); g.disconnect(); p.disconnect(); };
    return when + v.dur / rate;
  }
  return { bus, master, play, startTone };
}

// ---- WAV ------------------------------------------------------------------------------------------------------------
function wavBytes(buffer) {
  const ch = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true);
  out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = clamp(data[c][i], -1, 1); out.setInt16(o, v < 0 ? v * 32768 : v * 32767, true); o += 2; }
  return out.buffer;
}
function toBase64(ab) {
  const u = new Uint8Array(ab); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---- footfall detector --------------------------------------------------------------------------------------------
function footfalls() {
  let last = null, lastW = 0;
  return (walked, L = SOUND.stepLen) => {
    const n = Math.floor((walked - L / 2) / L);
    if (last === null || walked < lastW - 0.01) { last = n; lastW = walked; return null; }
    lastW = walked;
    if (n > last) { last = n; return n; }
    return null;
  };
}

// ---- createSound --------------------------------------------------------------------------------------------------
export function createSound() {
  let ctx = null, graph = null, sched = null, muted = false, clock = () => performance.now() / 1000;
  let recording = false, rec = [], lx = 0, lz = 0, last = null;
  const samples = {};   // name -> Promise<AudioBuffer | null>
  const foot = footfalls();
  const live = () => ctx && sched && !muted && ctx.state === 'running';
  const api = {
    unlock() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
        try { ctx = new AC({ sampleRate: 48000, latencyHint: 'interactive' }); } catch { ctx = new AC(); }
        flipReady.then(() => {   // the sample first, then the bank (fills on short timers, never blocking a frame)
          const bank = buildBank(ctx.sampleRate);
          graph = buildGraph(ctx, bank, { tone: 'later' });
          const more = () => { bank.fill(2); api.bankMs = Math.round(bank.ms); if (!bank.ready) setTimeout(more, 30); else setTimeout(graph.startTone, 30); };
          setTimeout(more, 0);
          graph.master.gain.value = muted ? 0 : SOUND.master;
          sched = new Scheduler({ seed: 0xa71a5, play: graph.play });
          sched.listener(lx, lz);
          api.bankMs = Math.round(bank.ms);
        });
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    },
    flap({ size = 0.4, up = true, key = '', x, z } = {}) {
      if (recording) rec.push({ t: clock(), type: 'flap', size, up, key: String(key), x, z, lx, lz });
      if (live()) sched.flap({ size, up, x, z }, ctx.currentTime + 0.01);
    },
    step({ walked = 0, stepLen = null, surface = 'paper' } = {}) {   // stepLen: main.js passes the stride's; else STEP_LEN
      const n = foot(walked, stepLen || SOUND.stepLen); if (n === null) return;
      const e = { surface: surface === 'wood' ? 'wood' : 'paper', foot: n & 1, n };
      if (recording) rec.push({ t: clock(), type: 'step', ...e });
      if (live()) sched.step(e, ctx.currentTime + 0.01);
    },
    cue(name, params = {}) {
      const e = { ...params, cue: name };
      if (recording) rec.push({ t: clock(), type: 'cue', ...e });
      if (live() && graph) playCue(ctx, graph.bus, e, ctx.currentTime + 0.01);
    },
    /** a one-shot sample from public/audio (decoded once, cached), through the master (so mute applies).
     *  pan: number or [from, to] swept over the sample; gain 0..1 */
    sample(name, { gain = 0.6, pan = 0 } = {}) {
      if (!live() || !graph) return;
      const go = (buf) => {
        const t = ctx.currentTime + 0.02, src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
        src.buffer = buf; g.gain.value = gain;
        const [p0, p1] = Array.isArray(pan) ? pan : [pan, pan];
        p.pan.setValueAtTime(clamp(p0, -1, 1), t); p.pan.linearRampToValueAtTime(clamp(p1, -1, 1), t + buf.duration);
        src.connect(g).connect(p).connect(graph.master); src.start(t);
      };
      samples[name] ||= fetch(BASE + 'audio/' + name + '.mp3').then((r) => r.arrayBuffer()).then((ab) => ctx.decodeAudioData(ab)).catch((e) => { console.warn('sample ' + name + ' did not load', e); return null; });
      samples[name].then((buf) => buf && live() && go(buf));
    },
    setListener(x, z) {
      lx = x; lz = z;
      if (live()) { sched.listener(x, z); sched.flush(ctx.currentTime + 0.01); }
    },
    setMuted(m) { muted = !!m; if (graph) graph.master.gain.setTargetAtTime(muted ? 0 : SOUND.master, ctx.currentTime, 0.015); },
    get muted() { return muted; },
    get ctx() { return ctx; },
    // ---- capture ----
    setClock(fn) { clock = fn; },
    record(on = true) { if (on) rec = []; recording = !!on; return rec.length; },
    events() { return rec.slice(); },
    lastRender() { return last; },
    async renderWav(events = rec, duration = null, { offset = 0, base64 = true, sampleRate = 48000, only = null, tone = !only } = {}) {
      await flipReady;
      const ev = [...events].map((e) => ({ ...e, t: e.t - offset })).filter((e) => e.t >= 0 && (!only || e.type === only)).sort((a, b) => a.t - b.t);
      const dur = duration ?? ((ev.length ? ev[ev.length - 1].t : 0) + 1);
      const t0 = performance.now(), bank = buildBank(sampleRate).fill();
      const octx = new OfflineAudioContext(2, Math.ceil(dur * sampleRate), sampleRate);
      const g = buildGraph(octx, bank, { tone });
      const s = new Scheduler({ seed: 0xa71a5, play: g.play });
      // replay on a 60 Hz frame clock, exactly like the live loop (flap -> flush; setListener -> flush every frame)
      const fdt = 1 / 60; let k = 0, steps = 0;
      for (let t = 0; t < dur; t += fdt) {
        while (k < ev.length && ev[k].t <= t + 1e-9) {
          const e = ev[k++];
          if (e.type === 'flap') { s.listener(e.lx ?? 0, e.lz ?? 0); s.flap(e, e.t); }
          else if (e.type === 'step') { s.step(e, e.t); steps++; }
          else if (e.type === 'cue') playCue(octx, g.bus, e, e.t);
        }
        s.flush(t);
      }
      const buf = await octx.startRendering();
      const st = s.stats.leadSt, mean = st.reduce((a, b) => a + b, 0) / Math.max(1, st.length);
      const sd = Math.sqrt(st.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, st.length));
      const lt = s.stats.leadT || []; let maxR = 0; for (let i = 0, j = 0; i < lt.length; i++) { while (lt[i] - lt[j] >= 1) j++; maxR = Math.max(maxR, i - j + 1); }
      let minStep = 1e9; for (let i = 1; i < st.length; i++) minStep = Math.min(minStep, Math.abs(st[i] - st[i - 1]));
      last = { duration: dur, events: ev.length, flapEvents: s.stats.events, steps, riffles: s.stats.riffles, subs: s.stats.subs,
        dropped: s.stats.dropped, capped: s.stats.capped, rifflesPerSec: +(s.stats.riffles / dur).toFixed(2), maxRifflesIn1s: maxR, culled: s.stats.culled || 0,
        leadStSigma: +sd.toFixed(2), leadMinStepSt: +minStep.toFixed(2), renderMs: Math.round(performance.now() - t0), bankMs: Math.round(bank.ms) };
      const wav = wavBytes(buf);
      return base64 ? toBase64(wav) : wav;
    },
    SOUND,
  };
  return api;
}
