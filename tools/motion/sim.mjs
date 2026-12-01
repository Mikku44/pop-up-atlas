// Pop-up Atlas — motion sim (motion agent). node tools/motion/sim.mjs [--json]
// 1. spring feel per size (makeSpring from src/world/motion.js): overshoot, quiver reversals, settle, fall slap, dt check
// 2. stagger timeline of one tile and the opening ripple (pieceDelay / tileDelay)
// 3. a stream replay of the raise/fold rule of src/world/stream.js on the real camera frame: walk up-screen, turn round,
//    walk sideways; counts flicker (a tile flipping twice within 2 s), bare frame %, rises/folds seen in frame
import * as M from '../../src/world/motion.js';
const { MOTION, pieceDelay, tileDelay, makeSpring } = M;
const JSON_OUT = process.argv.includes('--json');
if (process.argv.includes('--old')) {   // the lead's first version, for before/after
  for (const [k, v] of Object.entries({ behind: 9, hysteresis: 3, upRadius: 30, waveDelayPerM: 0.012, waveDelayStart: 6, riseSpan: 0.42, riseGap: 0.42, foldSpan: 0.3, foldGap: 0.3, foldEvery: 0 }))
    Object.defineProperty(MOTION, k, { value: v, writable: true });
}
for (const a of process.argv) { const m = a.match(/^--set=(\w+):(-?[\w.]+)$/); if (m) { const v = isNaN(+m[2]) ? m[2] : +m[2]; if (m[1] in M.SPRING) M.SPRING[m[1]] = v; else Object.defineProperty(MOTION, m[1], { value: v, writable: true }); } }
const DEG = 90, VIS = 0.5 / DEG;                     // a reversal counts when it is >= 0.5 deg from upright
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : String(x));

function rise(size, k, dt = 1 / 240, T = 2.5) {
  const s = makeSpring(size, k); s.reset(0); s.set(1);
  const tr = []; let t = 0, bad = false;
  while (t < T) { s.step(dt); t += dt; if (!(s.p >= 0) || !Number.isFinite(s.p)) bad = true; tr.push([t, s.p]); }
  return { tr, bad, s };
}
function riseStats(size, k = 0) {
  const { tr, bad } = rise(size, k);
  let peak = 0, tUp = null, last = 0, revs = 0, prevSign = 0, ext = [];
  for (let i = 1; i < tr.length - 1; i++) {
    const [t, p] = tr[i]; if (tUp == null && p >= 1) tUp = t;
    peak = Math.max(peak, p);
    if (Math.abs(p - 1) >= 0.002) last = t;
    const d0 = p - tr[i - 1][1], d1 = tr[i + 1][1] - p;
    if (tUp != null && d0 * d1 < 0 && Math.abs(p - 1) >= VIS) { revs++; ext.push(+((p - 1) * DEG).toFixed(2)); }
  }
  const pct = (peak - 1) * 100;
  return { size, overshoot: pct, firstUp: tUp, reversals: revs, cycles: revs / 2, settle: last, ext, bad };
}
function fallStats(size, k = 0) {
  const s = makeSpring(size, k); s.reset(1); s.set(0);
  let t = 0, twitch = 0, land = null, slap = 0, rest = null, bad = false, dt = 1 / 240;
  while (t < 3) {
    s.step(dt); t += dt; if (!(s.p >= 0) || !Number.isFinite(s.p)) bad = true;
    if (land == null) { twitch = Math.max(twitch, s.p - 1); if (s.p <= 0) land = t; } else slap = Math.max(slap, s.p);
    if (rest == null && s.atRest && s.p === 0) rest = t;
  }
  return { twitch: twitch * 100, land, slap: slap * 100, rest, bad };
}
function dtCheck(size) {          // same curve at dt 1/240 vs 0.05 (sampled at 0.05 s)
  const a = makeSpring(size, 3), b = makeSpring(size, 3); a.reset(0); b.reset(0); a.set(1); b.set(1);
  let worst = 0; for (let i = 0; i < 40; i++) { for (let j = 0; j < 12; j++) a.step(0.05 / 12); b.step(0.05); worst = Math.max(worst, Math.abs(a.p - b.p)); }
  // retarget mid-rise (0.15 s), then back up: continuity + no NaN
  const c = makeSpring(size, 5); c.reset(0); c.set(1); for (let i = 0; i < 9; i++) c.step(1 / 60); const p0 = c.p; c.set(0); c.step(1 / 60); const jump = Math.abs(c.p - p0);
  for (let i = 0; i < 20; i++) c.step(1 / 60); c.set(1); let nan = false; for (let i = 0; i < 200; i++) { c.step(0.05); if (!(c.p >= 0)) nan = true; }
  return { worst, jump, nan, end: c.p };
}
function variety(size) {           // spread of the peak time / frequency across seeds: not lockstep, not jitter
  const peaks = [];
  for (let k = 0; k < 40; k++) { const { tr } = rise(size, (k * 2654435761) >>> 0, 1 / 240, 1); let pk = 0, tp = 0; for (const [t, p] of tr) if (p > pk) { pk = p; tp = t; } peaks.push(tp); }
  const m = peaks.reduce((a, b) => a + b) / peaks.length, sd = Math.sqrt(peaks.reduce((a, b) => a + (b - m) ** 2, 0) / peaks.length);
  return { peakT: m, sdMs: sd * 1000 };
}

