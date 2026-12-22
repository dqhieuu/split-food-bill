"""Trading-card layers shared by many cards, after the quiet look of naval card games: soft foil, a thin metal border,
a translucent upright name plate at the lower left, a class medal at the upper left and the rank emblem at the lower
right.

The black and white picture sits between the background and the frame. The app writes the name on the plate.
"""
from typing import Any, Callable

import numpy as np
from PIL import Image, ImageDraw

from pen import H, INK, OUT, W, Pen, blur, dark, ell, hexc, light, load_font, noise2d, rot, rr, sp

PLATE = (40, 500, 130, 918)          # name plate, pixels on the working canvas
EMBLEM = (622, 862)                  # centre of the emblem
EMBLEM_SCALE = 0.74
MEDAL = (84, 88)                     # centre of the class medal
NAMES = {'C': 'COMMON', 'U': 'UNCOMMON', 'R': 'RARE', 'SR': 'SUPER RARE', 'SSR': 'SUPER SUPER RARE', 'UR': 'ULTRA RARE'}
# border metal, accent line, hairline
METAL = {'C': ('#4d5670', '#b9c8f2', '#f3f6ff'), 'U': ('#3f5f60', '#a5dcd6', '#f0fbf9'), 'R': ('#484c54', '#c9ced8', '#fbfcfe'),
         'SR': ('#554518', '#e3c65a', '#fff8da'), 'SSR': ('#6f5f78', '#f0cfe0', '#ffffff'), 'UR': ('#0e0f18', '#c9a04a', '#f3dc9a')}


def star(cx: float, cy: float, r: float, n: int = 5, inner: float = 0.5, turn: float = -90) -> np.ndarray:
    a = np.deg2rad(turn + np.arange(2 * n) * 180 / n)
    q = np.where(np.arange(2 * n) % 2, r * inner, r)
    return np.stack([cx + np.cos(a) * q, cy + np.sin(a) * q], 1)


def ngon(cx: float, cy: float, r: float, n: int, turn: float = 0) -> np.ndarray:
    a = np.deg2rad(turn + np.arange(n) * 360 / n)
    return np.stack([cx + np.cos(a) * r, cy + np.sin(a) * r], 1)


def label(p: Pen, s: str, x: float, y: float, size: float, colour: Any = '#ffffff') -> None:
    q = p._t((x, y))
    p.art.fill(p.art.text(s, q[0], q[1], size * p.s, 'rounded', stroke=max(3, int(6 * p.s))), INK)
    p.art.fill(p.art.text(s, q[0], q[1], size * p.s, 'rounded'), colour)


# ---------------------------------------------------------------- six emblems
def common(p: Pen, x: float, y: float) -> None:
    """a tin dog tag with a paw"""
    p.part(ell(x, y - 74, 17), '#b7b2aa')
    p.part(ell(x, y - 74, 7), INK, 0, 0)
    p.part(ell(x, y, 66), '#c9c3b8')
    m = p.part(ell(x, y, 52), '#e9e4da')
    p.mark([ell(x, y - 6, 30, 26)] + [ell(x + a, y + b, 11, 14) for a, b in ((-34, -26), (-13, -42), (13, -42), (34, -26))], '#cfc6b6', m)
    label(p, 'C', x, y + 6, 62)


def uncommon(p: Pen, x: float, y: float) -> None:
    """a bone laid over two leaves"""
    for s in (-1, 1):
        q = rot(sp([(0, 0), (26, -34), (14, -84), (0, -102), (-14, -84), (-26, -34)]), s * 42) + (x, y + 20)
        m = p.part(q, '#58b04a' if s < 0 else '#3d9444')
        p.mark(rot(rr(-3, -96, 3, 0, 2), s * 42) + (x, y + 20), '#bfe58a', m)
    p.part([rr(x - 48, y - 20, x + 48, y + 34, 16)] + [ell(x + a, y + b, 27) for a in (-54, 54) for b in (-14, 28)], '#f8fbe9')
    label(p, 'U', x, y + 8, 60, '#7ed957')


