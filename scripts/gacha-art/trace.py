"""Tracing kit: reference photos redrawn by hand as black line on white, deadpan face included.

Every card is a function `card(t)` that draws on a 0..100 grid laid over its reference picture. White shapes hide what
is behind them, so things are drawn back to front. The coloured foil and border behind and around come from frames.py.

The same functions also paint the rare colour printing. White shapes then take their colour from `coats/<card>.png`, a
six-colour map of the reference photo on the same grid; `dip` names a colour by hand where there is no photo or where
the photo is wrong. In the black and white printing `dip` does nothing.
"""
from pathlib import Path
from typing import Any, Callable, Sequence

import numpy as np
from PIL import Image

from pen import INK, Pen, blur, curls, ell, ribbon, rr, sp

WHITE = '#ffffff'
Pts = Sequence[tuple[float, float]]
RIM = 13                             # white cut-out border, pixels
BOX = (388, 872, 574, 730)           # centre x, lowest point, max width, max height on the card


COATS = Path(__file__).resolve().parent / 'coats'
COAT_MARGIN, COAT_SCALE = 20, 2      # the maps cover -20..120 on the grid, two pixels per unit
WHOLE = 700                          # shapes above this many square units show the markings, smaller ones one colour


class Tracer:
    def __init__(self, p: Pen, colour: bool = False, card: str = '') -> None:
        self.p, self.colour = p, colour
        self.paint: str | None = None                # hand-picked colour for white shapes
        self.ink: str | None = None                  # and for black ones
        self.coat = None
        if colour and (COATS / f'{card}.png').exists():
            self.coat = np.asarray(Image.open(COATS / f'{card}.png').convert('RGB'), np.float32) / 255

    def dip(self, paint: str | None = None, ink: str | None = None) -> None:
        """pick colours for the shapes that follow; None goes back to the photo (white) and to black (ink)"""
        self.paint, self.ink = paint, ink

    def _colour(self, poly: np.ndarray, colour: Any) -> Any:
        if not self.colour or self.p.log is not None:
            return colour
        if colour == INK:
            return self.ink or INK
        if colour != WHITE:
            return colour
        if self.paint:
            return self.paint
        if self.coat is None:
            return colour
        p = self.p
        u = (np.stack([p.art.XX - p.o[0], p.art.YY - p.o[1]], -1) / p.s + COAT_MARGIN) * COAT_SCALE
        i = np.clip(u.astype(int), 0, np.array(self.coat.shape[1::-1]) - 1)
        photo = self.coat[i[..., 1], i[..., 0]]
        lum = photo.mean(-1, keepdims=True)
        photo = np.where(lum < 0.36, photo + (0.36 - lum), photo)        # ink lines must stay readable
        m = p.mask(poly) > 0.5
        if m.sum() > WHOLE * p.s ** 2:
            return photo
        shades, counts = np.unique(np.round(photo[m], 3), axis=0, return_counts=True)
        return shades[counts.argmax()] if len(shades) else colour

    def w(self, pts: Pts, smooth: bool = True, colour: Any = WHITE) -> np.ndarray:
        """white shape with an ink outline"""
        poly = sp(pts, 8) if smooth else np.asarray(pts, float)
        return self.p.part(poly, self._colour(poly, colour), 0, 0)

    def k(self, pts: Pts, smooth: bool = True) -> np.ndarray:
        """solid black shape"""
        return self.w(pts, smooth, INK)

    def fluff(self, pts: Pts, r: float = 5, seed: int = 1) -> np.ndarray:
        """white shape with a curly edge"""
        return self.p.part(curls(sp(pts, 8), r, seed), self._colour(sp(pts, 8), WHITE), 0, 0)

    def l(self, pts: Pts, width: float = 6, colour: Any = INK, clip: np.ndarray | None = None) -> None:  # noqa: E743
        """a pen line, width in canvas pixels"""
        if self.p.log is not None:
            self.p.log.append(np.asarray(pts, float))
            return
        self.p.stroke(pts, width, colour, clip)

    def o(self, x: float, y: float, rx: float, ry: float | None = None, colour: Any = WHITE, turn: float = 0) -> np.ndarray:
        """outlined ellipse; mostly eyes, so it stays white unless a colour was picked"""
        if self.colour:
            colour = (self.ink if colour == INK else self.paint) or colour
        return self.p.part(ell(x, y, rx, ry, turn), colour, 0, 0)

    def fill(self, polys: Any, colour: Any = WHITE) -> np.ndarray:
        """ready-made polygons as one outlined shape"""
        if self.colour:
            colour = (self.ink if colour == INK else self.paint) or colour
        return self.p.part(polys, colour, 0, 0)

    def ring(self, x: float, y: float, rx: float, ry: float | None = None, width: float = 6) -> None:
        e = ell(x, y, rx, ry)
        self.l(np.vstack([e, e[:2]]), width)

    def box(self, x0: float, y0: float, x1: float, y1: float, r: float = 0, colour: Any = WHITE) -> np.ndarray:
        if self.colour:
            colour = (self.ink if colour == INK else self.paint) or colour
        return self.p.part(rr(x0, y0, x1, y1, max(r, 0.01)), colour, 0, 0)

    def dot(self, x: float, y: float, r: float = 1.6, ry: float | None = None, colour: Any = INK) -> None:
        if self.p.log is None:
            self.p.art.fill(self.p.mask(ell(x, y, r, ry or r * 1.3)), colour)

    def e(self, x: float, y: float, r: float) -> None:
        """round black eye with one glint"""
        self.dot(x, y, r, r * 1.15)
        self.dot(x - r * 0.3, y - r * 0.4, r * 0.32, r * 0.34, WHITE)

    def shut(self, x: float, y: float, r: float = 5, up: float = 1.6) -> None:
        """a squint: the resting face of this whole collection"""
        self.l([(x - r, y + up * 0.5), (x, y - up * 0.5), (x + r, y + up * 0.5)], 9)

    def heart(self, x: float, y: float, s: float, colour: Any = INK) -> None:
        self.w([(x, y + s), (x - s * 0.95, y + s * 0.05), (x - s * 0.72, y - s * 0.75), (x, y - s * 0.35), (x + s * 0.72, y - s * 0.75), (x + s * 0.95, y + s * 0.05)], True, '#ee4b62' if self.colour and colour == INK else colour)

    def drop(self, x: float, y: float, s: float) -> None:
        self.w([(x, y - s), (x + s * 0.55, y + s * 0.3), (x, y + s), (x - s * 0.55, y + s * 0.3)], True, '#8fd4f7' if self.colour else WHITE)

    def bow(self, x: float, y: float, s: float) -> None:
        self.ink = '#f0689a'
        for d in (-1, 1):
            self.k([(x, y), (x + d * s, y - s * 0.7), (x + d * s * 1.1, y + s * 0.6)])
        self.o(x, y, s * 0.3)
        self.ink = None

    def text(self, s: str, x: float, y: float, size: float) -> None:
        """small handwriting; size in canvas pixels"""
        if self.p.log is None:
            q = self.p._t((x, y))
            self.p.art.fill(self.p.art.text(s, q[0], q[1], size, 'hand'), INK)

    def tube(self, pts: Pts, width: Any, colour: Any = WHITE) -> np.ndarray:
        """limb, stick or barrel along a line; width in grid units"""
        poly = ribbon(pts, width)
        return self.p.part(poly, self._colour(poly, colour), 0, 0)

    # ---- the sitting dog that half of the collection is built on, looking left
    def sit(self, tears: bool = False) -> None:
        self.w([(14, 14), (20, 5), (30, 3.5), (44, 3.5), (52, 11), (58, 23), (70, 33), (78, 50), (74, 62), (68, 76), (62, 84), (52, 88), (50, 97), (42, 97), (43, 87), (28, 87),
                (20, 89), (14, 96), (5, 96), (2, 92), (5, 88), (14, 86), (18, 81), (7, 82), (3, 79), (7, 76), (16, 75), (18, 70), (17, 60), (18, 46), (18, 34), (10, 30), (7, 25), (12, 20)])
        self.face(0, -2, 0.94)
        self.l([(21, 87), (29, 74), (33, 62)])
        self.l([(45, 86), (45, 72), (50, 61)])
        if tears:
            self.drop(29, 28, 6)

    def face(self, dx: float = 0, dy: float = 0, k: float = 1) -> None:
        """nose, smirk, squint and one round ear, looking left"""
        def f(q: Pts) -> list[tuple[float, float]]:
            return [(x * k + dx, y * k + dy) for x, y in q]
        self.k(f([(7, 29), (9, 26), (13, 26), (14, 30), (11, 33), (8, 33)]))
        self.l(f([(12, 34), (18, 37), (26, 36), (32, 31), (33, 27)]))
        self.l(f([(27, 18.5), (32, 16.8), (38, 18.5)]), 9)
        self.l(f([(14.5, 17), (17.5, 16)]), 7)
        self.l(f([(43, 11), (44, 5), (50, 5), (53, 11), (49, 16)]))


def paint(p: Pen, card: Callable[[Tracer], None], colour: bool = False, name: str = '') -> None:
    """one figure on a transparent sheet, with a white cut-out rim that keeps it clear of the foil behind it"""
    outline = p.measure(lambda q: card(Tracer(q)))
    cx, low, w, h = BOX
    p.fit(outline, cx, low, w, h)
    tall = np.ptp(np.vstack(outline)[:, 1]) * p.s
    p.o = p.o - (0, max(0, (h - tall) * 0.42))       # wide subjects float up towards the middle
    card(Tracer(p, colour, name))
    solid = p.art.a.copy()
    rim = np.clip((blur(solid, RIM * 0.62) - 0.035) * 14, 0, 1)
    p.art.rgb = p.art.rgb + (rim * (1 - solid))[..., None]
    p.art.a = solid + rim * (1 - solid)
