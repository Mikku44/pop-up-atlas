"""Pop-up Atlas — printkit: layered cut-paper prints in numpy/PIL for Blender-authored cards (blender agent).

A Python port of the look of src/papercraft/lib/paperkit-2d.js (P.layer, P.rim, the fibre): every print is a small
collage — each part a cut layer with a short soft warm shadow on what lies under it (away from the light), a thin pale
lip on its lit edges, a darker band on the edges away from it — then the card's fibre, a soft inner shade, and the
printed cut edge: a thin warm-brown line at the silhouette plus a pale highlight ONLY on the edges facing the key
(upper left; the game's key comes from -x). Folds (hinge edges, panel joins) get no edge.

Coordinates: shape units, y up (like the kit). A Print rasterises one card outline at `ppu` pixels per unit.
An Atlas packs prints (and flat colour swatches for card sides) into one square texture and hands back UV mappers.
"""
import os, math
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, shift as ndshift, distance_transform_edt

HERE = os.path.dirname(os.path.abspath(__file__))
_DETAIL = None


def detail():
    """Tileable fibre detail (linear grey, mean 0.5) from the skill's paper_textures.py (cardstock preset)."""
    global _DETAIL
    if _DETAIL is None:
        _DETAIL = np.asarray(Image.open(os.path.join(HERE, 'tex', 'stock_detail.png')).convert('L'), np.float32) / 255.0
    return _DETAIL


def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], np.float32)


def hexs(c):
    c = np.clip(np.asarray(c), 0, 1)
    return '#' + ''.join(f'{int(round(v * 255)):02x}' for v in c)


def shade(c, k):
    c = rgb(c) if isinstance(c, str) else np.asarray(c, np.float32)
    return hexs(c + (1 - c) * k if k > 0 else c * (1 + k))


def mix(a, b, t):
    a = rgb(a) if isinstance(a, str) else a
    b = rgb(b) if isinstance(b, str) else b
    return hexs(a * (1 - t) + b * t)


def _shift(m, dx, dy):
    return ndshift(m, (dy, dx), order=1, mode='constant', cval=0.0)