def rare(p: Pen, x: float, y: float) -> None:
    """a cut sapphire"""
    m = p.part(ngon(x, y, 78, 6, 30), '#2f86e0')
    c, o = ngon(x, y, 46, 6, 30), ngon(x, y, 78, 6, 30)
    for i, k in enumerate((0.0, 0.0, 0.15, 0.55, 0.75, 0.35)):
        j = (i + 1) % 6
        p.mark(np.array([o[i], o[j], c[j], c[i]]), light('#2f86e0', k) if k else dark('#2f86e0', 0.3), m)
        p.stroke([o[i], c[i]], 3, INK, smooth=False)
    p.part(c, '#5fb4ff', 0.2, 0.5)
    label(p, 'R', x, y + 2, 60)


def super_rare(p: Pen, x: float, y: float) -> None:
    """a shooting star with an unimpressed face behind the letters"""
    for k, c in ((0, '#ff8ad4'), (1, '#8ad8ff'), (2, '#fff08a')):
        p.part(sp([(x - 8 + k * 14, y - 30 + k * 6), (x - 62 + k * 16, y - 104 + k * 12), (x + 4 + k * 14, y - 44 + k * 6)], 6), c)
    p.part(star(x, y, 92, 5, 0.58), '#a24bf0')
    p.part(star(x, y, 66, 5, 0.6), '#d49bff', 0.2, 0.5)
    label(p, 'SR', x, y + 4, 54)


def super_super_rare(p: Pen, x: float, y: float) -> None:
    """a crowned sun"""
    p.part(star(x, y, 96, 14, 0.74), '#ff9d1e')
    p.part(ell(x, y, 66), '#ffd23f')
    p.part(ell(x, y, 53), '#fff0a8', 0.2, 0.4)
    p.part(np.array([(x - 46, y - 52), (x - 56, y - 104), (x - 24, y - 80), (x, y - 118), (x + 24, y - 80), (x + 56, y - 104), (x + 46, y - 52)]), '#ffc01f')
    for a, c in ((-28, '#e8475b'), (0, '#3fb6e8'), (28, '#e8475b')):
        p.part(ell(x + a, y - 64, 7), c)
    label(p, 'SSR', x, y + 8, 46, '#ffe45e')


def ultra_rare(p: Pen, x: float, y: float) -> None:
    """the burning eye at the end of the world"""
    for k, c in ((1.0, '#ff3d4f'), (0.8, '#ff9f2e'), (0.6, '#ffe35e')):
        pts = []
        for i in range(12):
            a = np.deg2rad(-90 + i * 30)
            r = (112 if i % 2 == 0 else 66) * k
            pts.append((x + np.cos(a) * r, y + np.sin(a) * r - (16 * k if i in (0, 1, 11) else 0)))
        p.part(sp(pts, 5), c, 0.3, 0.2)
    p.part(ell(x, y, 58), '#17101f')
    for r, c in ((50, '#9a7bf0'), (43, '#55c7f0'), (36, '#7be08a')):
        p.stroke(np.vstack([ell(x, y, r), ell(x, y, r)[:2]]), 4, c, smooth=False)
    label(p, 'UR', x, y + 4, 60, '#ffffff')


EMBLEMS: dict[str, Callable[[Pen, float, float], None]] = {'C': common, 'U': uncommon, 'R': rare, 'SR': super_rare, 'SSR': super_super_rare, 'UR': ultra_rare}


# ---------------------------------------------------------------- six backgrounds
def honeycomb(size: float) -> tuple[np.ndarray, np.ndarray]:
    """for every pixel: a random number shared by its hexagonal cell, and its distance to the cell border"""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    w, h = size * np.sqrt(3), size * 3
    best, cell = np.full((H, W), 1e9, np.float32), np.zeros((H, W), np.float32)
    second = best.copy()
    for ox, oy, k in ((0, 0, 0), (w / 2, h / 2, 1)):
        for dx in (0, 1):
            for dy in (0, 1):
                i, j = np.floor((xx - ox) / w) + dx, np.floor((yy - oy) / h) + dy
                d = np.hypot(xx - ox - i * w, yy - oy - j * h)
                key = np.modf(np.abs(np.sin(i * 127.1 + j * 311.7 + k * 74.7)) * 43758.55)[0]
                near = d < best
                second = np.where(near, best, np.minimum(second, d))
                cell, best = np.where(near, key, cell), np.where(near, d, best)
    return cell.astype(np.float32), (second - best) / 2


