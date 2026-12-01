#!/usr/bin/env python3
"""30 s gameplay capture with sound (lead). Fixed clock, autopilot route (tools/route.js), sound events recorded on the
sim clock and rendered offline with the same engine as live play, then muxed.

  python tools/video.py --out capture/final --name gameplay --sec 30 --fps 30 --size 1920x1080 [--seed 7]
"""
import argparse, base64, json, os, subprocess, sys, time

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default='http://localhost:5173/')
    ap.add_argument('--out', default='capture/final'); ap.add_argument('--name', default='gameplay')
    ap.add_argument('--sec', type=float, default=30); ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--size', default='1920x1080'); ap.add_argument('--seed', default='7')
    ap.add_argument('--route', default='tools/route.js'); ap.add_argument('--start', type=int, default=0)
    o = ap.parse_args()
    from playwright.sync_api import sync_playwright
    W, H = map(int, o.size.split('x'))
    d = os.path.join(o.out, o.name); os.makedirs(d, exist_ok=True)
    plan = open(o.route).read()
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'])
        pg = b.new_page(viewport={'width': W, 'height': H})
        pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
        pg.goto(f'{o.url}?capture&seed={o.seed}&size={W}x{H}', wait_until='load')
        pg.wait_for_function('window.__atlas && window.__atlas.ready', timeout=300000)
        pg.evaluate(f'() => {{ {plan}; window.__plan = plan; const a = window.__atlas; a.sound.setClock(() => a.time()); a.restart(); a.sound.record(true); window.__t0 = a.time(); }}')
        n = int(o.sec * o.fps); t1 = time.time()
        for k in range(n):
            pg.evaluate(f'() => {{ const a = window.__atlas; window.__plan(a, {k / o.fps}); a.step({1 / o.fps}, {o.fps * 2}); if ({k} % 150 === 149 && window.gc) gc(); }}')
            if k >= o.start:
                pg.screenshot(path=os.path.join(d, f'f_{k:05d}.png'), clip={'x': 0, 'y': 0, 'width': W, 'height': H}, timeout=180000)
            if k % 30 == 0: print(f'frame {k}/{n} {time.time() - t1:.0f}s', flush=True)
        b64 = pg.evaluate(f'async () => {{ const a = window.__atlas; return await a.sound.renderWav(a.sound.events(), {o.sec}, {{ offset: window.__t0 }}); }}')
        wav = os.path.join(o.out, o.name + '.wav'); open(wav, 'wb').write(base64.b64decode(b64))
        stats = pg.evaluate('() => ({ ...window.__atlas.stats(), events: window.__atlas.sound.events().length })')
        print('stats', json.dumps(stats))
        b.close()
    mp4 = os.path.join(o.out, o.name + '_video.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(o.fps), '-i', os.path.join(d, 'f_%05d.png'), '-c:v', 'libx264', '-profile:v', 'high',
                    '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], check=True)
    final = os.path.join(o.out, o.name + '.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', mp4, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', final], check=True)
    print('final', final)
    for e in errors[:10]: print(e)

if __name__ == '__main__':
    main()
