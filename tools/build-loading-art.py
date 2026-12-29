"""Cut the loading screen animals out of the field journal's painted plates.

    .venv/bin/python tools/build-loading-art.py

Needs NumPy, ImageMagick (magick) and cwebp. The bird plates are painted on
white paper, so the paper is flooded away from the border and the painted edge
keeps a soft alpha. The animal sheet already has real alpha.
"""
import subprocess
from collections import deque
from pathlib import Path

import numpy as np

DATA = Path(__file__).resolve().parents[1] / 'experiments/flight/data'
OUT = DATA / 'loading'

# id: plate, column, row, cells per side, keep only the largest painted shape,
# and a box in cell pixels around plumage that is itself white
ALL = (0, 0, 9999, 9999)
ANIMALS = {
    'condor': ('plate1', 2, 1, 3, True, ALL),
    'teal': ('plate1', 1, 0, 3, False, ALL),
    'caracara': ('plate2', 0, 1, 3, False, (0, 0, 418, 235)),
    'gull': ('plate3', 1, 1, 3, True, ALL),
    'owl': ('plate4', 1, 1, 3, False, (120, 0, 300, 250)),
    'hillstar': ('plate5', 1, 1, 3, False, (110, 0, 280, 262)),
    'metaltail': ('plate7', 2, 0, 3, False, (0, 0, 418, 215)),
    'jay': ('plate12', 0, 1, 3, False, (0, 0, 0, 0)),
    'toucan': ('toucan', 0, 0, 1, True, (0, 0, 1254, 560)),
    'rabbit': ('animals', 0, 0, 3, True, ALL),
    'bear': ('animals', 1, 1, 3, True, ALL),
    'trout': ('animals', 0, 2, 3, True, ALL),
}


def read(name):
    raw = subprocess.run(['magick', DATA / 'avifauna' / f'{name}.webp', '-depth', '8', 'rgba:-'],
                         check=True, capture_output=True).stdout
    size = subprocess.run(['magick', 'identify', '-format', '%w %h', DATA / 'avifauna' / f'{name}.webp'],
                          check=True, capture_output=True, text=True).stdout
    w, h = map(int, size.split())
    return np.frombuffer(raw, np.uint8).reshape(h, w, 4).astype(np.float32)


def components(mask):
    """Label 4-connected regions. Returns labels and the size of each."""
    h, w = mask.shape
    labels = np.zeros(mask.shape, np.int32)
    sizes = [0]
    for start in zip(*np.nonzero(mask)):
        if labels[start]:
            continue
        labels[start] = len(sizes)
        queue, size = deque([start]), 0
        while queue:
            y, x = queue.popleft()
            size += 1
            for j, i in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= j < h and 0 <= i < w and mask[j, i] and not labels[j, i]:
                    labels[j, i] = len(sizes)
                    queue.append((j, i))
        sizes.append(size)
    return labels, np.array(sizes)


def grow(mask, steps):
    for _ in range(steps):
        out = mask.copy()
        out[1:] |= mask[:-1]
        out[:-1] |= mask[1:]
        out[:, 1:] |= mask[:, :-1]
        out[:, :-1] |= mask[:, 1:]
        mask = out
    return mask


def lift(image, plumage):
    """Remove the white paper. White plumage inside the outline stays."""
    white = image[..., :3].min(axis=2)
    labels, sizes = components(white > 238)
    edge = set(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]])) - {0}
    paper = np.isin(labels, list(edge))
    # Bare paper also shows through twigs and grass. Spread out from its
    # brightest pixels, but leave the plumage inside the given box alone.
    left, top, right, bottom = plumage
    inside = np.zeros(paper.shape, bool)
    inside[top:bottom, left:right] = True
    gaps, sizes = components((white > 226) & ~paper & ~inside)
    for label in range(1, len(sizes)):
        region = gaps == label
        if sizes[label] >= 5 and white[region].max() > 243:
            paper |= region
    rim = grow(paper, 2) & ~paper
    alpha = np.where(paper, 0, 1).astype(np.float32)
    alpha[rim] = np.clip((250 - white[rim]) / 95, 0, 1)
    solid = np.maximum(alpha, .02)[..., None]
    image[..., :3] = np.where(rim[..., None], np.clip((image[..., :3] - 254 * (1 - solid)) / solid, 0, 255),
                              image[..., :3])
    image[..., 3] = 255 * alpha


def cut(name, plate, col, row, side, largest, plumage):
    sheet = read(plate)
    h, w = sheet.shape[0] // side, sheet.shape[1] // side
    image = sheet[row * h:(row + 1) * h, col * w:(col + 1) * w].copy()
    if plate != 'animals':
        lift(image, plumage)
    if largest:
        labels, sizes = components(image[..., 3] > 24)
        keep = grow(labels == sizes.argmax(), 2)
        image[..., 3] *= keep
    rows, cols = np.nonzero(image[..., 3] > 12)
    image = image[max(0, rows.min() - 2):rows.max() + 3, max(0, cols.min() - 2):cols.max() + 3]
    h, w = image.shape[:2]
    png = OUT / f'{name}.png'
    subprocess.run(['magick', '-size', f'{w}x{h}', '-depth', '8', 'rgba:-', '-resize', '640x640>', str(png)],
                   input=image.round().astype(np.uint8).tobytes(), check=True)
    subprocess.run(['cwebp', '-quiet', '-q', '84', '-alpha_q', '92', '-m', '6', str(png), '-o', str(png.with_suffix('.webp'))],
                   check=True)
    size = subprocess.run(['magick', 'identify', '-format', '%w x %h', str(png)], check=True, capture_output=True, text=True).stdout
    png.unlink()
    print(f'{name}: {size}, {png.with_suffix(".webp").stat().st_size // 1024} KB')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for animal, spec in ANIMALS.items():
        cut(animal, *spec)
