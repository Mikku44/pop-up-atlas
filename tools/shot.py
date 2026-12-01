#!/usr/bin/env python3
"""Deterministic captures of Pop-up Atlas through window.__atlas (lead's tool; agents may use it).

  python tools/shot.py NAME="JS" [NAME="JS" ...] [--url http://localhost:5173/] [--size 1600x900] [--out capture/]
      each JS runs with `a` = window.__atlas, then the frame is saved as NAME.png. Examples:
        hero="a.restart(); a.step(4)"
        midrise="a.restart(); a.step(0.7)"
        walk="a.restart(); a.step(3); a.steer(-0.3,-1); a.step(6); a.steer(null); a.step(1.5)"
  python tools/shot.py --video NAME --sec 30 --fps 30 --script tools/route.js [--size 1920x1080]
      route.js defines `function plan(a, t)` called before every frame (steer the walker by time t); frames are
      stepped on the fixed clock and encoded to NAME.mp4 (H.264, yuv420p, +faststart)
Prints page errors and console errors; exits 1 on a page error.
"""
import argparse, json, os, subprocess, sys, time

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('shots', nargs='*')
    ap.add_argument('--url', default='http://localhost:5173/')
    ap.add_argument('--size', default='1600x900')
    ap.add_argument('--out', default='capture')
    ap.add_argument('--query', default='capture')
    ap.add_argument('--video'); ap.add_argument('--sec', type=float, default=30); ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--script'); ap.add_argument('--warm', type=float, default=0)
    ap.add_argument('--stats', action='store_true')
    ap.add_argument('--full', action='store_true', help='screenshot the whole page (HTML bubbles included)')
    o = ap.parse_args()
    from playwright.sync_api import sync_playwright
    W, H = map(int, o.size.lower().split('x'))
    os.makedirs(o.out, exist_ok=True)
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'])
        pg = b.new_page(viewport={'width': W, 'height': H})
        pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
        pg.on('console', lambda m: errors.append(f'console.{m.type} {m.text}') if m.type in ('error', 'warning') else None)
        sep = '&' if '?' in o.url else '?'
        pg.goto(f'{o.url}{sep}{o.query}&size={W}x{H}', wait_until='load')
        t0 = time.time()
        pg.wait_for_function('window.__atlas && window.__atlas.ready', timeout=180000)
        print(f'ready in {time.time() - t0:.1f}s')
        canvas = pg.locator('canvas').first
        for spec in o.shots:
            name, js = spec.split('=', 1)
            t1 = time.time()
            try:
                res = pg.evaluate(f'() => {{ const a = window.__atlas; const r = (() => {{ {js} }})(); return {{ r, stats: a.stats() }}; }}')
                if res.get('r') is not None: print(f'{name} result:', json.dumps(res['r']), flush=True)
                if o.full: pg.screenshot(path="/tmp/_warm.png"); pg.wait_for_timeout(1500)   # let CSS (bubble fold-in) settle: a frame first, then wait
                (pg.screenshot(path=os.path.join(o.out, name + '.png'), timeout=120000) if o.full else canvas.screenshot(path=os.path.join(o.out, name + '.png'), timeout=120000))
            except Exception as ex:
                print(f'{name}: FAILED {str(ex)[:300]}'); [print(e[:400]) for e in errors[-5:]]; continue
            print(f'{name}: {time.time() - t1:.1f}s', json.dumps(res['stats']) if o.stats else '', json.dumps(res['r']) if res.get('r') is not None else '')
        if o.video:
            plan = open(o.script).read() if o.script else 'function plan(a,t){}'
            d = os.path.join(o.out, o.video); os.makedirs(d, exist_ok=True)
            pg.evaluate(f'() => {{ {plan}; window.__plan = plan; const a = window.__atlas; a.restart(); if ({o.warm}) a.step({o.warm}); }}')
            n = int(o.sec * o.fps); t1 = time.time()
            for k in range(n):
                pg.evaluate(f'() => {{ const a = window.__atlas; window.__plan(a, {k / o.fps}); a.step({1 / o.fps}, {o.fps * 2}); }}')
                canvas.screenshot(path=os.path.join(d, f'f_{k:05d}.png'))
                if k % 60 == 0: print(f'  frame {k}/{n}  {time.time() - t1:.0f}s', flush=True)
            mp4 = os.path.join(o.out, o.video + '.mp4')
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(o.fps), '-i', os.path.join(d, 'f_%05d.png'),
                            '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], check=True)
            print('video', mp4)
        b.close()
    seen = set()
    for e in errors:
        k = e[:160]
        if k in seen: continue
        seen.add(k); print(e[:600])
    if any(e.startswith('PAGEERROR') for e in errors): sys.exit(1)

if __name__ == '__main__':
    main()