def ramp(t: np.ndarray, stops: tuple) -> np.ndarray:
    c = np.array([hexc(x) for x in stops], np.float32)
    t = np.clip(t, 0, 0.9999) * (len(stops) - 1)
    i = t.astype(int)
    return c[i] * (1 - (t - i)[..., None]) + c[i + 1] * (t - i)[..., None]


def gear(x: float, y: float, r: float, teeth: int) -> np.ndarray:
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d, a = np.hypot(xx - x, yy - y), np.arctan2(yy - y, xx - x)
    edge = r * (1 + 0.07 * np.sign(np.sin(a * teeth)))
    ring = (d < edge) & (d > r * 0.72) | (d < r * 0.6) & (d > r * 0.46) | (d < r * 0.3)
    return blur(ring.astype(np.float32), 1.2)


def background(rank: str) -> Image.Image:
    """soft honeycomb foil: tinted C and U, brushed metal R and SR, pale watercolour SSR, black and gold lacquer UR"""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cell, edge = honeycomb(43)
    diag, slow = (xx / W + yy / H) / 2, noise2d(H, W, 260, 3, 7)
    wash = noise2d(H, W, 120, 4, 21)
    lift = np.where(cell > 0.88, -0.2, np.where(cell < 0.16, 0.16, (0.5 - cell) * 0.12))
    veil = 0.3                                       # how much white calms the foil down
    if rank in ('C', 'U'):
        stops = {'C': ('#ffffff', '#c6d2f6', '#93a9e6', '#8ba3e6', '#c4d0f5', '#f6f8ff'), 'U': ('#ffffff', '#bfe9e4', '#82cfcc', '#76c8c6', '#b9e7e2', '#f3fbfa')}[rank]
        rgb = ramp(diag * 0.8 + slow * 0.35 - 0.04, stops) + (lift * 0.4)[..., None] * np.array([1.0, 0.8, 0.5], np.float32)
        veil = 0.12
    elif rank in ('R', 'SR'):
        band = 0.5 + 0.5 * np.sin((xx * 0.55 + yy) / 92 + slow * 3)
        stops = {'R': ('#5d626c', '#989eaa', '#cfd4dc', '#f8fafc'), 'SR': ('#7a6010', '#bd9c28', '#e6cf62', '#fff6c8')}[rank]
        rgb = ramp(0.12 + band * 0.74 + lift * 0.45, stops)
        veil = 0.14
    elif rank == 'SSR':
        rgb = ramp(diag * 0.9 + (wash - 0.5) * 0.75 + 0.05, ('#f7c9d8', '#fbe3dc', '#fdf5dc', '#d5eeda', '#cfe6f2', '#e2d6f3', '#f7d3e6'))
        rgb = rgb + (lift * 0.28)[..., None]
        for x, y, r, n in ((60, 250, 250, 26), (W - 10, H - 260, 280, 30)):
            rgb = rgb + 0.1 * gear(x, y, r, n)[..., None]
        veil = 0.06
    else:
        rgb = ramp(diag * 0.7 + (wash - 0.5) * 0.6 + 0.12, ('#0b0c16', '#171830', '#241c3a', '#14223a', '#0b0c16'))
        ang = np.arctan2(yy - 480, xx - W / 2)
        fan = np.clip(np.sin(ang * 18), 0, 1) ** 6 * np.clip(np.hypot(xx - W / 2, yy - 480) / 520, 0, 1)
        rgb = rgb + (fan * 0.2)[..., None] * hexc('#e8c069')
        dust = np.clip(wash * 1.5 - 0.78, 0, 1) * (np.random.default_rng(3).random((H, W)) > 0.72)
        rgb = rgb + blur(dust.astype(np.float32), 0.8)[..., None] * hexc('#ffd98a') * 1.1
        rgb = rgb + (np.where(cell > 0.86, 0.1, 0) + np.where(cell < 0.1, 0.05, 0))[..., None] * hexc('#e8c069')
        veil = 0.0
    line = np.clip(1 - edge / 1.4, 0, 1)[..., None] * (0.3 if rank != 'UR' else 0.34)
    rgb = np.clip(rgb, 0, 1) * (1 - veil) + veil
    rgb = rgb * (1 - line) + (hexc('#c9a04a') if rank == 'UR' else 1.0) * line
    weave = 1 - 0.035 * ((xx % 4 < 2) ^ (yy % 4 < 2))        # canvas tooth
    p = Pen()
    p.art.rgb, p.art.a = np.clip(rgb * weave[..., None], 0, 1).astype(np.float32), np.ones((H, W), np.float32)
    gold = '#d9b25c' if rank == 'UR' else '#ffffff'
    p.art.fill(upright(NAMES[rank], 62, W - 70, 62), gold, 0.42 if rank == 'UR' else 0.55)
    for x, y, w in ((500, 560, 330), (150, 250, 300), (420, 800, 380)):
        mist(p, x, y, w, gold, 0.4 if rank == 'UR' else 0.6)
    if rank in ('SSR', 'UR'):
        rng = np.random.default_rng(9)
        for _ in range(16):
            x, y, r = rng.uniform(60, W - 60), rng.uniform(60, H - 160), rng.uniform(5, 13)
            p.art.fill(p.mask(star(x, y, r, 4, 0.16)), '#ffe9b0' if rank == 'UR' else '#ffffff', 0.9)
    return export(p)


