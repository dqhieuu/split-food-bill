"""Paint the gacha cards.

python scripts/gacha-art/render.py [--sheet preview.jpg] [--out static/gacha] [--frames] [id ...]
Without ids every finished card is painted; --frames alone paints only the shared layers (backgrounds, frames, emblems, card back); --sheet writes a contact sheet with the frames on, as the app shows them.
"""
import argparse
import importlib
import json
import math
import sys
import zlib
from multiprocessing import Pool
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from frames import METAL, back, background, emblem, export, frame, glitter, medal  # noqa: E402
from pen import OUT, Pen  # noqa: E402
from trace import paint  # noqa: E402

ROOT = HERE.parents[1]
CATALOGUE = {c['id']: c for c in json.loads((ROOT / 'src/lib/domain/gacha-cards.json').read_text('utf8'))}

COLOUR = '-color'                    # file suffix of the colour printing


def load(only: list[str]) -> dict[str, Callable]:
    """cards from every cards_*.py; with ids, files that fail to import are skipped so painters do not block each other"""
    out: dict[str, Callable] = {}
    for f in sorted(HERE.glob('cards_*.py')):
        try:
            out |= importlib.import_module(f.stem).CARDS
        except Exception as error:
            if not only:
                raise
            print(f'skipped {f.name}: {error!r}', file=sys.stderr)
    return out


def job(task: tuple[str, Path]) -> None:
    name, out = task
    if name == 'back':
        im = back()
    elif name.startswith('frame-'):
        im = frame(name[6:].upper())
    elif name.startswith('bg-'):
        im = background(name[3:].upper()).convert('RGB')
    elif name.startswith('glitter-'):
        im = glitter(int(name[8:]))
    elif name.startswith('kind-'):
        im = medal(name[5:])
    elif name.startswith('emblem-'):
        im = emblem(name[7:].upper())
    else:
        card = name.removesuffix(COLOUR)
        p = Pen(zlib.crc32(card.encode()))
        paint(p, load([card])[card], card != name, card)
        im = export(p)
    im.save(out / f'{name}.webp', quality=80, method=6)


def sheet(cards: list[str], out: Path, target: str, width: int, suffix: str = '') -> None:
    cols = min(len(cards), 10 if width < 220 else 6)
    height = width * OUT[1] // OUT[0]
    page = Image.new('RGB', (cols * (width + 8), math.ceil(len(cards) / cols) * (height + 22)), '#cfd8cf')
    pen = ImageDraw.Draw(page)
    medals = {kind: medal(kind) for kind in ('dog', 'food')}
    layers: dict[str, tuple[Image.Image, Image.Image]] = {}
    for i, c in enumerate(cards):
        rank = CATALOGUE[c]['rank']
        if rank not in layers:
            layers[rank] = background(rank), frame(rank)
        art = layers[rank][0].copy()
        art.alpha_composite(Image.open(out / f'{c}{suffix}.webp').convert('RGBA'))
        art.alpha_composite(layers[rank][1])
        art.alpha_composite(medals[CATALOGUE[c]['kind']])
        x, y = i % cols * (width + 8), i // cols * (height + 22)
        page.paste(art.convert('RGB').resize((width, height), Image.LANCZOS), (x, y))
        pen.text((x + 4, y + height + 4), c, fill='#1b2a22')
    page.save(target, quality=88)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--out', type=Path, default=ROOT / 'static' / 'gacha')
    ap.add_argument('--sheet')
    ap.add_argument('--width', type=int, default=300)
    ap.add_argument('--colour', action='store_true', help='show the colour printing on the sheet')
    ap.add_argument('--frames', action='store_true', help='export the shared layers')
    a = ap.parse_args()
    cards = a.ids or ([] if a.frames else [c for c in CATALOGUE if c in load([])])
    a.out.mkdir(parents=True, exist_ok=True)
    extra = [f'{kind}-{r.lower()}' for r in METAL for kind in ('bg', 'frame', 'emblem')] + ['back', 'kind-dog', 'kind-food', 'glitter-1', 'glitter-2'] if a.frames else []
    with Pool(min(10, len(cards) + len(extra))) as pool:
        for _ in pool.imap_unordered(job, [(c + suffix, a.out) for c in cards for suffix in ('', COLOUR)] + [(c, a.out) for c in extra]):
            pass
    if a.sheet and cards:
        sheet(cards, a.out, a.sheet, a.width, COLOUR if a.colour else '')
    print(f'{2 * len(cards) + len(extra)} images -> {a.out}')


if __name__ == '__main__':
    main()