// ---- 2. stagger ----
function staggerTimeline(n = 7, d = 14) {
  const hs = Array.from({ length: n }, (_, k) => ({ order: n > 1 ? k / (n - 1) : 0, jit: 0, size: 0.4 }));
  const T = tileDelay(d, true);
  const N = process.argv.includes('--no-n') ? undefined : n;   // --no-n: what stream.js gets today (no n passed)
  const up = hs.map((h) => T + pieceDelay(h, true, h.order, N));
  const dn = hs.map((h) => pieceDelay(h, false, h.order, N));
  return { n, d, up, dn };
}

// ---- 3. stream replay on the frame ----
const S = 10, HERO_H = 3.6, SPEED = 1.55 * HERO_H, ACCEL = 26 * HERO_H;
const view = { pitch: 48, dist: 60, fov: 26, follow: [-7.6, -8.2] }, kd = view.dist / 66;
function frameQuad() {           // ground points of the 4 frame corners relative to the hero (yaw 0, 16:9)
  const pit = view.pitch * Math.PI / 180, tx = view.follow[0] * kd, tz = view.follow[1] * kd, ty = 1.5;
  const cam = [tx, ty + Math.sin(pit) * view.dist, tz + Math.cos(pit) * view.dist];
  const fw = [0, -Math.sin(pit), -Math.cos(pit)], up = [0, Math.cos(pit), -Math.sin(pit)], rt = [1, 0, 0];
  const th = Math.tan(view.fov / 2 * Math.PI / 180), tw = th * 16 / 9;
  return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
    const d = [0, 1, 2].map((i) => fw[i] + rt[i] * sx * tw + up[i] * sy * th), k = -cam[1] / d[1];
    return [cam[0] + d[0] * k, cam[2] + d[2] * k];
  });
}
const Q = frameQuad();
function screenY(px, pz, cx, cz) {   // 0 top .. 1 bottom of the frame for a ground point (camera centred on (cx, cz))
  const pit = view.pitch * Math.PI / 180, ty = 1.5, cam = [cx + view.follow[0] * kd, ty + Math.sin(pit) * view.dist, cz + view.follow[1] * kd + Math.cos(pit) * view.dist];
  const fw = [0, -Math.sin(pit), -Math.cos(pit)], up = [0, Math.cos(pit), -Math.sin(pit)], d = [px - cam[0], -cam[1], pz - cam[2]];
  const z = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2], y = (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / z / Math.tan(view.fov / 2 * Math.PI / 180);
  return (1 - y) / 2;
}
function inFrame(px, pz, hx, hz) {   // point in the frame quad (camera follows the hero exactly: steady state)
  const x = px - hx, z = pz - hz; let s = 0;
  for (let i = 0; i < 4; i++) { const [ax, az] = Q[i], [bx, bz] = Q[(i + 1) % 4], c = (bx - ax) * (z - az) - (bz - az) * (x - ax); if (c > 0) s++; else s--; }
  return Math.abs(s) === 4;
}
let runId = 0; const FIXTR = !process.argv.includes('--old-travel');   // stream.js has the travel fix since round 2
function streamReplay(script, { fixed = true } = {}) {
  runId++;
  const tiles = new Map(), travel = [0, -1], raw = [0, -1]; let moving = 0, t = 0, hx = 5, hz = 5, vx = 0, vz = 0, cx0 = 5, cz0 = 5, cvx = 0, cvz = 0;
  const om = 2 / 0.32;
  const dt = 1 / 60; let flips = 0, flicker = 0, fastVis = 0, pend = [], risePend = [], rows = [], foldStarts = [], foldDelayMax = 0, fgUp = 0, fgN = 0, foldVisSum = 0, foldVisN = 0, risesIn = 0, risesAll = 0, foldsIn = 0, foldsAll = 0, bareSum = 0, bareN = 0, bareMax = 0;
    for (const [dur, sx, sz] of script) for (let e = 0; e < dur; e += dt) {
    t += dt;
    // walker (main.js walkStep, no collisions)
    const wl = Math.hypot(sx, sz), wx = wl ? sx / wl : 0, wz = wl ? sz / wl : 0;
    const dvx = wx * SPEED - vx, dvz = wz * SPEED - vz, dvl = Math.hypot(dvx, dvz), mdv = ACCEL * dt;
    if (dvl <= mdv) { vx = wx * SPEED; vz = wz * SPEED; } else { vx += dvx / dvl * mdv; vz += dvz / dvl * mdv; }
    hx += vx * dt; hz += vz * dt;
    { const e = Math.exp(-om * dt); let d = cx0 - hx, k = (cvx + om * d) * dt; cvx = (cvx - om * k) * e; cx0 = hx + (d + k) * e; d = cz0 - hz; k = (cvz + om * d) * dt; cvz = (cvz - om * k) * e; cz0 = hz + (d + k) * e; }
    // stream.update rule
    const sp = Math.hypot(vx, vz);
    if (sp > 0.5 && FIXTR) {   // proposed stream fix: smooth an unnormalised vector, normalise a copy
      const a = 1 - Math.exp(-dt / 0.6); raw[0] += (vx / sp - raw[0]) * a; raw[1] += (vz / sp - raw[1]) * a; const l = Math.hypot(...raw);
      if (l > 0.05) { travel[0] = raw[0] / l; travel[1] = raw[1] / l; } moving = Math.min(1, moving + dt * 2);
    } else if (sp > 0.5) { const a = 1 - Math.exp(-dt / 0.6); travel[0] += (vx / sp - travel[0]) * a; travel[1] += (vz / sp - travel[1]) * a; const l = Math.hypot(...travel); travel[0] /= l; travel[1] /= l; moving = Math.min(1, moving + dt * 2); }
    else moving = Math.max(0, moving - dt * 0.25);
    MOTION.travel = { x: travel[0], y: travel[1] }; MOTION.hero = { x: hx, z: hz }; MOTION.time = runId * 1000 + t;
    const ti = Math.floor(hx / S), tj = Math.floor(hz / S), behind = MOTION.behind, upR = MOTION.upRadius;
    for (let i = ti - 5; i <= ti + 5; i++) for (let j = tj - 5; j <= tj + 5; j++) {
      const key = i + ',' + j; let r = tiles.get(key); if (!r) tiles.set(key, r = { up: false, flipT: -9, upAt: -9 });
      const cx = (i + 0.5) * S, cz = (j + 0.5) * S, dx = cx - hx, dz = cz - hz, d = Math.hypot(dx, dz);
      const back = -(dx * travel[0] + dz * travel[1]);
      const lim = MOTION.behind + (fixed ? (r.up ? MOTION.hysteresis : 0) : (r.up ? 0 : MOTION.hysteresis));
      const up = d < MOTION.upRadius + (r.up ? 3 : 0) && !(moving > 0.5 && back > lim);
      if (up !== r.up) {
        if (t > 0.5) { flips++; if (t - r.flipT < 2) { flicker++; if (process.env.DBG) console.log("flick", key, t.toFixed(2), up, "d", d.toFixed(1), "back", back.toFixed(1), "B", behind.toFixed(1), "mov", moving.toFixed(2), "tr", travel.map((v) => v.toFixed(2)).join()); } }
        const vis = [[0, 0], [-4, -4], [4, -4], [4, 4], [-4, 4]].some(([ox, oz]) => inFrame(cx + ox, cz + oz, cx0, cz0));
        if (t > 0.5 && t - r.flipT < 1 && vis) fastVis++;
        if (t > 0.5) { if (up) { risesAll++; if (vis) risesIn++; } else { foldsAll++; if (vis) foldsIn++; } }
        if (!up && t > 0.5) pend.push([t + 0.5, cx, cz]);
        if (up) { const td = tileDelay(d, true); if (t > 0.5 && moving > 0.5) risePend.push([t + td + 0.17 + 0.15, cx, cz]); }
        else { const td = tileDelay(d, false); foldStarts.push(t + td); foldDelayMax = Math.max(foldDelayMax, td); }
        r.up = up; if (t > 0.5) r.flipT = t;
      }
    }
    // rising row: where the tile's middle piece is half-way up (distance ahead of him, screen height 0 top .. 1 bottom)
    risePend = risePend.filter(([tt, cx, cz]) => { if (t < tt) return true; rows.push([((cx - hx) * travel[0] + (cz - hz) * travel[1]), screenY(cx, cz, cx0, cz0)]); return false; });
    // foreground: tiles between the walker and the camera (3-7 m down-screen of him) still standing
    if (t > 2) for (const o of [3, 5, 7]) { const r = tiles.get(Math.floor(hx / S) + ',' + Math.floor((hz + o) / S)); fgN++; if (r && r.up) fgUp++; }
    // fold visibility: share of the tile inside the frame half-way through its fold (0.5 s after the flip)
    pend = pend.filter(([tt, cx, cz]) => {
      if (t < tt) return true;
      let n = 0, k = 0; for (let a = -4.5; a <= 4.5; a += 1.5) for (let b = -4.5; b <= 4.5; b += 1.5) { n++; if (inFrame(cx + a, cz + b, cx0, cz0)) k++; }
      foldVisSum += k / n; foldVisN++; return false;
    });
    // bare: frame samples on tiles that are flat or still rising (pieces < upright)
    if (t > 2) {
      let bare = 0, n = 0;
      for (let a = 0; a <= 1; a += 0.1) for (let b = 0; b <= 1; b += 0.1) {
        const top = [Q[0][0] + (Q[1][0] - Q[0][0]) * a, Q[0][1] + (Q[1][1] - Q[0][1]) * a], bot = [Q[3][0] + (Q[2][0] - Q[3][0]) * a, Q[3][1] + (Q[2][1] - Q[3][1]) * a];
        const px = cx0 + top[0] + (bot[0] - top[0]) * b, pz = cz0 + top[1] + (bot[1] - top[1]) * b;
        const r = tiles.get(Math.floor(px / S) + ',' + Math.floor(pz / S)); n++; if (!r || !r.up) bare++;
      }
      bareSum += bare / n; bareN++; bareMax = Math.max(bareMax, bare / n);
    }
  }
    foldStarts.sort((a, b) => a - b); let rate = 0; for (let i = 0; i < foldStarts.length; i++) { let k = i; while (k < foldStarts.length && foldStarts[k] < foldStarts[i] + 0.1 - 1e-9) k++; rate = Math.max(rate, k - i); }
  const ahead = rows.map((r) => r[0]), sy = rows.map((r) => r[1]), med = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
  return { rate, foldDelayMax, riseAhead: med(ahead), riseY: med(sy), riseN: rows.length, fg: fgN ? fgUp / fgN : 0, flips, flicker, fastVis, risesIn: risesAll ? risesIn / risesAll : 0, risesAll, foldsIn: foldsAll ? foldsIn / foldsAll : 0, foldsAll, foldVis: foldVisN ? foldVisSum / foldVisN : 0, bareMean: bareSum / bareN, bareMax };
}