def upright(s: str, size: int, x: float, y: float) -> np.ndarray:
    """faint lettering running down the right edge, as a mask"""
    side = Image.new('L', (H, 2 * size), 0)
    ImageDraw.Draw(side).text((0, size), s, font=load_font('serif', size), fill=255, anchor='lm')
    turned = np.asarray(side.rotate(-90, expand=True), np.float32) / 255
    out = np.zeros((H, W), np.float32)
    x0, y0 = int(x - turned.shape[1] / 2), int(y)
    h, w = min(turned.shape[0], H - y0), min(turned.shape[1], W - x0)
    out[y0:y0 + h, x0:x0 + w] = turned[:h, :w]
    return out


def mist(p: Pen, x: float, y: float, w: float, colour: Any, alpha: float) -> None:
    """drifting bands drawn as thin nested lines"""
    for dx, dy, k in ((0, 0, 1.0), (w * 0.24, 40, 0.72), (-w * 0.2, 74, 0.6)):
        for i in range(3):
            q = rr(x + dx - w * k / 2 + i * 9, y + dy - 18 + i * 6, x + dx + w * k / 2 - i * 9, y + dy + 18 - i * 6, 18)
            p.stroke(np.vstack([q, q[:2]]), 2.2, colour, alpha=alpha, smooth=False)


# ---------------------------------------------------------------- frame
def frame(rank: str) -> Image.Image:
    p = Pen()
    metal, accent, hair = METAL[rank]
    def ring(a: float, b: float, colour: Any, alpha: float = 1.0) -> None:
        p.art.fill(p.mask(rr(a, a, W - a, H - a, max(4, 26 - a))) * (1 - p.mask(rr(b, b, W - b, H - b, max(3, 26 - b)))), colour, alpha)
    ring(0, 20, metal), ring(6, 9, accent), ring(20, 24, hair), ring(24, 26, metal, 0.7)
    for x, y, sx, sy in ((0, 0, 1, 1), (W, 0, -1, 1), (0, H, 1, -1), (W, H, -1, -1)):      # stepped corners
        q = np.array([(0, 0), (120, 0), (106, 20), (44, 20), (20, 44), (20, 106), (0, 120)], float) * (sx, sy) + (x, y)
        p.art.fill(p.mask(q), accent)
        p.art.fill(p.mask(q * 1.0 + (sx * -5, sy * -5)), metal)
    x0, y0, x1, y1 = PLATE
    q = np.array([(x0, y0 + 22), (x0 + 22, y0), (x1, y0), (x1, y1 - 22), (x1 - 22, y1), (x0, y1)], float)
    p.art.fill(p.mask(q), '#0b0b12' if rank == 'UR' else '#24262c', 0.78)
    for d, w, al in ((0, 3, 1.0), (7, 1.6, 0.6)):
        c = q.mean(0)
        r = c + (q - c) * ((x1 - x0 - 2 * d) / (x1 - x0), (y1 - y0 - 2 * d) / (y1 - y0))
        p.stroke(np.vstack([r, r[:2]]), w, accent, alpha=al, smooth=False)
    ex, ey = EMBLEM
    with p.on(EMBLEM_SCALE, ex, ey):
        EMBLEMS[rank](p, 0, 0)
    m = p.mask(rr(0, 0, W, H, 26))
    p.art.a *= m
    p.art.rgb *= m[..., None]
    return export(p)