class Print:
    """One card's print. outline: [(x, y)] shape units; unit: the layer depth in shape units (0.1 in the kit's
    world-sized pieces; ~0.025-0.035 for the small hero), light: toward the key in shape space (x right, y up)."""

    def __init__(self, outline, ppu, pad=14, unit=0.03, light=(-0.6, 0.8), seed=1, ink='#3a2414'):
        xs = [p[0] for p in outline]; ys = [p[1] for p in outline]
        self.x0, self.x1, self.y0, self.y1 = min(xs), max(xs), min(ys), max(ys)
        self.ppu, self.pad = ppu, pad
        self.W = int(math.ceil((self.x1 - self.x0) * ppu)) + 2 * pad
        self.H = int(math.ceil((self.y1 - self.y0) * ppu)) + 2 * pad
        self.outline = outline
        self.img = np.zeros((self.H, self.W, 3), np.float32) + rgb('#e9dcc0')
        self.glow = np.zeros((self.H, self.W), np.float32)
        self.d = max(1.2, unit * ppu)
        ll = math.hypot(*light)
        self.lx, self.ly = light[0] / ll, -light[1] / ll          # toward the light in image space (y down)
        self.rng = np.random.default_rng(seed)
        self.card = self.poly(outline)
        self.ink = ink

    # ---- coordinates and masks -------------------------------------------------------------------------------
    def px(self, x, y):
        return ((x - self.x0) * self.ppu + self.pad, (self.y1 - y) * self.ppu + self.pad)

    def _mask(self, draw_fn, ss=3):
        im = Image.new('L', (self.W * ss, self.H * ss), 0)
        dr = ImageDraw.Draw(im)
        draw_fn(dr, ss)
        im = im.resize((self.W, self.H), Image.LANCZOS)
        return np.asarray(im, np.float32) / 255.0

    def poly(self, pts):
        def f(dr, ss):
            dr.polygon([tuple(v * ss for v in self.px(x, y)) for x, y in pts], fill=255)
        return self._mask(f)

    def polys(self, list_of_pts):
        def f(dr, ss):
            for pts in list_of_pts:
                dr.polygon([tuple(v * ss for v in self.px(x, y)) for x, y in pts], fill=255)
        return self._mask(f)

    def ellipse(self, cx, cy, rx, ry):
        return self.ellipses([(cx, cy, rx, ry)])

    def ellipses(self, items):
        def f(dr, ss):
            for cx, cy, rx, ry in items:
                a = self.px(cx - rx, cy + ry); b = self.px(cx + rx, cy - ry)
                dr.ellipse([a[0] * ss, a[1] * ss, b[0] * ss, b[1] * ss], fill=255)
        return self._mask(f)

    def rect(self, x, y, w, h, r=0.0):
        return self.rects([(x, y, w, h, r)])

    def rects(self, items):
        def f(dr, ss):
            for x, y, w, h, r in items:
                a = self.px(x, y + h); b = self.px(x + w, y)
                box = [a[0] * ss, a[1] * ss, b[0] * ss, b[1] * ss]
                if r > 0: dr.rounded_rectangle(box, radius=r * self.ppu * ss, fill=255)
                else: dr.rectangle(box, fill=255)
        return self._mask(f)

    def lines(self, polylines, width):
        def f(dr, ss):
            for pts in polylines:
                dr.line([tuple(v * ss for v in self.px(x, y)) for x, y in pts], fill=255, width=max(1, int(width * self.ppu * ss)), joint='curve')
                for x, y in (pts[0], pts[-1]):
                    cx, cy = self.px(x, y); r = width * self.ppu * ss / 2
                    dr.ellipse([cx * ss - r, cy * ss - r, cx * ss + r, cy * ss + r], fill=255)
        return self._mask(f)

    # ---- paint -----------------------------------------------------------------------------------------------
    def noise(self, scale_px, amp):
        n = self.rng.standard_normal((self.H, self.W)).astype(np.float32)
        n = gaussian_filter(n, scale_px)
        n /= (n.std() + 1e-6)
        return n * amp

    def fill(self, color, mottle=0.035):
        self.img[:] = rgb(color)
        if mottle: self.img *= (1 + self.noise(self.d * 3, mottle))[..., None]

    def gradient(self, top, bottom, mottle=0.035):
        t = np.linspace(0, 1, self.H, dtype=np.float32)[:, None, None]
        self.img[:] = rgb(top) * (1 - t) + rgb(bottom) * t
        if mottle: self.img *= (1 + self.noise(self.d * 3, mottle))[..., None]

    def ink_on(self, mask, color, alpha=1.0):
        """Flat ink (printed detail, no paper layer effects): eyes, stitches, small marks."""
        a = np.clip(mask * alpha, 0, 1)[..., None]
        self.img = self.img * (1 - a) + rgb(color) * a

    def layer(self, mask, color, shadow=1.0, lip=1.0, shade_=1.0, depth=1.0, mottle=0.04, alpha=1.0, grad=None):
        """A cut-paper part laid on the print: soft warm shadow under it, its fill, a pale lip on the lit edges, a
        darker band on the edges away from the light (paperkit-2d appliquePart)."""
        d = self.d * depth
        M = np.clip(mask, 0, 1)
        if shadow > 0:
            S = gaussian_filter(_shift(M, -self.lx * d * 1.1 * shadow, -self.ly * d * 1.1 * shadow), d * 0.8 * shadow)
            S = np.clip(S * 0.42 * alpha, 0, 1)[..., None]
            self.img = self.img * (1 - S) + rgb('#3a1e0a') * S
        col = np.broadcast_to(rgb(color), self.img.shape).copy()
        if grad is not None:   # (top colour, bottom colour) over the part's own height
            ys = np.where(M.max(axis=1) > 0.5)[0]
            if len(ys):
                t = np.clip((np.arange(self.H) - ys[0]) / max(1, ys[-1] - ys[0]), 0, 1)[:, None, None].astype(np.float32)
                col = rgb(grad[0]) * (1 - t) + rgb(grad[1]) * t
                col = np.broadcast_to(col, self.img.shape).copy()
        if mottle: col *= (1 + self.noise(d * 2.5, mottle))[..., None]
        a = (M * alpha)[..., None]
        self.img = self.img * (1 - a) + col * a
        if shade_ > 0:
            w = d * 1.8 * shade_
            for k, al in ((1.0, 0.16), (0.45, 0.2)):
                band = np.clip(M - _shift(M, self.lx * w * k, self.ly * w * k), 0, 1)[..., None] * al * alpha
                self.img = self.img * (1 - band) + rgb('#2a1408') * band
        if lip > 0:
            w = d * 0.9 * lip
            band = np.clip(M - _shift(M, -self.lx * w, -self.ly * w), 0, 1)[..., None] * 0.5 * alpha
            self.img = self.img * (1 - band) + rgb('#fff1d2') * band

    def glow_on(self, mask, strength=1.0):
        self.glow = np.maximum(self.glow, np.clip(mask, 0, 1) * strength)

    # ---- finish: fibre, inner shade, printed cut edge ------------------------------------------------------------
    def finish(self, edge=0.035, folds=(), inner=0.22, fibre=0.55, core='#f3e3c2'):
        """edge: the pale lit-side highlight's widest, shape units (the dark line is ~0.45 of it). folds: segments
        [((x0, y0), (x1, y1))] that are folds, not cuts (no edge there)."""
        C = self.card
        mean = (self.img * C[..., None]).sum((0, 1)) / max(1, C.sum())
        # fibre: the stock's detail tiled at ~1 texel per print pixel (soft-light-ish multiply around 1)
        D = detail(); th, tw = D.shape
        reps = (int(math.ceil(self.H / th)), int(math.ceil(self.W / tw)))
        Dt = np.tile(D, reps)[:self.H, :self.W]
        self.img *= (1 + (Dt - 0.5) * fibre)[..., None]
        # inner shade: a soft warm darkening near the cut (the kit's innerShade)
        if inner > 0:
            dist = distance_transform_edt(C > 0.5) / max(1.0, self.d * 4)
            k = np.clip(1 - dist, 0, 1) ** 2 * inner
            self.img = self.img * (1 - k[..., None]) + rgb('#3c2412') * k[..., None]
        fold_mask = np.zeros_like(C)
        if folds:
            fm = self.lines([[a, b] for a, b in folds], edge * 3.0)
            fold_mask = np.clip(fm, 0, 1)
        if edge > 0:
            w = edge * self.ppu
            # pale lit-side highlight: the card minus itself shifted toward the light, width grows with facing
            hl = np.clip(C - _shift(C, -self.lx * w, -self.ly * w), 0, 1) * (1 - fold_mask)
            hl = gaussian_filter(hl, 0.6)
            pale = rgb(mix(hexs(mean), '#fff3d6', 0.78))
            a = (hl * 0.85)[..., None]
            self.img = self.img * (1 - a) + pale * a
            # dark warm-brown cut line right at the silhouette
            lw = max(1.3, w * 0.42)
            dist = distance_transform_edt(C > 0.5)
            line = np.clip(1.0 - (dist - lw * 0.5) / 1.0, 0, 1) * (C > 0.5) * (1 - fold_mask)
            dark = rgb(mix(shade(hexs(mean), -0.55), '#4a2812', 0.5))
            a = (line * 0.9)[..., None]
            self.img = self.img * (1 - a) + dark * a
        # outside the cut: bleed the side colour (mip-safe)
        side = rgb(side_color(hexs(mean), core))
        out = (1 - C)[..., None]
        self.img = self.img * (1 - out) + side * out
        self.mean = hexs(mean)
        return self

    def image(self):
        return np.clip(self.img, 0, 1)


