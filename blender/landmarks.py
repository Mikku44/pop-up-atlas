"""Pop-up Atlas — Blender-authored pop-up LANDMARKS -> public/models/landmarks.glb (blender agent).

  python3 blender/landmarks.py

Two box-fold constructions that fold flat onto the page and open to standing, the way a real pop-up net does
(papercraft mechanisms.md section 7): each is a polyhedron's net — every panel hinged on the edge it shares with its
parent panel, so at p = 0 all panels lie in the front panel's plane (the net, flat on the page once the tiles agent's
hinge lays the front down) and at p = 1 they close into the volume. Panels unfold in order so nothing passes through
another: the side walls swing back first (p 0.08-0.48), the two back halves close onto each other (0.30-0.66), then the
cap / roof triangles tip in to meet at the apex (0.56-0.96).

  windmill  a tapering plaster mill with a vertical front, a terracotta cap and a crossed pair of lattice sail cards
            on a hub (node `windmill_sails`, turned slowly in code, about the front's normal)
  tower     a stone lantern tower: square, a ring of lit lantern windows under a terracotta pyramid roof

Authored in three.js space (y up, front faces +z, the front panel in z = 0 with its base on y = 0: the fold line).
The fold is a Blender action (quaternion keys on every hinge empty, frames 0-60 at 60 fps = 1 s, t = p) exported as
the glTF animation `fold`; src/world/landmarks.js samples it at t = p for node.userData.follow(p).
"""
import os, sys, math, json
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from printkit import Print, Atlas, rgb, shade, mix, side_color

ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'public', 'models', 'landmarks.glb')
TEX = os.path.join(HERE, 'tex')
T = 0.08
FPS, FRAMES = 60, 60
TUCK_GAP = 0.10                 # rad short of flat-on-the-wall, so a tucked flap clears its wall's slab
COL = dict(plaster='#ecdcb8', plasterD='#d6c196', stone='#c9b48c', stoneD='#a89070', stoneL='#dccaa2', terra='#c9643a',
           terraD='#a84a2a', terraDD='#7a3020', ochre='#d99a46', ochreL='#e8b864', wood='#6e4129', woodD='#4e2c1a',
           pane='#ffc46a', ink='#2e1d12', kraft='#c9a878', sage='#7f9468', moss='#55704f', teal='#3f7f7a')


def V(*a): return np.array(a, float)


def unit(v): return v / np.linalg.norm(v)