// ---- report ----
const sizes = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
const rows = sizes.map((s) => ({ hz: (makeSpring(s, 1).w ?? 0) / (2 * Math.PI), ...riseStats(s, 1), ...{ fall: fallStats(s, 1) }, dt: dtCheck(s), v: variety(s) }));
const st = staggerTimeline(7, 14), st3 = staggerTimeline(3, 14), st14 = staggerTimeline(14, 14);
const scripts = {
  'up-screen 6s': [[6, 0, -1]],
  'up 5s, turn round, down 5s': [[5, 0, -1], [5, 0, 1]],
  'sideways +x 6s': [[6, 1, 0]],
  'up 3s, turn right 4s': [[3, 0, -1], [4, 1, 0]],
  'diagonal up-left 6s': [[6, -1, -1]],
  'down-screen 6s': [[6, 0, 1]],
  'jiggle in place 10s': Array.from({ length: 20 }, (_, k) => [0.25, k % 2 ? 1 : -1, 0]).concat(Array.from({ length: 20 }, () => [0.25, 0, 0])),
  'stand 4s, then up 4s': [[4, 0, 0], [4, 0, -1]],
  'up, stop 3s, go, U-turn x3': [[3, 0, -1], [3, 0, 0], [2, 0, -1], [1.5, 0, 1], [1.5, 0, -1], [1.5, 0, 1], [2, 0, -1]],
};
const replay = Object.fromEntries(Object.entries(scripts).map(([k, s]) => [k, streamReplay(s, { fixed: false })]));
if (JSON_OUT) { console.log(JSON.stringify({ MOTION, rows, st, replay, Q }, null, 1)); process.exit(0); }
console.log('MOTION', JSON.stringify(MOTION));
console.log('frame corners rel. hero (x, z; -z = ahead up-screen):', Q.map(([x, z]) => `[${f(x)}, ${f(z)}]`).join(' '));
console.log('\nsize | quiver Hz | overshoot % | 1st upright s | reversals>=0.5deg (cycles) | settle s (|p-1|<0.002) | fall: twitch % land s slap % rest s | dt0.05 err | peak sd ms | ext deg');
for (const r of rows) console.log(`${r.size.toFixed(2)} | ${f(r.hz)} | ${f(r.overshoot)} | ${f(r.firstUp, 3)} | ${r.reversals} (${r.cycles}) | ${f(r.settle, 2)} | ${f(r.fall.twitch)} ${f(r.fall.land, 2)} ${f(r.fall.slap)} ${f(r.fall.rest, 2)} | ${r.dt.worst.toExponential(1)}${r.bad || r.fall.bad || r.dt.nan ? ' BAD' : ''} jump ${f(r.dt.jump, 3)} | ${f(r.v.sdMs)} | ${r.ext.slice(0, 7).join(' ')}`);
for (const s of [st3, st, st14]) {
  console.log(`\nstagger n=${s.n} tile at ${s.d} m: rise starts ${s.up.map((x) => f(x, 2)).join(' ')}  gaps ${s.up.slice(1).map((x, i) => f(x - s.up[i], 3)).join(' ')}`);
  console.log(`  fold starts ${s.dn.map((x) => f(x, 2)).join(' ')}  (reverse order; last piece flat ~${f(Math.max(...s.dn) + 0.7, 2)} s)`);
}
console.log('\nopening ripple (tile delay by distance):', [6, 10, 15, 20, 25, 30].map((d) => `${d}m ${f(tileDelay(d, true), 2)}s`).join('  '));
console.log(`\nstream replay (${FIXTR ? 'stream.js rule' : 'stream.js rule, old normalised travel'}) | flips | flicker(<2s) / in frame <1s | rises seen in frame | folds seen (tile area in frame mid-fold) | bare frame mean / max | fold starts max per 0.1 s, longest fold wait | rise mid: m ahead, screen y (0 top) | foreground tiles up`);
for (const [k, r] of Object.entries(replay)) console.log(`${k.padEnd(28)} | ${r.flips} | ${r.flicker} / ${r.fastVis} | ${(r.risesIn * 100).toFixed(0)}% of ${r.risesAll} | ${(r.foldsIn * 100).toFixed(0)}% of ${r.foldsAll} (${(r.foldVis * 100).toFixed(0)}%) | ${(r.bareMean * 100).toFixed(0)}% / ${(r.bareMax * 100).toFixed(0)}% | ${r.rate}, ${f(r.foldDelayMax, 2)} s | ${r.riseN ? f(r.riseAhead) + ' m, ' + f(r.riseY, 2) : '-'} | ${(r.fg * 100).toFixed(0)}%`);
