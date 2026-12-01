#!/usr/bin/env python3
"""Record the sim's real sound events over a walk on the fixed clock, render them offline to a WAV, analyse it.

  python tools/audio/render_walk.py [--sec 30] [--out capture/audio/walk.wav] [--url http://localhost:5173/]
                                    [--synthetic]   # a synthetic 40-hinge-wave event list instead of the sim

Needs the dev server (npx vite --host --port 5173). Writes OUT, OUT.events.json and OUT.stats.json.
"""
import argparse, base64, json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))

WALK_START = "() => { const a = window.__atlas; a.sound.setClock(() => a.time()); a.restart(); a.sound.record(true); return a.time(); }"
WALK_STEP = """(t) => {
  const a = window.__atlas;
  const plan = [[0, [0, -1]], [5, [-0.3, -1]], [11, [0.4, -1]], [17, [-0.6, -0.8]], [23, [0.2, -1]], [27.5, null]];
  let s = null; for (const [t0, v] of plan) if (t >= t0) s = v;
  if (s) a.steer(s[0], s[1]); else a.steer(null);
  a.step(0.5); return a.time();
}"""
WALK_EVENTS = "() => window.__atlas.sound.events()"

FILE_JS = """async ([sec, ev]) => {
  const a = window.__atlas;
  const flaps = await a.sound.renderWav(ev, sec, { only: 'flap' }), fs = a.sound.lastRender();
  const steps = await a.sound.renderWav(ev, sec, { only: 'step' });
  const wav = await a.sound.renderWav(ev, sec);
  return { wav, flaps, steps, ev, stats: { ...a.sound.lastRender(), leadStSigma: fs.leadStSigma, leadMinStepSt: fs.leadMinStepSt } };
}"""