def side_color(print_mean, core='#f3e3c2'):
    """The card's cut side: the stock's cream/ochre core, warmed by the print (never a pale sticker band: it is
    only 0.05 thick, and darkened so it reads as the shaded thickness)."""
    return mix(shade(print_mean, -0.3), core, 0.42)


class Atlas:
    """Shelf-packs prints into one square texture. add() returns a key; uv(key, x, y) maps shape units to UV
    (glTF/Blender convention: v up, image row 0 at the top -> v = 1 - row / size)."""

    def __init__(self, size=1024, gap=4):
        self.size, self.gap = size, gap
        self.items = {}
        self.swatches = {}

    def pack(self, prints, swatch_colors):
        # prints: {key: Print}; swatch_colors: [hex]
        S, g = self.size, self.gap
        order = sorted(prints.items(), key=lambda kv: -kv[1].H)
        x = y = 0; row_h = 0
        self.img = np.zeros((S, S, 3), np.float32) + rgb('#6b4a30')
        self.glow = np.zeros((S, S), np.float32)
        for key, P in order:
            if x + P.W > S:
                x = 0; y += row_h + g; row_h = 0
            if y + P.H > S:
                return False
            self.img[y:y + P.H, x:x + P.W] = P.image()
            self.glow[y:y + P.H, x:x + P.W] = P.glow
            self.items[key] = (P, x, y)
            x += P.W + g; row_h = max(row_h, P.H)
        # swatches (16 px squares) for card sides
        x = 0; y += row_h + g; sw = 16
        for c in swatch_colors:
            if c in self.swatches: continue
            if x + sw > S: x = 0; y += sw + g
            if y + sw > S: return False
            self.img[y:y + sw, x:x + sw] = rgb(c)
            self.swatches[c] = ((x + sw / 2) / S, 1 - (y + sw / 2) / S)
            x += sw + g
        self.used = y + sw
        return True

    def uv(self, key, X, Y, mirror=False):
        P, ox, oy = self.items[key]
        px, py = P.px(X, Y)
        if mirror:   # the print mirrored (for a back face that gets its own mirrored print)
            px = P.W - px
        return ((ox + px) / self.size, 1 - (oy + py) / self.size)

    def save(self, path, glow_path=None, glow_size=256):
        Image.fromarray((np.clip(self.img, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)
        if glow_path:
            g = Image.fromarray((np.clip(self.glow, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((glow_size, glow_size), Image.BILINEAR)
            g.convert('RGB').save(glow_path)
