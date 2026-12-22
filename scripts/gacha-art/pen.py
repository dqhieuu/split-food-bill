"""Shared brushes for the gacha cards: deadpan, absurd, thick-lined creatures in flat colour, all by the same hand.

Built on the claude-drawing skill (numpy + Pillow, no image model): its `Art` sheets, noise and spline helpers.
Consistency comes from here: one heavy, slightly shaky black ink line and flat colour with no shading at all. A drawing has its own units; `fit` places it on the card without changing the line.
"""
import os
import sys
from contextlib import contextmanager
from typing import Any, Callable, Iterator

import numpy as np

SKILL = os.environ.get('CLAUDE_DRAWING_SKILL', os.path.expanduser('~/.claude/skills/claude-drawing'))
sys.path.insert(0, os.path.join(SKILL, 'lib'))
from core import blur, load_font, noise2d, shift, smoothstep  # noqa: E402
from sticker import Art, hexc  # noqa: E402

W, H = 720, 960     # working canvas, exported at half size
OUT = (360, 480)
INK = '#17120f'
LINE = 6.0          # outline in canvas pixels


def mix(a, b, t):
    a, b = hexc(a) if isinstance(a, str) else a, hexc(b) if isinstance(b, str) else b
    return a * (1 - t) + b * t


def dark(c, t=0.2):
    return mix(c, '#3b1f2b', t)


def light(c, t=0.3):
    return mix(c, '#fff6e2', t)


# ---------------------------------------------------------------- geometry (all shapes are closed polygons)
def ell(cx, cy, rx, ry=None, rot=0.0, n=56):
    ry = rx if ry is None else ry
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    r = np.deg2rad(rot)
    x, y = np.cos(t) * rx, np.sin(t) * ry
    return np.stack([cx + x * np.cos(r) - y * np.sin(r), cy + x * np.sin(r) + y * np.cos(r)], 1)


def _catmull(a, b, c, d, t):
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)


def sp(pts, per=10):
    """closed smooth outline through pts"""
    P = np.asarray(pts, float)
    t = np.linspace(0, 1, per, endpoint=False)[None, :, None]
    ring = [np.roll(P, k, 0)[:, None, :] for k in (1, 0, -1, -2)]
    return _catmull(*ring, t).reshape(-1, 2)


def curve(pts, per=12):
    """open smooth line through pts"""
    P = np.asarray(pts, float)
    if len(P) < 3:
        return P
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    t = np.linspace(0, 1, per, endpoint=False)[:, None]
    return np.vstack([_catmull(*P[i - 1:i + 3], t) for i in range(1, len(P) - 2)] + [P[-2][None]])


def rr(x0, y0, x1, y1, r, n=8):
    r = min(r, (x1 - x0) / 2, (y1 - y0) / 2)
    out = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        t = np.deg2rad(np.linspace(a0, a0 + 90, n))
        out.append(np.stack([cx + np.cos(t) * r, cy + np.sin(t) * r], 1))
    return np.vstack(out)