def medal(kind: str) -> Image.Image:
    """class medal: a paw for dogs, a bone for food"""
    p = Pen()
    x, y = MEDAL
    p.art.fill(p.mask(ngon(x, y, 56, 24)), '#8d929b')
    p.art.fill(p.mask(ell(x, y, 50)), '#eceef1')
    p.art.fill(p.mask(ell(x, y, 44)), '#33363d')
    if kind == 'dog':
        q = [ell(x, y + 11, 19, 16)] + [ell(x + a, y + b, 7.4, 9.6, r) for a, b, r in ((-23, -5, -24), (-9, -19, -8), (9, -19, 8), (23, -5, 24))]
    else:
        q = [rot(z, -32, x, y) for z in [rr(x - 20, y - 8, x + 20, y + 8, 2)] + [ell(x + a, y + b, 11) for a in (-23, 23) for b in (-9, 9)]]
    p.art.fill(p.mask(q), '#ffffff')
    return export(p)


def glitter(seed: int) -> Image.Image:
    """loose four-pointed stars for the foil printing; the app cross-fades two of these sheets"""
    p, rng = Pen(), np.random.default_rng(seed)
    for _ in range(34):
        x, y, r = rng.uniform(40, W - 40), rng.uniform(40, H - 40), 6 + 34 * rng.random() ** 3
        p.glow(x, y, r * 0.8, '#ffffff', 0.7)
        p.art.fill(p.mask(star(x, y, r, 4, 0.13)), '#ffffff')
    return export(p)


def emblem(rank: str) -> Image.Image:
    """the rank badge on its own, for tables and headings"""
    p = Pen()
    EMBLEMS[rank](p, 360, 480)
    return export(p).crop((112, 172, 248, 308))


def back() -> Image.Image:
    """the face-down side"""
    p = Pen()
    p.part(rr(3, 3, W - 3, H - 3, 38), '#fbf3df', 0, 0)
    m = p.part(rr(34, 34, W - 34, H - 34, 22), '#315e47', 0, 0)
    for i in range(18):                              # rays
        t = np.deg2rad([i * 20, i * 20 + 10])
        p.mark(np.array([(W / 2, H / 2), (W / 2 + 900 * np.cos(t[0]), H / 2 + 900 * np.sin(t[0])), (W / 2 + 900 * np.cos(t[1]), H / 2 + 900 * np.sin(t[1]))]), '#3f7a5b', m)
    p.part(ell(W / 2, H / 2, 206), '#fbf3df')
    p.part(ell(W / 2, H / 2, 178), '#f2c14e', 0.2, 0.3)
    p.part([ell(W / 2, H / 2 + 46, 84, 70)] + [ell(W / 2 + a, H / 2 + b, 31, 42, r) for a, b, r in ((-98, -22, -24), (-38, -84, -8), (38, -84, 8), (98, -22, 24))], '#ffffff')
    for s in (-1, 1):                                # the paw is looking at you
        p.part(ell(W / 2 + s * 30, H / 2 + 36, 8, 13), INK, 0, 0, False)
    p.stroke([(W / 2 - 20, H / 2 + 66), (W / 2 - 9, H / 2 + 74), (W / 2, H / 2 + 66), (W / 2 + 9, H / 2 + 74), (W / 2 + 20, H / 2 + 66)], 5)
    return export(p)


def export(p: Pen) -> Image.Image:
    a = p.art.a[..., None]
    out = np.dstack([np.where(a > 0, p.art.rgb / np.maximum(a, 1e-4), 0), a])
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').resize(OUT, Image.LANCZOS)