SYN_JS = """async (sec) => {
  const a = window.__atlas, ev = [], L = a.sound.SOUND.stepLen;
  let x = 0, z = 0, walked = 0, n = -1;
  // round-2 motion geometry: a walker at 5.6 u/s heading -z, walking 0-20 s and 24-30 s (standing 20-24 s);
  // every 0.8 s a wave of 2-6 tiles 5-10 m ahead (and up to 25 m to the sides) rises (pieces 4-9 of sizes 0.15-0.9,
  // 0.075 s stagger); half as many tiles 10-12 m behind fold (0.045 s stagger)
  let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let t = 0; t < sec; t += 1 / 60) {
    const walking = t < 20 || t >= 24;
    if (!walking) continue;
    z -= 5.6 / 60; walked += 5.6 / 60;
    const k = Math.floor((walked - L / 2) / L); if (k > n) { n = k; ev.push({ t, type: 'step', surface: (t % 10) > 8 ? 'wood' : 'paper', foot: k & 1, n: k }); }
    if (Math.abs((t % 0.8)) < 1 / 120) {
      const tiles = 2 + Math.floor(rnd() * 5);
      for (let i = 0; i < tiles; i++) {
        const cx = x + (rnd() - 0.5) * 50, cz = z - 5 - rnd() * 5, pcs = 4 + Math.floor(rnd() * 6), d0 = t + i * 0.05;
        for (let p = 0; p < pcs; p++) ev.push({ t: d0 + p * 0.075, type: 'flap', size: 0.15 + rnd() * 0.75, up: true, key: 'w' + i, x: cx + (rnd() - 0.5) * 8, z: cz + (rnd() - 0.5) * 8, lx: x, lz: z });
        if (rnd() < 0.5) for (let p = 0; p < pcs; p++) ev.push({ t: d0 + p * 0.045, type: 'flap', size: 0.15 + rnd() * 0.75, up: false, key: 'b' + i, x: cx + (rnd() - 0.5) * 8, z: z + 10 + rnd() * 2, lx: x, lz: z });
      }
    }
  }
  ev.sort((p, q) => p.t - q.t);
  const flaps = await a.sound.renderWav(ev, sec, { only: 'flap' }), fs = a.sound.lastRender();
  const steps = await a.sound.renderWav(ev, sec, { only: 'step' });
  const wav = await a.sound.renderWav(ev, sec);
  return { wav, flaps, steps, ev, stats: { ...a.sound.lastRender(), leadStSigma: fs.leadStSigma, leadMinStepSt: fs.leadMinStepSt } };
}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sec', type=float, default=30)
    ap.add_argument('--out', default='capture/audio/walk.wav')
    ap.add_argument('--url', default='http://localhost:5173/')
    ap.add_argument('--synthetic', action='store_true')
    ap.add_argument('--events', help='re-render a saved OUT.events.json instead of walking')
    ap.add_argument('--segments', type=int, default=0, help='walk N fresh page loads of 5 s (keep 1.5-5 s of each) and splice them: '
                    'a workaround while the build leaks ~300 MB per walked second (the page crashes after ~7 s)')
    o = ap.parse_args()
    from playwright.sync_api import sync_playwright
    os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True)
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'])
        pg = b.new_page(viewport={'width': 640, 'height': 360})
        pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
        pg.on('console', lambda m: errors.append(f'console.{m.type} {m.text}') if m.type == 'error' else None)
        pg.goto(o.url + '?capture&size=640x360&nolife', wait_until='load')
        pg.wait_for_function('window.__atlas && window.__atlas.ready', timeout=180000)
        t0 = time.time()
        if o.events:
            r = pg.evaluate(FILE_JS, [o.sec, json.load(open(o.events))])
        elif o.segments:
            ev, steers, T = [], [(0, -1), (-0.3, -1), (0.4, -1), (-0.6, -0.8), (0.2, -1), (0.7, -0.7), (-0.4, -1), (0.1, -1)], 0.0
            k = 0
            while T < o.sec - 1e-6 and k < 40:
                if k or pg.is_closed():
                    try: pg.close()
                    except Exception: pass
                    pg = b.new_page(viewport={'width': 640, 'height': 360})
                    pg.goto(o.url + '?capture&size=640x360&nolife', wait_until='load'); pg.wait_for_function('window.__atlas && window.__atlas.ready', timeout=180000)
                sx, sz = steers[k % len(steers)]
                pg.evaluate("() => { const a = window.__atlas; a.sound.setClock(() => a.time()); a.restart(); a.sound.record(true); }")
                seg, tt = [], 0.0
                try:
                    while tt < 5.0:
                        seg = pg.evaluate("([sx, sz]) => { const a = window.__atlas; a.steer(sx, sz); a.step(0.5); if (window.gc) gc(); return a.sound.events(); }", [sx, sz]); tt += 0.5
                except Exception as e:
                    print(f'  segment {k}: page crashed at {tt:.1f}s (kept what was recorded)', flush=True)
                keep = [e for e in seg if 1.5 <= e['t'] < tt]
                span = max(0.0, tt - 1.5)
                for e in keep: e['t'] = e['t'] - 1.5 + T; ev.append(e)
                print(f'  segment {k}: {len(keep)} events over {span:.1f}s', flush=True)
                T += span; k += 1
            o.sec = T
            r = pg.evaluate(FILE_JS, [o.sec, ev])
        elif o.synthetic:
            r = pg.evaluate(SYN_JS, o.sec)
        else:
            pg.evaluate(WALK_START)
            t = 0.0
            while t < o.sec - 1e-6:
                pg.evaluate(WALK_STEP, t); t += 0.5
                print(f'  t={t:.1f}', flush=True)
            ev = pg.evaluate(WALK_EVENTS)
            print(f'walked {o.sec}s in {time.time() - t0:.1f}s, {len(ev)} events')
            r = pg.evaluate(FILE_JS, [o.sec, ev])
        print(f'rendered in {time.time() - t0:.1f}s')
        b.close()
    for e in errors: print(e)
    stem = o.out[:-4] if o.out.endswith('.wav') else o.out
    with open(o.out, 'wb') as f: f.write(base64.b64decode(r['wav']))
    with open(stem + '.flaps.wav', 'wb') as f: f.write(base64.b64decode(r['flaps']))
    with open(stem + '.steps.wav', 'wb') as f: f.write(base64.b64decode(r['steps']))
    with open(o.out + '.events.json', 'w') as f: json.dump(r['ev'], f)
    ev = r['ev']
    flaps = [e for e in ev if e['type'] == 'flap']
    r['stats']['flapsPerSec_raw'] = round(len(flaps) / o.sec, 1)
    r['stats']['maxFlapsIn1s_raw'] = max([sum(1 for q in flaps if e['t'] <= q['t'] < e['t'] + 1) for e in flaps] or [0])
    r['stats']['bankMs'] = r.get('bankMs') or r['stats'].get('bankMs')
    with open(o.out + '.stats.json', 'w') as f: json.dump(r['stats'], f, indent=1)
    print('scheduler:', json.dumps(r['stats']))
    for w in (o.out, stem + '.flaps.wav', stem + '.steps.wav'):
        print('==', w); subprocess.run([sys.executable, os.path.join(HERE, 'analyze.py'), w])
    if any(e.startswith('PAGEERROR') for e in errors): sys.exit(1)


if __name__ == '__main__':
    main()