def ribbon(pts, w, smooth=True):
    """thick line as a polygon with round ends; w = number or list of widths along the line"""
    P = curve(pts) if smooth else np.asarray(pts, float)
    w = np.atleast_1d(w)
    W = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(w)) if len(w) > 1 else [0], w) / 2
    d = np.gradient(P, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    nrm = np.stack([-d[:, 1], d[:, 0]], 1)
    t = np.linspace(0, np.pi, 9)[1:-1, None]
    cap1 = P[-1] + W[-1] * (nrm[-1] * np.cos(t) + d[-1] * np.sin(t))
    cap0 = P[0] + W[0] * (-nrm[0] * np.cos(t) - d[0] * np.sin(t))
    return np.vstack([P + nrm * W[:, None], cap1, (P - nrm * W[:, None])[::-1], cap0])


def rot(pts, deg, cx=0.0, cy=0.0):
    r = np.deg2rad(deg)
    p = np.asarray(pts, float) - (cx, cy)
    return np.stack([p[:, 0] * np.cos(r) - p[:, 1] * np.sin(r) + cx, p[:, 0] * np.sin(r) + p[:, 1] * np.cos(r) + cy], 1)


def move(pts, dx=0.0, dy=0.0, sx=1.0, sy=None):
    return np.asarray(pts, float) * (sx, sx if sy is None else sy) + (dx, dy)


def flip(pts, cx=0.0):
    p = np.array(pts, float)
    p[:, 0] = 2 * cx - p[:, 0]
    return p[::-1]


def _walk(poly, step):
    P = np.vstack([poly, poly[:1]])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    s = np.linspace(0, L[-1], max(5, int(round(L[-1] / step))), endpoint=False)
    Q = np.stack([np.interp(s, L, P[:, 0]), np.interp(s, L, P[:, 1])], 1)
    d = np.roll(Q, -1, 0) - np.roll(Q, 1, 0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    area = np.sum(P[:-1, 0] * P[1:, 1] - P[1:, 0] * P[:-1, 1])
    return Q, np.stack([d[:, 1], -d[:, 0]], 1) * (1 if area > 0 else -1)


def tuft(poly, amp=10, step=22, seed=0, lean=0.5):
    """fur edge: swept, leaf-shaped locks of uneven length, leaning down with gravity"""
    rng = np.random.default_rng(seed)
    Q, nrm = _walk(poly, step * 1.35)
    R = np.roll(Q, -1, 0)
    along = R - Q
    down = np.sign(along[:, 1:] + 1e-6)              # every lock points downhill
    h = (amp * rng.uniform(0.65, 1.2, len(Q)))[:, None]
    mid = (Q + R) / 2
    out = []
    for t, k in ((0.0, 0.0), (0.24, 0.42), (0.52, 0.72), (0.84, 1.0), (0.9, 0.5)):
        q = mid + along * (t - 0.5) * down + nrm * h * k
        q[:, 1] += (h * lean * k)[:, 0]
        out.append(q)
    locks = np.stack(out, 1)
    flipped = down[:, 0] < 0                         # keep the outline running one way round
    locks[flipped] = locks[flipped][:, ::-1]
    return locks.reshape(-1, 2)


def curls(poly, r=15, seed=0):
    """curly coat: a string of round curls along the edge, plus the filled middle"""
    rng = np.random.default_rng(seed)
    Q, _ = _walk(poly, r * 1.25)
    return [poly] + [ell(x, y, r * rng.uniform(0.85, 1.15), n=20) for x, y in Q]


# ---------------------------------------------------------------- pen
def wobble(q: np.ndarray) -> np.ndarray:
    """the shaky hand: one slow distortion of the whole page, so neighbouring shapes still fit together"""
    x, y = q[:, 0], q[:, 1]
    return np.stack([x + 1.7 * np.sin(y / 19 + 1.3) + 0.9 * np.sin(y / 7.3 + x / 31),
                     y + 1.7 * np.sin(x / 21 + 0.4) + 0.9 * np.sin(x / 8.1 + y / 37)], 1)


class Sheet(Art):
    """a transparent sheet that only touches the pixels a mask covers"""

    def _pil(self, fn: Callable, ss: int = 1) -> np.ndarray:
        return super()._pil(fn, 1)

    def _over(self, m: np.ndarray, col: np.ndarray, clip: bool) -> None:
        m = np.clip(m, 0, 1)
        ys, xs = np.flatnonzero(m.any(1)), np.flatnonzero(m.any(0))
        if not len(ys):
            return
        box = np.s_[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
        m, a = m[box], self.a[box]
        col = col[box] if col.ndim == 3 else col
        self.rgb[box] = self.rgb[box] * (1 - m[..., None]) + col * (m * a if clip else m)[..., None]
        if not clip:
            self.a[box] = a * (1 - m) + m


class Pen:
    def __init__(self, seed: int = 0) -> None:
        self.art, self.seed = Sheet(W, H, seed), seed
        self.s, self.o = 1.0, np.zeros(2)
        self.log: list[np.ndarray] | None = None     # polygons in drawing units while measuring

    # ---- placing
    def _t(self, p: Any) -> np.ndarray:
        return np.asarray(p, float) * self.s + self.o

    def measure(self, draw: Callable[['Pen'], Any]) -> list[np.ndarray]:
        """run a drawing without painting and return its outlines"""
        probe = Pen(self.seed)
        probe.art, probe.log = Sheet(24, 32), []
        probe.s = 0.001
        draw(probe)
        return probe.log

    def fit(self, polys: list[np.ndarray], cx: float, ground: float, w: float, h: float, base: float | None = None) -> None:
        """scale a drawing into w x h with its lowest point (or `base`) standing on `ground`"""
        P = np.vstack(polys)
        lo, hi = P.min(0), P.max(0)
        self.s = min(w / (hi[0] - lo[0]), h / (hi[1] - lo[1]))
        self.o = np.array([cx - (lo[0] + hi[0]) / 2 * self.s, ground - (hi[1] if base is None else base) * self.s])

    @contextmanager
    def on(self, s: float = 1.0, ox: float = 0.0, oy: float = 0.0) -> Iterator[None]:
        """temporarily draw in other units; the default is plain canvas pixels"""
        keep = self.s, self.o
        self.s, self.o = s, np.array([ox, oy], float)
        try:
            yield
        finally:
            self.s, self.o = keep

    @contextmanager
    def layer(self) -> Iterator[Sheet]:
        """collect strokes on their own sheet; hand it to `put` afterwards"""
        keep, self.art = self.art, Sheet(self.art.w, self.art.h, self.seed)
        try:
            yield self.art
        finally:
            self.art = keep

    def put(self, sheet: Sheet, alpha: float = 1.0) -> None:
        self.art.rgb = self.art.rgb * (1 - sheet.a[..., None] * alpha) + sheet.rgb * alpha
        self.art.a = self.art.a * (1 - sheet.a * alpha) + sheet.a * alpha

    # ---- painting
    def mask(self, polys: Any, grow: float = 0.0) -> np.ndarray:
        polys = polys if isinstance(polys, list) else [polys]

        def paint(d: Any, k: int) -> None:
            for p in polys:
                q = [tuple(v) for v in wobble(self._t(p))]
                d.polygon(q, fill=255)
                if grow > 0:
                    d.line(q + q[:2], fill=255, width=max(1, int(round(2 * grow))), joint='curve')
        return self.art._pil(paint)

    def part(self, polys: Any, colour: Any, shade: float = 0.5, glow: float = 0.4, line: bool = True, to: Any = None) -> np.ndarray:
        """an inked shape: flat colour (or top-to-bottom gradient)"""
        polys = polys if isinstance(polys, list) else [polys]
        if self.log is not None:
            self.log += polys
            return self.art.a
        m = self.mask(polys)
        if line:
            self.art.fill(self.mask(polys, LINE), INK)
        if to is None:
            self.art.fill(m, colour)
        else:
            y = self._t(np.vstack(polys))[:, 1]
            self.art.gradient(m, colour, to, (0, y.min()), (0, y.max()))
        self.model(m, shade, glow)
        return m

    def model(self, m: np.ndarray, shade: float = 0.5, glow: float = 0.4) -> None:
        """flat colour is the style: only big, deliberately dark forms get a hint of shade along the bottom"""
        if shade > 0.55:
            self.art.fill(np.clip(m - shift(m, 0, -9), 0, 1), INK, 0.16, clip=True)

    def mark(self, polys: Any, colour: Any, clip: np.ndarray, alpha: float = 1.0, soft: float = 0.0) -> None:
        """a marking painted inside `clip` (coat patches, sauce, icing); edges are always hard, `soft` is accepted and ignored"""
        if self.log is None:
            self.art.fill(self.mask(polys) * clip, colour, alpha, clip=True)

    def stroke(self, pts: Any, w: Any = 3.0, colour: Any = INK, clip: np.ndarray | None = None, alpha: float = 1.0,
               smooth: bool = True) -> None:
        """a line whose width is in canvas pixels, whatever the scale of the drawing"""
        if self.log is not None:
            return
        m = self.mask(ribbon(pts, np.asarray(w, float) / self.s, smooth))
        self.art.fill(m if clip is None else m * clip, colour, alpha)

    def glow(self, x: float, y: float, r: float, colour: Any, alpha: float = 0.8) -> None:
        if self.log is not None:
            return
        cx, cy = self._t((x, y))
        d = np.hypot(self.art.XX - cx, self.art.YY - cy) / (r * self.s)
        self.art.fill(np.clip(1 - d, 0, 1) ** 2, colour, alpha)
