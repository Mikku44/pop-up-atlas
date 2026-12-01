// Pop-up Atlas — FOLD CHOREOGRAPHY (owned by the `motion` agent). Measured by tools/motion/sim.mjs.
// CONTRACT (stream.js uses it):
//   MOTION = { upRadius, behind, hysteresis, ... }   (upRadius is a getter: 15 m walking, breathes out to 26 m standing;
//                                                    behind/hysteresis are getters: fold > 10 m, re-rise < 6 m, rope)
//   pieceDelay(h, up, ord, n) -> seconds after the tile's trigger (ord 0..1: 0 = rises first; n = pieces in the tile)
//   tileDelay(distanceFromWalker, up) -> seconds (folds are rate-limited here: <= 2 tile fold starts per 0.1 s)
//   makeSpring(size, seedish) -> PopSpring { p, set(t), step(dt), reset(p), atRest }
// stream.js sets MOTION.travel / MOTION.time / MOTION.hero every update; motion.js reads time and hero from them.
//
// Round 2 (critic: "jelly"; brief: "overshoot and settle with a SLIGHT wobble"): a tighter spring of our own, the rise
// placed in the sharp middle of the frame (15 m ring), a quick tile stagger, a fixed fold line 10 m behind.

const hash = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------------------------------------------------------
// the spring
// ---------------------------------------------------------------------------------------------------------------
export const SPRING = {
  fq: 2.775, fx: 0.406,   // latched quiver Hz = fq * size^-fx: 0.15 -> 6.0 Hz, 0.45 -> 3.8, 0.9 -> 2.9 (size reads)
  z0: 0.30, z1: 0.31,     // quiver damping ratio small -> big (each swing ~1/3 of the last: ~7 deg then ~-2 deg)
  fricD: 0.008,           // crease friction: amplitude lost per half swing (p units); ends the tail after 2 reversals
  os0: 0.06, os1: 0.05,   // overshoot small -> big (the rise spring's aim is solved per card to hit it)
  fr0: 1.45, fr1: 1.85,   // rise spring Hz (critically damped, aimed past upright): first upright 0.18 -> 0.30 s
  g0: 34, g1: 31,         // fold: gravity (p/s^2), growing as the card tips (ease-in); lands 0.30 -> 0.40 s
  tw: 0.088, twL: 0.3,    // fold: unlatch twitch velocity (x quiver w), +30 % for big cards: 5.6-5.8 % past upright
  e0: 0.27, e1: 0.19,     // page restitution small -> big: one slap of ~4 % -> ~2 %, then still
  jitter: 1,              // seeded +-3 % rise speed and +-3 % quiver rate per card
};

/** One card's hinge: p 0 flat, 1 upright. Rise = a critically damped spring aimed past upright that LATCHES at 1 into a
 *  damped quiver (size-dependent frequency, viscous + dry crease friction); fall = twitch past upright off the end
 *  stop, gravity that grows as the card tips, one slap on the page. Sub-stepped at 240 Hz (dt-independent). */
