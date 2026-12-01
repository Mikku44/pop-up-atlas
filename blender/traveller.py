"""Pop-up Atlas — THE TRAVELLER, authored with Blender (bpy as a Python module) -> public/models/traveller.glb.

  python3 blender/traveller.py            build prints + atlas, check clipping, build the Blender scene, export glb
  python3 blender/traveller.py --check    only the clipping check (fast)

A tiny storybook paper traveller (papercraft skill, mechanisms.md section 12): 18 printed cards, every part a T of a
frontal card with a profile card standing wholly behind it, limbs on pivots BESIDE the body (their swing never sweeps
through it), layers ~2 card thicknesses apart (rim > face > hood > cloak > legs), the lantern hanging in front of the
hand it is held by. Named pivot empties: hip_L, hip_R, shoulder_L, shoulder_R, head (and body, the bob node).
three.js space: y up, faces +z, origin at the feet, 3.6 units tall (hood tip). Strides are driven in code
(src/hero/traveller.js); the clipping check below poses the same pivots the same way.
"""
import os, sys, math, json
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from printkit import Print, Atlas, rgb, shade, mix, side_color

ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'public', 'models', 'traveller.glb')
TEX = os.path.join(HERE, 'tex')

T, GAP = 0.05, 0.03                     # card thickness; air between layers
PROFILE = -math.pi / 2                  # a profile card: its +x points forward (+z)
COL = dict(terra='#c9643a', terraD='#a84a2a', terraDD='#7a3020', ochre='#d99a46', ochreL='#e8b864', cream='#efe2c4',
           skin='#f4d4b0', ink='#2e1d12', boot='#3b2a20', bootL='#6e4a32', hose='#3d6662', hair='#6e4129',
           metal='#4a3a32', pane='#ffc46a', rose='#e58f72', satchel='#d99a46', flap='#b8742e')

# --- outlines ---------------------------------------------------------------------------------------------------------

def catmull(ctrl, n=5, closed=True):
    P = [np.array(p, float) for p in ctrl]; out = []
    m = len(P); rng = range(m) if closed else range(m - 1)
    for i in rng:
        p0, p1, p2, p3 = P[(i - 1) % m], P[i], P[(i + 1) % m], P[(i + 2) % m]
        if not closed:
            p0 = P[max(i - 1, 0)]; p3 = P[min(i + 2, m - 1)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)))
    if not closed: out.append(tuple(P[-1]))
    return out


def ellipse_pts(cx, cy, rx, ry, n=28, a0=0, a1=2 * math.pi):
    return [(cx + rx * math.cos(a0 + (a1 - a0) * k / n), cy + ry * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n)]