def smooth01(a, b, p):
    t = min(1.0, max(0.0, (p - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Panel:
    """A planar panel in its standing pose. pts3: corners (world, standing), CCW seen from outside; parent + hinge
    edge (two of its corners shared with the parent); window (p0, p1) of its fold."""

    def __init__(self, name, pts3, parent=None, edge=None, window=(0, 1), paint=None, cuts=(), mat='paper', tuck=False):
        self.tuck = tuck
        self.name, self.P = name, [V(*p) for p in pts3]
        self.parent, self.edge, self.window, self.paint, self.cuts, self.mat = parent, edge, window, paint, cuts, mat
        a, b, c = self.P[0], self.P[1], self.P[2]
        n = np.cross(b - a, c - a)
        self.n = unit(n)
        up = V(0, 1, 0) - self.n * self.n[1]
        if np.linalg.norm(up) < 1e-6: up = V(0, 0, -1)
        U = unit(np.cross(unit(up), self.n))
        self.U, self.Vv = U, np.cross(self.n, U)
        self.O = sum(self.P) / len(self.P)
        self.pts2 = [(float((p - self.O) @ self.U), float((p - self.O) @ self.Vv)) for p in self.P]

    def frame(self):
        M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = self.U, self.Vv, self.n, self.O
        return M

    def folds(self):
        """Every edge is a fold (hinge, box corner, base on the page) unless listed in cuts (by corner indices)."""
        out = []
        for i in range(len(self.pts2)):
            j = (i + 1) % len(self.pts2)
            if (i, j) in self.cuts or (j, i) in self.cuts: continue
            out.append((self.pts2[i], self.pts2[j]))
        return out


def hinge_frame(child, parent):
    a, b = child.edge
    e = unit(b - a)
    Z = child.n; Y = np.cross(Z, e)
    H = np.eye(4); H[:3, 0], H[:3, 1], H[:3, 2], H[:3, 3] = e, Y, Z, (a + b) / 2
    nc, npar = child.n, parent.n
    flat = math.atan2(float(np.cross(nc, npar) @ e), float(nc @ npar))
    return H, flat


# ---- prints ------------------------------------------------------------------------------------------------------
PPU = float(os.environ.get('LM_PPU', 46))
UNIT = 0.09


def mkprint(panel, seed):
    return Print(panel.pts2, PPU, pad=8, unit=UNIT, seed=seed)


def stones(p, x0, x1, y0, y1, h=0.42, w=0.75, cols=(COL['stone'], COL['stoneL'], COL['stoneD']), rng=None, gap=0.05):
    rng = rng or np.random.default_rng(3)
    rows = []
    y = y0; k = 0
    items = {c: [] for c in cols}
    while y < y1 - 0.05:
        x = x0 - (w * 0.5 if k % 2 else 0) - rng.random() * 0.2
        hh = min(h, y1 - y)
        while x < x1:
            ww = w * (0.7 + rng.random() * 0.6)
            c = cols[int(rng.integers(len(cols)))]
            items[c].append((max(x, x0 - 0.2) + gap / 2, y + gap / 2, min(ww, x1 + 0.2 - x) - gap, hh - gap, 0.06))
            x += ww
        y += h; k += 1
    for c, it in items.items():
        if it: p.layer(p.rects(it), c, depth=0.5, shadow=0.7)


def window(p, cx, cy, w, h, arch=True, glow=1.0):
    fr = p.rect(cx - w / 2 - 0.09, cy - h / 2 - 0.09, w + 0.18, h + 0.18 + (w / 2 if arch else 0), w / 2 + 0.09 if arch else 0.04)
    p.layer(fr, COL['woodD'], depth=0.6)
    pane = p.rect(cx - w / 2, cy - h / 2, w, h + (w / 2 if arch else 0), w / 2 if arch else 0.03)
    p.layer(pane, COL['pane'], shadow=0.4, lip=0.5, grad=('#ffe3a0', '#f5a54a'))
    p.glow_on(pane, glow)
    p.ink_on(p.lines([[(cx, cy - h / 2), (cx, cy + h / 2 + (w / 2 if arch else 0))], [(cx - w / 2, cy + h * 0.1), (cx + w / 2, cy + h * 0.1)]], 0.07), COL['woodD'], 1.0)


def door(p, cx, y0, w, h):
    p.layer(p.rect(cx - w / 2 - 0.12, y0, w + 0.24, h + 0.12, w / 2 + 0.12), COL['stoneD'], depth=0.6)
    p.layer(p.rect(cx - w / 2, y0, w, h, w / 2), COL['wood'], grad=(shade(COL['wood'], 0.1), shade(COL['wood'], -0.15)))
    p.ink_on(p.lines([[(cx + x, y0 + 0.05), (cx + x, y0 + h - w * 0.45)] for x in (-w * 0.22, 0, w * 0.22)], 0.04), COL['woodD'], 0.8)
    p.layer(p.ellipse(cx + w * 0.3, y0 + h * 0.42, 0.06, 0.06), COL['ochreL'], depth=0.4)


def roof_rows(p, panel, col_a, col_b, rows=6):
    xs = [q[0] for q in panel.pts2]; ys = [q[1] for q in panel.pts2]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    for k in range(rows):
        yb = y0 + (y1 - y0) * k / rows
        sc = []
        n = int((x1 - x0) / 0.55) + 2
        for i in range(n + 1):
            cx = x0 + i * (x1 - x0) / n
            sc.append((cx, yb - 0.02, (x1 - x0) / n * 0.62, 0.26))
        p.layer(np.maximum(p.ellipses(sc), p.rect(x0 - 0.3, yb + 0.05, x1 - x0 + 0.6, (y1 - y0) / rows + 0.6)) * p.card,
                col_a if k % 2 == 0 else col_b, depth=0.7)


def paint_plaster(panel, seed, deco):
    p = mkprint(panel, seed)
    p.gradient(shade(COL['plaster'], 0.04), shade(COL['plasterD'], -0.02))
    xs = [q[0] for q in panel.pts2]; ys = [q[1] for q in panel.pts2]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    rng = np.random.default_rng(seed + 7)
    patches = [(x0 + rng.random() * (x1 - x0), y0 + 1.2 + rng.random() * (y1 - y0 - 2.0), 0.35 + rng.random() * 0.4, 0.22 + rng.random() * 0.2) for _ in range(7)]
    p.layer(p.ellipses(patches), shade(COL['plaster'], 0.07), depth=0.4, shadow=0.5)
    stones(p, x0, x1, y0, y0 + 0.95, h=0.45, w=0.8, rng=np.random.default_rng(seed))
    p.layer(p.rect(x0 - 0.3, y0 + 4.15, x1 - x0 + 0.6, 0.2), COL['terra'], depth=0.6)
    p.ink_on(p.ellipses([(x, y0 + 4.25, 0.045, 0.045) for x in np.arange(x0 + 0.2, x1, 0.36)]), COL['ochreL'], 0.9)
    # an ochre band with terracotta dots (the ornament) under the cap
    p.layer(p.rect(x0 - 0.3, y1 - 0.42, x1 - x0 + 0.6, 0.24), COL['ochre'], depth=0.6)
    p.ink_on(p.ellipses([(x, y1 - 0.30, 0.05, 0.05) for x in np.arange(x0 + 0.25, x1, 0.4)]), COL['terraD'], 0.9)
    deco(p, x0, x1, y0, y1)
    return p.finish(edge=0.09, folds=panel.folds())


def paint_stone(panel, seed, deco):
    p = mkprint(panel, seed)
    p.gradient(shade(COL['stone'], 0.02), shade(COL['stone'], -0.12))
    xs = [q[0] for q in panel.pts2]; ys = [q[1] for q in panel.pts2]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    stones(p, x0, x1, y0, y1, h=0.5, w=0.9, rng=np.random.default_rng(seed))
    p.layer(p.rect(x0 - 0.3, y1 - 1.75, x1 - x0 + 0.6, 1.4), COL['terraD'], depth=0.7, grad=(shade(COL['terraD'], 0.05), shade(COL['terraD'], -0.1)))
    p.layer(p.rect(x0 - 0.3, y1 - 0.42, x1 - x0 + 0.6, 0.3), COL['ochre'], depth=0.6)
    p.layer(p.rect(x0 - 0.3, y1 - 1.85, x1 - x0 + 0.6, 0.22), COL['ochre'], depth=0.6)
    p.ink_on(p.ellipses([(x, y1 - 1.74, 0.05, 0.05) for x in np.arange(x0 + 0.2, x1, 0.35)]), COL['terraDD'], 0.9)
    deco(p, x0, x1, y0, y1)
    return p.finish(edge=0.09, folds=panel.folds())


def paint_roof(panel, seed, a=COL['terra'], b=COL['terraD']):
    p = mkprint(panel, seed)
    p.gradient(shade(a, 0.04), shade(a, -0.1))
    roof_rows(p, panel, a, b, rows=5)
    return p.finish(edge=0.09, folds=panel.folds())


def paint_kraft(panel, seed):
    p = Print([(-x, y) for x, y in panel.pts2], PPU / 4, pad=4, unit=UNIT, seed=seed)
    p.fill(COL['kraft'], mottle=0.05)
    return p.finish(edge=0, inner=0.3)


# ---- windmill ---------------------------------------------------------------------------------------------------
def windmill():
    bw, tw, H, bd, td = 1.5, 1.0, 5.6, 2.6, 1.7
    FBL, FBR, FTR, FTL = V(-bw, 0, 0), V(bw, 0, 0), V(tw, H, 0), V(-tw, H, 0)
    BBL, BBR, BTR, BTL = V(-bw, 0, -bd), V(bw, 0, -bd), V(tw, H, -td), V(-tw, H, -td)
    BBM, BTM = V(0, 0, -bd), V(0, H, -td)
    apex = V(0, H + 1.9, -td / 2)

    def front_deco(p, x0, x1, y0, y1):
        door(p, 0, y0, 0.95, 1.7)
        window(p, 0, y0 + 3.35, 0.55, 0.55)
        p.layer(p.poly([(-0.75, y0 + 1.95), (0.75, y0 + 1.95), (0.6, y0 + 2.2), (-0.6, y0 + 2.2)]), COL['terraD'], depth=0.6)  # door canopy
    def side_deco(p, x0, x1, y0, y1):
        window(p, (x0 + x1) / 2, y0 + 3.0, 0.45, 0.45, glow=0.8)
    def back_deco(p, x0, x1, y0, y1):
        pass
    front = Panel('windmill_front', [FBL, FBR, FTR, FTL], paint=lambda pn, s: paint_plaster(pn, s, front_deco))
    right = Panel('windmill_side_R', [FBR, BBR, BTR, FTR], front, (FBR, FTR), (0.05, 0.40), paint=lambda pn, s: paint_plaster(pn, s, side_deco))
    left = Panel('windmill_side_L', [BBL, FBL, FTL, BTL], front, (FTL, FBL), (0.05, 0.40), paint=lambda pn, s: paint_plaster(pn, s, side_deco))
    backR = Panel('windmill_back_R', [BBR, BBM, BTM, BTR], right, (BTR, BBR), (0.20, 0.52), paint=lambda pn, s: paint_plaster(pn, s, back_deco), cuts=((1, 2),))
    backL = Panel('windmill_back_L', [BBM, BBL, BTL, BTM], left, (BBL, BTL), (0.20, 0.52), paint=lambda pn, s: paint_plaster(pn, s, back_deco), cuts=((3, 0),))
    capF = Panel('windmill_cap_F', [FTL, FTR, apex], front, (FTL, FTR), (0.45, 0.90), paint=lambda pn, s: paint_roof(pn, s))
    capR = Panel('windmill_cap_R', [FTR, BTR, apex], right, (FTR, BTR), (0.45, 0.95), paint=lambda pn, s: paint_roof(pn, s), tuck=True)
    capL = Panel('windmill_cap_L', [BTL, FTL, apex], left, (BTL, FTL), (0.45, 0.95), paint=lambda pn, s: paint_roof(pn, s), tuck=True)
    capBR = Panel('windmill_cap_BR', [BTR, BTM, apex], backR, (BTR, BTM), (0.52, 0.97), paint=lambda pn, s: paint_roof(pn, s), cuts=((1, 2),), tuck=True)
    capBL = Panel('windmill_cap_BL', [BTM, BTL, apex], backL, (BTM, BTL), (0.52, 0.97), paint=lambda pn, s: paint_roof(pn, s), cuts=((2, 0),), tuck=True)
    panels = [front, right, left, backR, backL, capF, capR, capL, capBR, capBL]
    hub = (0.0, 4.6, 0.42)
    return dict(name='windmill', panels=panels, hub=hub, height=H + 1.9, solid=[0.0, -1.3, 1.9])


def tower():
    w, H, d = 1.25, 7.2, 2.5
    FBL, FBR, FTR, FTL = V(-w, 0, 0), V(w, 0, 0), V(w, H, 0), V(-w, H, 0)
    BBL, BBR, BTR, BTL = V(-w, 0, -d), V(w, 0, -d), V(w, H, -d), V(-w, H, -d)
    BBM, BTM = V(0, 0, -d), V(0, H, -d)
    apex = V(0, H + 2.4, -d / 2)

    def front_deco(p, x0, x1, y0, y1):
        door(p, 0, y0, 0.9, 1.6)
        window(p, 0, y0 + 3.4, 0.36, 0.5, glow=0.6)
        window(p, 0, y1 - 1.15, 0.7, 0.42, glow=1.0)
    def side_deco(p, x0, x1, y0, y1):
        window(p, (x0 + x1) / 2, y1 - 1.15, 0.7, 0.42, glow=1.0)
        window(p, (x0 + x1) / 2, y0 + 2.6, 0.32, 0.45, glow=0.5)
    def back_deco(p, x0, x1, y0, y1):
        cx = x1 - 0.55 if x1 > abs(x0) else x0 + 0.55
        window(p, cx, y1 - 1.15, 0.5, 0.42, glow=1.0)
    front = Panel('tower_front', [FBL, FBR, FTR, FTL], paint=lambda pn, s: paint_stone(pn, s, front_deco))
    right = Panel('tower_side_R', [FBR, BBR, BTR, FTR], front, (FBR, FTR), (0.05, 0.40), paint=lambda pn, s: paint_stone(pn, s, side_deco))
    left = Panel('tower_side_L', [BBL, FBL, FTL, BTL], front, (FTL, FBL), (0.05, 0.40), paint=lambda pn, s: paint_stone(pn, s, side_deco))
    backR = Panel('tower_back_R', [BBR, BBM, BTM, BTR], right, (BTR, BBR), (0.20, 0.52), paint=lambda pn, s: paint_stone(pn, s, back_deco), cuts=((1, 2),))
    backL = Panel('tower_back_L', [BBM, BBL, BTL, BTM], left, (BBL, BTL), (0.20, 0.52), paint=lambda pn, s: paint_stone(pn, s, back_deco), cuts=((3, 0),))
    capF = Panel('tower_roof_F', [FTL, FTR, apex], front, (FTL, FTR), (0.45, 0.90), paint=lambda pn, s: paint_roof(pn, s))
    capR = Panel('tower_roof_R', [FTR, BTR, apex], right, (FTR, BTR), (0.45, 0.95), paint=lambda pn, s: paint_roof(pn, s), tuck=True)
    capL = Panel('tower_roof_L', [BTL, FTL, apex], left, (BTL, FTL), (0.45, 0.95), paint=lambda pn, s: paint_roof(pn, s), tuck=True)
    capBR = Panel('tower_roof_BR', [BTR, BTM, apex], backR, (BTR, BTM), (0.52, 0.97), paint=lambda pn, s: paint_roof(pn, s), cuts=((1, 2),), tuck=True)
    capBL = Panel('tower_roof_BL', [BTM, BTL, apex], backL, (BTM, BTL), (0.52, 0.97), paint=lambda pn, s: paint_roof(pn, s), cuts=((2, 0),), tuck=True)
    return dict(name='tower', panels=[front, right, left, backR, backL, capF, capR, capL, capBR, capBL], height=H + 2.4, solid=[0.0, -1.25, 1.8])


# ---- sails (cards, cut edges all round) ----------------------------------------------------------------------------
SAIL_R, SAIL_W = 3.9, 0.95


def blades():
    s, hw, R, a = 0.13, SAIL_W / 2, SAIL_R, 0.85
    # the stock runs the full length; each blade's lattice frame trails on one side of it (classic sail)
    return [(-s, -R), (s, -R), (s, -R + 0.05), (s + SAIL_W - s, -R + 0.05), (SAIL_W, -a), (s, -a), (s, R),
            (-s, R), (-s, R - 0.05), (-SAIL_W, R - 0.05), (-SAIL_W, a), (-s, a)]


def paint_sail(seed):
    pts = blades()
    p = Print(pts, PPU * 1.4, pad=8, unit=UNIT * 0.6, seed=seed)
    p.fill(COL['wood'])
    # lattice frames with cream canvas panels between the bars
    for sgn in (1, -1):
        ys = np.linspace(0.85, SAIL_R - 0.05, 7)
        cells = []
        for i in range(len(ys) - 1):
            y0, y1 = ys[i] + 0.05, ys[i + 1] - 0.05
            x0, x1 = (0.21, SAIL_W - 0.08) if sgn < 0 else (0.21, SAIL_W - 0.08)
            if sgn > 0: cells.append((-x1, y0, x1 - x0, y1 - y0, 0.04))
            else: cells.append((x0, -y1, x1 - x0, y1 - y0, 0.04))
        p.layer(p.rects(cells), '#efe0bd', depth=0.6, grad=('#f4e8cc', '#e2cfa6'))
    p.layer(p.rect(-0.13, -SAIL_R, 0.26, 2 * SAIL_R, 0.05), COL['woodD'], depth=0.6, grad=(shade(COL['wood'], 0.05), shade(COL['woodD'], 0)))
    return p.finish(edge=0.05)


def paint_hub(seed):
    pts = [(0.42 * math.cos(2 * math.pi * k / 16), 0.42 * math.sin(2 * math.pi * k / 16)) for k in range(16)]
    p = Print(pts, PPU * 1.4, pad=6, unit=UNIT * 0.6, seed=seed)
    p.fill(COL['terraD'])
    p.layer(p.ellipse(0, 0, 0.26, 0.26), COL['ochre'], depth=0.6)
    p.layer(p.ellipse(0, 0, 0.1, 0.1), COL['woodD'], depth=0.4)
    return p.finish(edge=0.05), pts


# ---- build -------------------------------------------------------------------------------------------------------
def build():
    import bpy
    import cardkit as ck
    from mathutils import Matrix, Quaternion, Vector
    models = [windmill(), tower()]
    prints, backs = {}, {}
    seed = 100
    for m in models:
        for pn in m['panels']:
            seed += 1
            prints[pn.name] = pn.paint(pn, seed)
            backs[pn.name] = paint_kraft(pn, seed + 500)
    sail = paint_sail(7); hub, hub_pts = paint_hub(8)
    prints['sail'] = sail; prints['hub'] = hub
    allp = dict(prints); allp.update({k + '_back': v for k, v in backs.items()})
    sides = {k: side_color(p.mean, '#e9cf9a') for k, p in allp.items()}
    atlas = Atlas(1024)
    print('print area px', sum(p.W * p.H for p in allp.values()), 'of', 1024 * 1024)
    assert atlas.pack(allp, sorted(set(sides.values()))), 'atlas overflow'
    print('atlas rows used', atlas.used)
    apath, gpath = os.path.join(TEX, 'landmarks_atlas.png'), os.path.join(TEX, 'landmarks_glow.png')
    atlas.save(apath, gpath, 256)
    ck.reset()
    scn = bpy.context.scene
    scn.render.fps = FPS; scn.frame_start = 0; scn.frame_end = FRAMES
    paper = ck.material('paper', apath)
    glowm = ck.material('glow', apath, gpath)
    tris = 0
    for m in models:
        root = ck.empty(m['name'])
        root['landmark'] = json.dumps({'kind': m['name'], 'height': m['height'], 'solid': m['solid'], 'frames': FRAMES, 'fps': FPS})
        world = {}       # panel -> (node object, world matrix of that node at standing)
        hinges = []
        for pn in m['panels']:
            mat = glowm if any(k in pn.name for k in ('front', 'side', 'back')) else paper
            if pn.parent is None:
                node, Wn = root, np.eye(4)
            else:
                pnode, Wp = world[pn.parent.name]
                H, flat = hinge_frame(pn, pn.parent)
                node = ck.empty(pn.name + '_hinge', pnode, Matrix((np.linalg.inv(Wp) @ H).tolist()))
                node.rotation_mode = 'QUATERNION'
                hinges.append((node, flat, pn.window, pn.tuck))
                Wn = H
            world[pn.name] = (node, Wn)
            local = np.linalg.inv(Wn) @ pn.frame()
            ck.card(pn.name, pn.pts2, T, atlas, pn.name, None if ('cap' in pn.name or 'roof' in pn.name) else pn.name + '_back', sides[pn.name], node, Matrix(local.tolist()), mat)
        if 'hub' in m:
            hx, hy, hz = m['hub']
            sails = ck.empty(m['name'] + '_sails', root, ck.M3((hx, hy, hz)))
            ck.card(m['name'] + '_sail_A', blades(), 0.07, atlas, 'sail', None, sides['sail'], sails, ck.M3((0, 0, 0), rz=math.radians(45)), paper)
            fan = ck.empty(m['name'] + '_sailB_pivot', sails, ck.M3((0, 0, 0.11)))
            fan.rotation_mode = 'QUATERNION'
            ck.card(m['name'] + '_sail_B', blades(), 0.07, atlas, 'sail', None, sides['sail'], fan, ck.M3((0, 0, 0), rz=math.radians(-45)), paper)
            ck.card(m['name'] + '_hub', hub_pts, 0.07, atlas, 'hub', None, sides['hub'], sails, ck.M3((0, 0, 0.21)), paper)
            # the axle: a small box-ish card from the front face to the hub (seen from the side)
            ax = [(-0.42, -0.12), (0.0, -0.12), (0.0, 0.12), (-0.42, 0.12)]
            ck.card(m['name'] + '_axle', ax, 0.18, atlas, 'hub', None, sides['hub'], root, ck.M3((hx, hy, hz), ry=-math.pi / 2), paper)
        # the fold action: hinge rotation from flat (p = 0) to standing (p = 1), panels in order
        fan = bpy.data.objects.get(m['name'] + '_sailB_pivot')
        act = bpy.data.actions.new('fold_' + m['name'])      # one slotted action per landmark: its fold clip
        for node, flat, (a, b), tuck in hinges:
            node.animation_data_create(); node.animation_data.action = act
            q0 = node.matrix_basis.to_quaternion()
            loc = node.matrix_basis.to_translation()
            for f in range(0, FRAMES + 1, 2):
                p = f / FRAMES
                # tucked flaps start folded down onto the OUTSIDE of their wall (a little ajar: TUCK_GAP), swing out,
                # up past the wall's plane and in to the apex (linear in angle, so they pass the in-plane pose)
                start = flat + math.copysign(math.pi - TUCK_GAP, flat) if tuck else flat
                ang = start * (1 - smooth01(a, b, p))
                # rotation about the hinge's local X (= the hinge edge in three.js space; C maps x to x)
                q = q0 @ Quaternion((1, 0, 0), ang)
                node.rotation_quaternion = q
                node.location = loc
                node.keyframe_insert('rotation_quaternion', frame=f)
            node.rotation_quaternion = q0
        if fan is not None:      # sail B turns from over sail A (-90 deg about the axle) to the X, p 0.55-0.90
            fan.animation_data_create(); fan.animation_data.action = act
            for f in range(0, FRAMES + 1, 2):
                th = -math.pi / 2 * (1 - smooth01(0.55, 0.90, f / FRAMES))
                fan.rotation_quaternion = Quaternion((0, -1, 0), th)      # three.js z = Blender -y
                fan.keyframe_insert('rotation_quaternion', frame=f)
            fan.rotation_quaternion = Quaternion()
    # one action per object is merged by the exporter into one glTF animation in SCENE mode
    print('triangles:', ck.tris_in_scene())
    kw = dict(filepath=OUT, export_format='GLB', export_extras=True, export_yup=True, export_apply=False, export_animations=True,
              export_animation_mode='ACTIONS', export_merge_animation='ACTION', export_image_format='JPEG', export_jpeg_quality=90, export_materials='EXPORT',
              export_force_sampling=True, export_frame_range=True)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError as e:
        print('fallback', e); kw.pop('export_animation_mode'); bpy.ops.export_scene.gltf(**kw)
    print('wrote', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    build()