export class PopSpring {
  constructor({ size = 0.4, j = 0, jw = 0 } = {}) {
    const P = SPRING, s = Math.min(0.9, Math.max(0.12, size)), t = (s - 0.12) / 0.78, L = (a, b) => a + (b - a) * t;
    this.w = 2 * Math.PI * (P.fq * Math.pow(s, -P.fx)) * (1 + 0.03 * jw);
    this.z = L(P.z0, P.z1); this.fric = P.fricD * this.w * this.w / 2;
    this.wr = 2 * Math.PI * L(P.fr0, P.fr1) * (1 + 0.03 * j);
    this.g = L(P.g0, P.g1); this.v0 = P.tw * (1 + P.twL * t) * this.w; this.e = L(P.e0, P.e1);
    this.aim = aimFor(this, L(P.os0, P.os1));
    this.reset(0);
  }
  reset(p = 0) { Object.assign(this, { p, v: 0, target: p, latched: p >= 1, atRest: true, bounced: false }); return this; }
  set(target) {
    if (target === this.target) return;
    if (target === 0 && this.atRest && this.p >= 1) this.v = this.v0;   // the strut unlatches: a twitch past upright
    this.latched = target === 1 && this.p >= 1;
    this.target = target; this.atRest = false; this.bounced = false;
  }
  _acc(p, v) {
    if (this.target === 1) return this.latched
      ? -this.w * this.w * (p - 1) - 2 * this.z * this.w * v - this.fric * v / (Math.abs(v) + 0.02)
      : this.wr * this.wr * (this.aim - p) - 2 * this.wr * v;
    let a = -this.g * (0.35 + 0.65 * Math.min(1, Math.max(0, 1.15 - p)));   // gravity grows as it tips over
    if (p > 1) a -= this.w * this.w * (p - 1) + 2 * this.z * this.w * v;     // the end stop past upright
    if (v > 0 && p < 1) a -= 8 * v;                                           // brake a card that was still rising
    return a;
  }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n && !this.atRest; i++) {
      if (this.target === 1 && !this.latched && this.p >= 1) this.latched = true;
      this.v += this._acc(this.p, this.v) * h; this.p += this.v * h;
      if (this.target === 0 && this.p <= 0) {
        this.p = 0;
        if (!this.bounced && this.v < -0.5) { this.v = -this.v * this.e; this.bounced = true; } else { this.v = 0; this.atRest = true; }
      } else if (this.p < 0) { this.p = 0; if (this.v < 0) this.v = 0; }
      if (this.target === 1 && this.latched && Math.abs(this.p - 1) < 0.002 && Math.abs(this.v) < 0.05) { this.p = 1; this.v = 0; this.atRest = true; }
    }
    return this.p;
  }
}
// the rise spring's aim (> 1) that gives the wanted overshoot for this card (bisection on a short dry run; cached)
const aimCache = new Map();
function aimFor(sp, os) {
  const key = `${sp.w.toFixed(3)}|${sp.wr.toFixed(3)}|${sp.z}|${os}`;
  if (aimCache.has(key)) return aimCache.get(key);
  const peak = (aim) => {
    let p = 0, v = 0, latched = false, pk = 0; const h = 1 / 240;
    for (let i = 0; i < 480; i++) {
      if (!latched && p >= 1) latched = true;
      const a = latched ? -sp.w * sp.w * (p - 1) - 2 * sp.z * sp.w * v - sp.fric * v / (Math.abs(v) + 0.02) : sp.wr * sp.wr * (aim - p) - 2 * sp.wr * v;
      v += a * h; p += v * h; pk = Math.max(pk, p); if (latched && v < 0) break;
    }
    return pk - 1;
  };
  let lo = 1.001, hi = 2.5;
  for (let k = 0; k < 28; k++) { const m = (lo + hi) / 2; if (peak(m) < os) lo = m; else hi = m; }
  const aim = (lo + hi) / 2; if (aimCache.size < 4096) aimCache.set(key, aim); return aim;
}
export function makeSpring(size, k = 0) {
  const J = SPRING.jitter, j = (hash(k * 2 + 1) - 0.5) * 2 * J, jw = (hash(k * 2 + 7919) - 0.5) * 2 * J;
  return new PopSpring({ size, j, jw });
}

// ---------------------------------------------------------------------------------------------------------------
// choreography
// ---------------------------------------------------------------------------------------------------------------
// walking: a tile rises when its centre comes within 15 m (the tile delay below makes it stand 8-13 m ahead, the
// middle third of the frame, inside the sharp band); standing still > 1.5 s the ring breathes out to 26 m at 8 m/s,
// and walking again pulls it back at 4 m/s (slower than he walks, so tiles ahead never fold in his face)
const state = { t: NaN, still: 0, r: 15, hx: 0, hz: 0, slot: 0, ax: 0, az: 0, pulled: 0 };
function advance() {
  const t = MOTION.time ?? 0, hero = MOTION.hero;
  if (t === state.t) return state;
  if (!(t >= state.t) || !hero) { Object.assign(state, { t, still: 0, r: MOTION.walkRadius, hx: hero?.x ?? 0, hz: hero?.z ?? 0, slot: t, ax: hero?.x ?? 0, az: hero?.z ?? 0, pulled: 0 }); return state; }
  const dt = Math.min(0.1, t - state.t), sp = dt > 0 ? Math.hypot(hero.x - state.hx, hero.z - state.hz) / dt : 0;
  state.still = sp < 0.3 ? state.still + dt : 0;
  const want = state.still > MOTION.breatheAfter ? MOTION.breatheRadius : MOTION.walkRadius;
  state.r += Math.max(-MOTION.shrinkRate * dt, Math.min(MOTION.growRate * dt, want - state.r));
  // the rope (skill worlds.md, grace area): an anchor trails him at `rope` m; while he moves inside it (tapping
  // left/right on the spot, the first steps of a U-turn) nothing folds, so `back` swinging with the travel vector
  // cannot flip tiles. A straight walk or a turn keeps the rope taut (no pause); only a reversal slackens it ~0.9 s.
  const gx = hero.x - state.ax, gz = hero.z - state.az, gl = Math.hypot(gx, gz);
  if (gl > MOTION.rope) { state.ax = hero.x - gx / gl * MOTION.rope; state.az = hero.z - gz / gl * MOTION.rope; state.pulled = t; }
  Object.assign(state, { t, hx: hero.x, hz: hero.z });
  return state;
}