def capsule(x0, x1, y0, y1, n=8):
    r = (x1 - x0) / 2; cx = (x0 + x1) / 2
    top = [(cx + r * math.cos(math.pi * k / n), y1 - r + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
    bot = [(cx + r * math.cos(math.pi + math.pi * k / n), y0 + r + r * math.sin(math.pi + math.pi * k / n)) for k in range(n + 1)]
    return top + bot


def ext(pts):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    return min(xs), max(xs), min(ys), max(ys)


# --- the layout (three.js space) ------------------------------------------------------------------------------------
HEAD_Y = 1.95; HIP = (0.19, 0.98, -0.25); SH = (0.53, 1.84, 0.0)
Z = dict(rim=0.24, face=0.16, hood=0.08, body=0.0, satchel=0.08, legs=-0.25)

body_front = catmull([(-0.40, 0.86), (0.0, 0.84), (0.40, 0.86), (0.37, 1.30), (0.38, 1.72), (0.33, 1.90), (0.17, 1.985), (-0.17, 1.985), (-0.33, 1.90), (-0.38, 1.72), (-0.37, 1.30)], 5)
body_front = [(max(-0.405, min(0.405, x)), y) for x, y in body_front]
BODY_SIDE_DEPTH = 0.36
body_side = catmull([(0.0, 0.90), (0.0, 1.84), (-0.08, 1.90), (-0.30, 1.89), (-0.36, 1.70), (-0.35, 1.30), (-0.36, 0.92)], 4)
body_side = [(min(0.0, max(-BODY_SIDE_DEPTH, x)), y) for x, y in body_side]
body_side_z = Z['body'] - T / 2 - GAP - 0.0
CAPE_Z = body_side_z - BODY_SIDE_DEPTH - GAP - T / 2
cape = [(-0.40, 1.9), (-0.40, 1.30)] + [(-0.40 + 0.8 * k / 8, 1.22 + (0.05 if k % 2 else 0.0)) for k in range(9)] + [(0.40, 1.30), (0.40, 1.9)]
cape = catmull([(-0.36, 1.90), (-0.40, 1.60), (-0.40, 1.26), (-0.2, 1.22), (0.0, 1.20), (0.2, 1.22), (0.40, 1.26), (0.40, 1.60), (0.36, 1.90), (0.0, 1.915)], 4)
satchel = capsule(-0.36, -0.04, 0.96, 1.30, 6)
satchel = [(x, max(0.97, min(1.30, y))) for x, y in catmull([(-0.36, 0.99), (-0.2, 0.96), (-0.04, 0.99), (-0.03, 1.26), (-0.2, 1.30), (-0.37, 1.26)], 4)]

# head-local (pivot at y = HEAD_Y)
FC = (0.0, 0.47)
face = ellipse_pts(FC[0], FC[1], 0.47, 0.45, 36)
hood_back = catmull([(-0.42, -0.02), (0.42, -0.02), (0.58, 0.15), (0.645, 0.47), (0.60, 0.82), (0.45, 1.08), (0.26, 1.33), (0.10, 1.56), (0.0, 1.655), (-0.10, 1.56), (-0.26, 1.33), (-0.45, 1.08), (-0.60, 0.82), (-0.645, 0.47), (-0.58, 0.15)], 4)
a0, a1 = math.radians(-24), math.radians(204)
rim = ellipse_pts(FC[0], FC[1], 0.60, 0.585, 30, a0, a1) + [(FC[0] + 0.60 * math.cos(a1), FC[1] + 0.585 * math.sin(a1))] + \
      list(reversed(ellipse_pts(FC[0], FC[1], 0.455, 0.435, 30, a0, a1) + [(FC[0] + 0.455 * math.cos(a1), FC[1] + 0.435 * math.sin(a1))]))
hood_side = catmull([(0.0, 0.05), (0.0, 0.55), (-0.02, 0.98), (-0.14, 1.16), (-0.32, 1.28), (-0.56, 1.32), (-0.60, 1.24), (-0.52, 1.06), (-0.56, 0.80), (-0.52, 0.40), (-0.42, 0.10), (-0.26, 0.03)], 4)
hood_side = [(min(0.0, x), max(0.075, y)) for x, y in hood_side]

# limbs (pivot-local)
leg_front = [(-0.12, 0.0), (-0.12, -0.78), (-0.135, -0.84), (-0.135, -0.98), (0.135, -0.98), (0.135, -0.84), (0.12, -0.78), (0.12, 0.0)]
leg_side = catmull([(-0.20, -0.26), (-0.03, -0.26), (-0.03, -0.66), (0.05, -0.72), (0.10, -0.82), (0.10, -0.98), (-0.22, -0.98), (-0.22, -0.72)], 3)
leg_side = [(max(-0.22, min(0.10, x)), max(-0.98, min(-0.26, y))) for x, y in leg_side]
arm_front = capsule(-0.11, 0.11, -0.815, 0.07, 8)
arm_side = capsule(-0.25, -0.01, -0.80, 0.055, 8)
lantern_front = [(-0.04, -0.785), (0.04, -0.785), (0.05, -0.86), (0.085, -0.86), (0.115, -0.92), (0.11, -1.24), (0.125, -1.24), (0.125, -1.30),
                 (-0.125, -1.30), (-0.125, -1.24), (-0.11, -1.24), (-0.115, -0.92), (-0.085, -0.86), (-0.05, -0.86)]
lantern_side = [(-0.20, -0.92), (0.0, -0.92), (0.0, -1.30), (-0.20, -1.30)]
LANTERN_Z = 0.08
LANTERN_HANG = -0.80          # the lantern's own pivot at the hand (it swings with a lag in code)

# --- prints -------------------------------------------------------------------------------------------------------
PPU = 200; UNIT = 0.026; EDGE = 0.03


def P(outline, seed):
    return Print(outline, PPU, pad=12, unit=UNIT, seed=seed)


def paint_body_front():
    p = P(body_front, 11)
    p.gradient(shade(COL['terra'], 0.06), shade(COL['terra'], -0.12))
    # the cream tunic showing through the open cloak, the belt over it
    p.layer(p.poly([(-0.07, 1.72), (0.07, 1.72), (0.24, 0.84), (-0.24, 0.84)]), COL['cream'], grad=(shade(COL['cream'], 0.05), shade(COL['cream'], -0.08)))
    p.layer(p.poly([(-0.19, 1.10), (0.20, 1.10), (0.18, 1.18), (-0.17, 1.18)]), COL['bootL'])
    p.layer(p.rect(-0.045, 1.09, 0.09, 0.10, 0.015), COL['ochreL'], depth=0.6)
    # tunic stitches
    p.ink_on(p.ellipses([(0, 1.30 + 0.1 * k, 0.018, 0.018) for k in range(4)]), COL['terraD'], 0.85)
    # cloak hem band with stitched dots (the ornament)
    p.layer(p.poly([(-0.41, 0.84), (-0.24, 0.84), (-0.235, 0.95), (-0.41, 0.95)]) + p.poly([(0.24, 0.84), (0.41, 0.84), (0.41, 0.95), (0.235, 0.95)]), COL['ochre'], depth=0.8)
    p.ink_on(p.ellipses([(x, 0.895, 0.015, 0.015) for x in (-0.36, -0.30, 0.30, 0.36)]), COL['terraDD'], 0.9)
    # the capelet over the shoulders, scalloped, with two toggles
    sc = [(-0.42, 2.0), (0.42, 2.0), (0.42, 1.62)] + [(0.42 - 0.84 * k / 10, 1.62 - (0.06 if k % 2 else 0.0)) for k in range(11)]
    p.layer(p.poly(sc), COL['terraD'], grad=(shade(COL['terraD'], 0.08), shade(COL['terraD'], -0.05)))
    p.layer(p.ellipses([(-0.07, 1.80, 0.04, 0.04), (0.07, 1.80, 0.04, 0.04)]), COL['ochreL'], depth=0.6)
    p.ink_on(p.lines([[(-0.07, 1.80), (0.07, 1.80)]], 0.018), COL['ink'], 0.8)
    # satchel strap across the chest (right shoulder to left hip)
    p.layer(p.poly([(0.30, 1.86), (0.36, 1.82), (-0.20, 1.22), (-0.27, 1.25)]), COL['flap'], depth=0.7)
    return p.finish(EDGE)


def paint_body_back():   # seen from behind: the cloak's back (outline mirrored)
    p = P([(-x, y) for x, y in body_front], 12)
    p.gradient(shade(COL['terra'], 0.02), shade(COL['terra'], -0.16))
    p.layer(p.poly([(-0.41, 0.84), (0.41, 0.84), (0.41, 0.95), (-0.41, 0.95)]), COL['ochre'], depth=0.8)
    p.ink_on(p.ellipses([(x, 0.895, 0.015, 0.015) for x in np.linspace(-0.34, 0.34, 8)]), COL['terraDD'], 0.9)
    p.ink_on(p.lines([[(0, 0.95), (0, 1.6)]], 0.02), COL['terraD'], 0.7)
    return p.finish(EDGE)


def paint_body_side():
    p = P(body_side, 13)
    p.gradient(shade(COL['terra'], -0.02), shade(COL['terraD'], -0.12))
    p.layer(p.poly([(-0.40, 0.88), (0.02, 0.88), (0.02, 0.97), (-0.40, 0.97)]), COL['ochre'], depth=0.8)
    p.layer(p.poly([(-0.40, 1.62), (0.02, 1.62), (0.02, 1.95), (-0.40, 1.95)]), COL['terraD'])
    p.ink_on(p.lines([[(-0.18, 0.97), (-0.18, 1.6)]], 0.018), COL['terraDD'], 0.6)
    p.layer(p.poly([(-0.02, 1.62), (0.02, 1.62), (0.02, 1.22), (-0.06, 1.22)]), COL['flap'], depth=0.6)
    return p.finish(EDGE)


def paint_cape():
    p = P(cape, 14)
    p.gradient(shade(COL['terraD'], 0.10), shade(COL['terra'], -0.10))
    # the hood's drape hanging down the back, and the hem band
    p.layer(p.poly([(-0.26, 1.92), (0.26, 1.92), (0.0, 1.50)]), COL['terraD'])
    p.layer(p.ellipse(0, 1.50, 0.05, 0.05), COL['ochreL'], depth=0.6)
    p.ink_on(p.ellipses([(x, 1.30, 0.016, 0.016) for x in np.linspace(-0.32, 0.32, 7)]), COL['ochreL'], 0.9)
    return p.finish(EDGE)


def paint_satchel():
    p = P(satchel, 15)
    p.gradient(shade(COL['satchel'], 0.06), shade(COL['satchel'], -0.10))
    p.layer(p.poly(catmull([(-0.37, 1.31), (-0.03, 1.31), (-0.04, 1.14), (-0.2, 1.07), (-0.36, 1.14)], 4)), COL['flap'])
    p.layer(p.rect(-0.235, 1.07, 0.07, 0.07, 0.015), COL['cream'], depth=0.5)
    p.ink_on(p.ellipses([(x, 1.27, 0.012, 0.012) for x in np.linspace(-0.32, -0.08, 6)]), COL['cream'], 0.8)
    return p.finish(EDGE)


def paint_face():
    p = P(face, 21)
    p.gradient(shade(COL['skin'], 0.05), shade(COL['skin'], -0.06), mottle=0.02)
    # hair fringe under the hood (scallops)
    fr = [(-0.5, 1.0), (0.5, 1.0), (0.5, 0.72)] + [(0.5 - 1.0 * k / 8, 0.72 - (0.07 if k % 2 else 0.0)) for k in range(9)]
    p.layer(p.poly(fr), COL['hair'], grad=(shade(COL['hair'], 0.1), shade(COL['hair'], -0.1)))
    p.layer(p.ellipses([(-0.27, 0.36, 0.085, 0.07), (0.27, 0.36, 0.085, 0.07)]), COL['rose'], shadow=0, lip=0.4, shade_=0, alpha=0.75)
    # eyes: dark ovals with a pale catch-light; brows; a small nose; a smile
    p.layer(p.ellipses([(-0.16, 0.47, 0.055, 0.075), (0.16, 0.47, 0.055, 0.075)]), COL['ink'], lip=0.3, depth=0.5)
    p.ink_on(p.ellipses([(-0.175, 0.50, 0.018, 0.022), (0.145, 0.50, 0.018, 0.022)]), '#f6ead2', 0.95)
    p.ink_on(p.lines([[(-0.23, 0.60), (-0.10, 0.62)], [(0.10, 0.62), (0.23, 0.60)]], 0.025), COL['hair'], 0.9)
    p.ink_on(p.ellipse(0.0, 0.36, 0.035, 0.028), '#d99a7a', 0.9)
    sm = [(-0.08 + 0.16 * k / 8, 0.26 - 0.035 * math.sin(math.pi * k / 8)) for k in range(9)]
    p.ink_on(p.lines([sm], 0.022), '#8a3a22', 0.95)
    return p.finish(EDGE * 0.8, fibre=0.3)


def paint_hood_back():
    p = P(hood_back, 22)
    p.gradient(shade(COL['terra'], 0.10), shade(COL['terra'], -0.08))
    p.layer(p.ellipse(FC[0], FC[1], 0.585, 0.565), COL['terraDD'], grad=(shade(COL['terraDD'], -0.1), shade(COL['terraDD'], 0.1)))
    p.layer(p.ellipse(0.0, 1.50, 0.075, 0.075), COL['ochreL'], depth=0.6)
    p.ink_on(p.lines([[(0, 1.12), (0, 1.43)]], 0.02), COL['terraD'], 0.8)
    return p.finish(EDGE)


def paint_hood_back_back():
    p = P([(-x, y) for x, y in hood_back], 23)
    p.gradient(shade(COL['terra'], 0.08), shade(COL['terra'], -0.14))
    p.layer(p.poly([(-0.03, -0.05), (0.03, -0.05), (0.03, 1.45), (-0.03, 1.45)]), COL['terraD'], depth=0.6)
    p.layer(p.poly([(-0.66, -0.05), (0.66, -0.05), (0.66, 0.12), (-0.66, 0.12)]), COL['ochre'], depth=0.8)
    p.ink_on(p.ellipses([(x, 0.035, 0.016, 0.016) for x in np.linspace(-0.45, 0.45, 9)]), COL['terraDD'], 0.9)
    p.layer(p.ellipse(0.0, 1.50, 0.075, 0.075), COL['ochreL'], depth=0.6)
    return p.finish(EDGE)


def paint_rim():
    p = P(rim, 24)
    p.gradient(shade(COL['terra'], 0.14), shade(COL['terra'], -0.02))
    pts = ellipse_pts(FC[0], FC[1], 0.527, 0.51, 22, a0 + 0.12, a1 - 0.12)
    p.ink_on(p.ellipses([(x, y, 0.017, 0.017) for x, y in pts]), COL['ochreL'], 0.95)
    return p.finish(EDGE)


def paint_hood_side():
    p = P(hood_side, 25)
    p.gradient(shade(COL['terra'], 0.04), shade(COL['terraD'], -0.06))
    # the face in profile in the hood's opening: cheek, an eye, the fringe, the rim's fold
    p.layer(p.poly(catmull([(0.02, 0.12), (0.02, 0.78), (-0.16, 0.80), (-0.22, 0.48), (-0.18, 0.15)], 4)), COL['skin'], grad=(shade(COL['skin'], 0.04), shade(COL['skin'], -0.05)))
    p.layer(p.poly([(0.02, 0.86), (0.02, 0.68), (-0.08, 0.64), (-0.2, 0.70), (-0.24, 0.86)]), COL['hair'])
    p.layer(p.ellipse(-0.06, 0.48, 0.03, 0.06), COL['ink'], depth=0.5, lip=0.3)
    p.layer(p.ellipse(-0.10, 0.34, 0.06, 0.05), COL['rose'], shadow=0, shade_=0, lip=0.3, alpha=0.7)
    p.layer(p.poly(catmull([(0.02, 0.98), (-0.12, 1.0), (-0.26, 0.75), (-0.30, 0.40), (-0.24, 0.08), (-0.34, 0.06), (-0.40, 0.42), (-0.36, 0.80), (-0.20, 1.10), (0.02, 1.12)], 4)), COL['terra'], depth=0.8)
    p.layer(p.ellipse(-0.53, 1.25, 0.06, 0.06), COL['ochreL'], depth=0.6)
    return p.finish(EDGE)


def paint_leg(seed):
    p = P(leg_front, seed)
    p.gradient(shade(COL['hose'], 0.05), shade(COL['hose'], -0.12))
    p.layer(p.poly([(-0.15, -0.66), (0.15, -0.66), (0.15, -1.0), (-0.15, -1.0)]), COL['boot'])
    p.layer(p.poly([(-0.15, -0.66), (0.15, -0.66), (0.15, -0.72), (-0.15, -0.72)]), COL['bootL'], depth=0.6)
    p.ink_on(p.ellipses([(0, -0.80, 0.014, 0.014), (0, -0.87, 0.014, 0.014)]), COL['ochreL'], 0.9)
    return p.finish(EDGE)


def paint_leg_side(seed):
    p = P(leg_side, seed)
    p.gradient(shade(COL['hose'], -0.02), shade(COL['hose'], -0.15))
    p.layer(p.poly([(-0.25, -0.66), (0.12, -0.66), (0.12, -1.0), (-0.25, -1.0)]), shade(COL['boot'], 0.04))
    p.layer(p.poly([(-0.25, -0.66), (0.12, -0.66), (0.12, -0.72), (-0.25, -0.72)]), COL['bootL'], depth=0.6)
    p.layer(p.poly([(-0.25, -0.95), (0.12, -0.95), (0.12, -1.0), (-0.25, -1.0)]), '#2a1c14', depth=0.4, lip=0.4)
    return p.finish(EDGE)


def paint_arm(seed, side=False):
    p = P(arm_side if side else arm_front, seed)
    base = COL['terraD'] if side else COL['terra']
    p.gradient(shade(base, 0.06), shade(base, -0.10))
    x0, x1, _, _ = ext(arm_side if side else arm_front)
    p.layer(p.rect(x0 - 0.02, -0.70, x1 - x0 + 0.04, 0.09), COL['cream'], depth=0.6)
    cx = (x0 + x1) / 2 + (0.04 if side else 0.0)
    p.layer(p.ellipse(cx, -0.715, 0.095, 0.09), COL['skin'], depth=0.6)
    return p.finish(EDGE)


def paint_lantern():
    p = P(lantern_front, 41)
    p.fill(COL['metal'])
    p.layer(p.rect(-0.08, -1.205, 0.16, 0.255, 0.02), COL['pane'], shadow=0.5, lip=0.6, grad=('#ffe09a', '#ffb050'))
    p.glow_on(p.rect(-0.075, -1.20, 0.15, 0.245, 0.02))
    p.ink_on(p.lines([[(0, -0.955), (0, -1.205)], [(-0.08, -1.08), (0.08, -1.08)]], 0.02), COL['metal'], 1.0)
    p.layer(p.poly([(-0.095, -0.86), (0.095, -0.86), (0.125, -0.93), (-0.125, -0.93)]), COL['ochre'], depth=0.5)
    return p.finish(EDGE * 0.7)


def paint_lantern_side():
    p = P(lantern_side, 42)
    p.fill(shade(COL['metal'], -0.05))
    p.layer(p.rect(-0.17, -1.205, 0.14, 0.255, 0.02), COL['pane'], shadow=0.5, lip=0.6, grad=('#ffd98a', '#f0a048'))
    p.glow_on(p.rect(-0.165, -1.20, 0.13, 0.245, 0.02), 0.85)
    p.layer(p.poly([(-0.21, -0.91), (0.01, -0.91), (0.01, -0.96), (-0.21, -0.96)]), COL['ochre'], depth=0.5)
    return p.finish(EDGE * 0.7)


# --- the card list: name, outline, print keys, parent node, local transform (three.js space) -----------------------
def behind(outline, z0):
    """z of a profile card (rotated PROFILE: its +x points to +z) so its front edge stays GAP behind a card at z0."""
    return z0 - T / 2 - GAP - ext(outline)[1]


def layout():
    """-> nodes {name: (parent, pos)}, cards [dict] (same structure the Blender build and the check use)."""
    nodes = {'traveller': (None, (0, 0, 0)), 'body': ('traveller', (0, 0, 0)), 'head': ('body', (0, HEAD_Y, 0)),
             'hip_L': ('body', (-HIP[0], HIP[1], HIP[2])), 'hip_R': ('body', (HIP[0], HIP[1], HIP[2])),
             'shoulder_L': ('body', (-SH[0], SH[1], SH[2])), 'shoulder_R': ('body', (SH[0], SH[1], SH[2])), 'lantern_pivot': ('shoulder_R', (0, LANTERN_HANG, 0))}
    cards = [
        dict(name='cloak', pts=body_front, front='body_front', back='body_back', parent='body', pos=(0, 0, Z['body'])),
        dict(name='cloak side', pts=body_side, front='body_side', parent='body', pos=(0, 0, body_side_z), ry=PROFILE),
        dict(name='cape', pts=cape, front='cape', parent='body', pos=(0, 0, CAPE_Z)),
        dict(name='satchel', pts=satchel, front='satchel', parent='body', pos=(0, 0, Z['satchel'])),
        dict(name='face', pts=face, front='face', parent='head', pos=(0, 0, Z['face'])),
        dict(name='hood', pts=hood_back, front='hood_back', back='hood_back_back', parent='head', pos=(0, 0, Z['hood'])),
        dict(name='hood rim', pts=rim, front='rim', parent='head', pos=(0, 0, Z['rim'])),
        dict(name='hood side', pts=hood_side, front='hood_side', parent='head', pos=(0, 0, behind(hood_side, Z['hood'])), ry=PROFILE),
    ]
    for s, sx in (('L', -1), ('R', 1)):
        cards += [
            dict(name=f'leg {s}', pts=leg_front, front=f'leg_{s}', parent=f'hip_{s}', pos=(0, 0, 0)),
            dict(name=f'leg {s} side', pts=leg_side, front=f'leg_side_{s}', parent=f'hip_{s}', pos=(0, 0, behind(leg_side, 0)), ry=PROFILE),
            dict(name=f'arm {s}', pts=arm_front, front=f'arm_{s}', parent=f'shoulder_{s}', pos=(0, 0, 0)),
            dict(name=f'arm {s} side', pts=arm_side, front=f'arm_side_{s}', parent=f'shoulder_{s}', pos=(0, 0, behind(arm_side, 0)), ry=PROFILE),
        ]
    cards += [
        dict(name='lantern', pts=lantern_front, front='lantern', parent='lantern_pivot', pos=(0, -LANTERN_HANG, LANTERN_Z), mat='lantern'),
        dict(name='lantern side', pts=lantern_side, front='lantern_side', parent='lantern_pivot', pos=(0, -LANTERN_HANG, behind(lantern_side, LANTERN_Z)), ry=PROFILE, mat='lantern'),
    ]
    return nodes, cards


def prints():
    pr = {'body_front': paint_body_front(), 'body_back': paint_body_back(), 'body_side': paint_body_side(), 'cape': paint_cape(),
          'satchel': paint_satchel(), 'face': paint_face(), 'hood_back': paint_hood_back(), 'hood_back_back': paint_hood_back_back(),
          'rim': paint_rim(), 'hood_side': paint_hood_side(), 'lantern': paint_lantern(), 'lantern_side': paint_lantern_side()}
    for k, s in enumerate('LR'):
        pr[f'leg_{s}'] = paint_leg(31 + k); pr[f'leg_side_{s}'] = paint_leg_side(33 + k)
        pr[f'arm_{s}'] = paint_arm(35 + k); pr[f'arm_side_{s}'] = paint_arm(37 + k, side=True)
    return pr


# --- the stride (mirrors src/hero/traveller.js) and the clipping check --------------------------------------------------
LEG_LEN = 0.98
# round 2 (critic: "mincing step"): ~2.5 m per step in the world at SPEED 4.6 (1.8 steps/s). The toy legs (1.04 world)
# cannot plant a 2.5 m step (it needs R = 1.2 > 1), so the swing is capped at A = 0.85 rad (49 deg) with the stance still
# linear in distance; the rest of each step reads as the hop (bob 3 % of height, phase-locked to the footfalls).
A_LEG, ARM, LANTERN_ARM, LAG = 0.85, 0.55, 0.35, 0.75


def leg_angle(ph, gait):
    u = (ph / math.pi) % 2
    if u >= 1: return gait * A_LEG * (3 - 2 * u)
    e = u * u * (3 - 2 * u)
    return gait * A_LEG * (2 * e - 1)


def pose_ph(ph, gait):
    """pivot -> rotation (three.js) at stride phase ph (pi per step). + leg angle forward = rotation.x negative."""
    l0, l1 = leg_angle(ph, gait), leg_angle(ph + math.pi, gait)
    armR = lambda q: leg_angle(q + math.pi, gait) * ARM * LANTERN_ARM
    return {'hip_L': -l0, 'hip_R': -l1, 'shoulder_L': l0 * ARM, 'shoulder_R': armR(ph),
            'lantern_pivot': 1.6 * (armR(ph - LAG) - armR(ph)),
            'head': 0.03 * gait * math.sin(2 * ph - 1.9), 'body_y': abs(math.sin(ph)) * 0.03 * 3.6 * gait}


def pose(walked, gait, step=1.3):
    return pose_ph(walked / step * math.pi, gait)


def mat4(pos=(0, 0, 0), ry=0.0, rx=0.0):
    cy, sy, cx, sx = math.cos(ry), math.sin(ry), math.cos(rx), math.sin(rx)
    Ry = np.array([[cy, 0, sy, 0], [0, 1, 0, 0], [-sy, 0, cy, 0], [0, 0, 0, 1]])
    Rx = np.array([[1, 0, 0, 0], [0, cx, -sx, 0], [0, sx, cx, 0], [0, 0, 0, 1]])
    Tm = np.eye(4); Tm[:3, 3] = pos
    return Tm @ Ry @ Rx


def in_poly(poly, x, y):
    c = False; n = len(poly)
    for i in range(n):
        xi, yi = poly[i]; xj, yj = poly[i - 1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
    return c


def card_clips(nodes, cards, angles, tol=0.004, grid=14):
    """Port of paperkit-3d cardClips: points of card A (interior grid + cut edge) lying over card B's outline must
    stay clear of both slabs. Returns [(a, b, kind, depth)]."""
    world = {}
    def W(n):
        if n in world: return world[n]
        par, pos = nodes[n]
        pos = list(pos)
        if n == 'body': pos[1] += angles.get('body_y', 0)
        m = mat4(pos, 0, angles.get(n, 0.0))
        world[n] = m if par is None else W(par) @ m
        return world[n]
    info = []
    for c in cards:
        M = W(c['parent']) @ mat4(c['pos'], c.get('ry', 0.0))
        pts = c['pts']; x0, x1, y0, y1 = ext(pts); step = max(x1 - x0, y1 - y0) / grid
        loc = [(x0 + (x1 - x0) * (a + .5) / grid, y0 + (y1 - y0) * (b + .5) / grid) for a in range(grid) for b in range(grid)]
        loc = [p for p in loc if in_poly(pts, *p)]
        for k in range(len(pts)):
            (ax, ay), (bx, by) = pts[k], pts[(k + 1) % len(pts)]
            n = max(1, math.ceil(math.hypot(bx - ax, by - ay) / step))
            loc += [(ax + (bx - ax) * s / n, ay + (by - ay) * s / n) for s in range(n)]
        P3 = (M @ np.array([[x, y, 0, 1] for x, y in loc]).T).T[:, :3]
        info.append(dict(name=c['name'], pts=pts, P=P3, inv=np.linalg.inv(M), n=M[:3, 2], half=T / 2, lo=P3.min(0), hi=P3.max(0)))
    out = []
    def test(A, B):
        lim = B['half'] + A['half'] * abs(float(A['n'] @ B['n'])) - tol
        pos = neg = False; near = 1e9
        Q = (B['inv'] @ np.c_[A['P'], np.ones(len(A['P']))].T).T
        for qx, qy, qz, _ in Q:
            if not in_poly(B['pts'], qx, qy): continue
            near = min(near, abs(qz))
            if qz > lim: pos = True
            elif qz < -lim: neg = True
        if pos and neg: return ('through', round(near, 3))
        if near < lim: return ('overlap', round(lim + tol - near, 3))
        return None
    for i in range(len(info)):
        for j in range(i + 1, len(info)):
            A, B = info[i], info[j]; m = A['half'] + B['half']
            if np.any(A['lo'] - m > B['hi']) or np.any(B['lo'] - m > A['hi']): continue
            r = test(A, B) or test(B, A)
            if r: out.append((A['name'], B['name']) + r)
    return out


def check():
    nodes, cards = layout()
    poses = [(0.0, 0.0)] + [(1.3 * 4 * k / 64, 1.0) for k in range(64)] + [(1.3 * 4 * k / 16, 0.5) for k in range(16)]
    bad = {}
    for w, g in poses:
        for a, b, kind, d in card_clips(nodes, cards, pose(w, g)):
            key = (a, b, kind); bad.setdefault(key, []).append((round(w, 2), d))
    print(f'clip check: {len(cards)} cards, {len(poses)} poses (standing + 2 stride cycles):', 'CLEAN' if not bad else f'{len(bad)} pairs')
    for (a, b, kind), v in bad.items():
        print(f'  {a} / {b}: {kind} at walked {v[0][0]} (x{len(v)} poses, depth {max(d for _, d in v)})')
    return not bad


# --- build ---------------------------------------------------------------------------------------------------------
def build():
    import cardkit as ck
    pr = prints()
    sides = {k: side_color(p.mean) for k, p in pr.items()}
    atlas = Atlas(1024)
    ok = atlas.pack(pr, sorted(set(sides.values())))
    assert ok, 'atlas overflow: lower PPU'
    print(f'atlas: {len(pr)} prints, used {atlas.used}/1024 rows')
    apath, gpath = os.path.join(TEX, 'traveller_atlas.png'), os.path.join(TEX, 'traveller_glow.png')
    atlas.save(apath, gpath, 256)
    ck.reset()
    paper = ck.material('paper', apath)
    lantern = ck.material('lantern', apath, gpath)
    nodes, cards = layout()
    objs = {}
    for name, (par, pos) in nodes.items():
        objs[name] = ck.empty(name, objs.get(par), ck.M3(pos))
    for c in cards:
        ck.card(c['name'], c['pts'], T, atlas, c['front'], c.get('back'), sides[c['front']], objs[c['parent']],
                ck.M3(c['pos'], ry=c.get('ry', 0.0)), lantern if c.get('mat') == 'lantern' else paper)
    objs['traveller']['traveller'] = json.dumps({'height': 3.6, 'legLen': LEG_LEN, 'cards': len(cards)})
    # an optional Blender action 'walk' (one stride, 2 steps, 24 frames at 24 fps) keyed from the same stride as
    # the code; the game does NOT play it (stride is driven in code from the distance walked), it documents the gait
    import bpy
    act = bpy.data.actions.new('walk')
    for n in ('hip_L', 'hip_R', 'shoulder_L', 'shoulder_R', 'head', 'body', 'lantern_pivot'):
        objs[n].animation_data_create(); objs[n].animation_data.action = act
    for f in range(0, 25, 2):
        ang = pose(2 * 1.3 * f / 24, 1.0)
        for n in ('hip_L', 'hip_R', 'shoulder_L', 'shoulder_R', 'head', 'lantern_pivot'):
            objs[n].rotation_euler = (ang[n], 0, 0); objs[n].keyframe_insert('rotation_euler', frame=f)
        objs['body'].location = (0, 0, ang['body_y']); objs['body'].keyframe_insert('location', frame=f)
    for n in ('hip_L', 'hip_R', 'shoulder_L', 'shoulder_R', 'head', 'lantern_pivot'): objs[n].rotation_euler = (0, 0, 0)
    objs['body'].location = (0, 0, 0)
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 0, 24
    print('triangles:', ck.tris_in_scene())
    ck.export(OUT, animations=True)
    print('wrote', OUT, os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    clean = check()
    if '--check' not in sys.argv:
        build()