export const MOTION = {
  walkRadius: 17, breatheRadius: 26, breatheAfter: 1.5, growRate: 8, shrinkRate: 4,
  get upRadius() { return advance().r; },
  foldAt: 6, riseAt: 2, rope: 2.5,                // lead decision 13:15: fold > 6 m behind, re-rise < 2 m (clears the foreground that hid the walker; folds seen mid-fold 43 %)
  get behind() { const s = advance(); return s.t - s.pulled < 0.1 ? MOTION.foldAt : 60; },
  get hysteresis() { return MOTION.riseAt - MOTION.behind; },
  riseGap: 0.035, riseSpan: 0.35, foldGap: 0.025, foldSpan: 0.2, pieceJit: 0.008,
  waveDelayStart: 6, waveDelayPerM: 0.0375,      // own tile within the first 0.04 s; the ring travels 26.7 m/s
  foldEvery: 0.05,                               // fold starts are spaced >= 0.05 s (<= 2 tiles per 0.1 s)
  travel: null, time: null, hero: null,          // set by stream.update
};

/** Start of a piece after its tile's trigger. ord 0 rises first; folding runs the film backward, quicker. */
export function pieceDelay(h, up, ord, n) {
  const o = up ? ord : 1 - ord, gap = up ? MOTION.riseGap : MOTION.foldGap, cap = up ? MOTION.riseSpan : MOTION.foldSpan;
  const span = n > 1 ? Math.min(cap, (n - 1) * gap) : n === 1 ? 0 : cap;
  const j = h.jit ?? (hash(((h.x ?? 0) * 97.3 + (h.z ?? 0) * 13.7) * 64 | 0) - 0.5) * 2 * MOTION.pieceJit;
  return Math.max(0, o * span + j);
}
/** Rise: the ring delay by distance. Fold: the next free fold slot (a U-turn's backlog spreads instead of slamming). */
export function tileDelay(d, up) {
  if (up) return Math.max(0, d - MOTION.waveDelayStart) * MOTION.waveDelayPerM;
  const s = advance(), t = MOTION.time ?? 0, at = Math.max(t, s.slot);
  s.slot = at + MOTION.foldEvery;
  return at - t;
}

// [lead, round 3] the rise region is biased FORWARD while walking (critic: rises behind / beside the near field were
// wasted): an ellipse reaching upRadius ahead along his travel, ~0.55 of it to the sides (≥ 8 m), ~6 m behind; when
// he stands and the ring breathes out (upRadius > 18) it relaxes to a circle. stream.js calls upFor(dx, dz, isUp).
MOTION.upFor = (dx, dz, isUp) => {
  const tr = MOTION.travel || { x: 0, y: -1 }, tx = tr.x, tz = tr.y ?? tr.z;
  const R = MOTION.upRadius + (isUp ? 3 : 0), d = Math.hypot(dx, dz);
  if (R > 18) return d < R;                                   // standing: the full ring
  const a = dx * tx + dz * tz, b = dx * tz - dz * tx;         // ahead (+), lateral
  const side = Math.max(8, R * 0.55) + (isUp ? 2 : 0), back = 6 + (isUp ? 2 : 0);
  const ax = a >= 0 ? R : back;
  return (a / ax) ** 2 + (b / side) ** 2 < 1;
};
