#!/usr/bin/env python3
"""Cut the hero's poses out of the owner's pose sheet (art-src/hero-poses.jpg).

The sheet is the lab3 pose grid painted by the owner: 3 columns x 10 rows,
repeated four times side by side. Every cell was drawn from the same camera
with the rider at the same spot, so every pose is cut with the same rectangle
and stays anchored to the board when the game swaps pictures. The four copies
are averaged (they differ only by JPEG noise), the teal background and its
floor shadow are keyed out, the teal fringe is despilled, and for the riding
poses the board is keyed out too (the game draws the real board under him).

  python3 tools/cut-hero.py        writes web/public/art/hero/*.webp and web/src/scene/hero-art.json
Needs Pillow and numpy.
"""
import json, os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art-src', 'hero-poses.jpg')
OUT = os.path.join(ROOT, 'web', 'public', 'art', 'hero')

# the lab3 sheet's order, row by row (3 per row)
POSES = ['ride', 'lean-heel', 'lean-toe', 'carve-toe', 'carve-heel', 'duck', 'duck-toe', 'hop', 'pop',
         'air', 'spin', 'spin-other', 'spin-square', 'grab-rail', 'grab-tail', 'grab-stalefish', 'grab-indy',
         'grab-method', 'grab-rocket', 'grab-superhero', 'backflip', 'frontflip', 'land', 'stumble', 'wipeout',
         'shield', 'hover', 'rocket', 'magnet']
# poses that stand on the board: the board is keyed out and the game's 3D board shows instead
RIDING = {'ride', 'lean-heel', 'lean-toe', 'carve-toe', 'carve-heel', 'duck', 'duck-toe', 'land', 'stumble',
          'hover', 'rocket', 'magnet', 'shield'}
COLS, ROWS, COPIES = 12, 10, 4
TOP = 34          # the cell's label bar, cut off
LABEL = 26        # rows under TOP where a label's tail or second line can still be
BOTTOM = 6        # rows at the bottom of a cell where the next row's label begins
BOARD_TOP = 0.72  # riding poses: the board is below this fraction of the cell
FEET = 0.9        # riding poses: nothing of him is below this fraction of the cell
SCALE = 2         # upscale for the phone's pixel ratio

def keep(m: np.ndarray) -> np.ndarray:
    """The pieces of mask m (8-connected) bigger than 3% of the biggest one."""
    lab = np.zeros(m.shape, np.int32)
    sizes = [0]
    H, W = m.shape
    for y0 in range(H):
        for x0 in range(W):
            if not m[y0, x0] or lab[y0, x0]:
                continue
            n = len(sizes); sizes.append(0)
            st = [(y0, x0)]; lab[y0, x0] = n
            while st:
                y, x = st.pop(); sizes[n] += 1
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        yy, xx = y + dy, x + dx
                        if 0 <= yy < H and 0 <= xx < W and m[yy, xx] and not lab[yy, xx]:
                            lab[yy, xx] = n; st.append((yy, xx))
    big = max(sizes)
    ok = np.array([s > 0.03 * big for s in sizes]); ok[0] = False
    return ok[lab]

def main() -> None:
    src = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
    H, W, _ = src.shape
    cw, rh = W / COLS, H / ROWS
    w, h = int(cw) - 2, int(rh) - TOP - 1
    os.makedirs(OUT, exist_ok=True)
    meta = {'cell': [w * SCALE, h * SCALE], 'poses': {}}
    for i, name in enumerate(POSES):
        r, c = divmod(i, 3)
        cells = []
        for k in range(COPIES):
            x0, y0 = round((k * 3 + c) * cw) + 1, round(r * rh) + TOP
            cells.append(src[y0:y0 + h, x0:x0 + w])
        img = np.median(np.stack(cells), axis=0)
        R, G, B = img[..., 0], img[..., 1], img[..., 2]
        teal = (G + B) / 2 - R                      # high on the backdrop and its shadow, low on him
        a = np.clip((35 - teal) / 35, 0, 1)         # soft edge: mixed edge pixels fade out
        a[-BOTTOM:] = 0                              # the next row's label starts just below
        mx, mn = img.max(-1), img.min(-1)
        sat = (mx - mn) / np.maximum(mx, 1)
        hue = np.degrees(np.arctan2(np.sqrt(3) * (G - B), 2 * R - G - B)) % 360
        # the label's tail (white text with a grey shadow, up to two lines) in the top band; his hair is saturated brown
        band = np.zeros_like(a, bool); band[:LABEL] = True
        text = (mn > 150) | ((mx < 95) & (sat < 0.35)) | (sat < 0.2)
        a = np.where(band & text, 0, a)
        if name in RIDING:
            # the board: yellow to olive (hue 36-80 degrees, its shaded rim included); his skin and shorts are redder
            board = (hue > 36) & (hue < 80) & (sat > 0.3) & (mx > 60)
            board[:int(BOARD_TOP * h)] = False      # the board lies under his feet; above that it is skin
            board = np.asarray(Image.fromarray((board * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
            a = np.where(board, 0, a)
            # whatever is left below his feet (the board's dark underside and its shadow)
            a[int(FEET * h):] = 0
        # keep only him: the biggest piece and anything large touching it is him, specks and rims are not
        a = np.where(keep(a > 0.5), a, 0)
        # despill: pull the teal fringe toward his colours
        spill = np.clip(teal + 20, 0, None)[..., None] * 0.7
        img[..., 1:] = img[..., 1:] - spill
        rgba = np.dstack([np.clip(img, 0, 255), a * 255]).astype(np.uint8)
        im = Image.fromarray(rgba, 'RGBA')
        # drop specks: alpha opening by a small blur and threshold
        im = im.resize((w * SCALE, h * SCALE), Image.LANCZOS)
        im.save(os.path.join(OUT, f'{name}.webp'), 'WEBP', quality=88)
        meta['poses'][name] = {'riding': name in RIDING}
    # the anchor: between his feet in the ride picture (the middle of the lowest rows of him), and his
    # height (hair top to the soles), as fractions of the cell; the game stands his feet on the deck
    ride = np.asarray(Image.open(os.path.join(OUT, 'ride.webp')).convert('RGBA'))[..., 3] > 128
    rows = np.nonzero(ride.any(1))[0]
    top, sole = int(rows.min()), int(rows.max())
    feet = ride[sole - max(2, (sole - top) // 12):sole + 1]
    xs = np.nonzero(feet.any(0))[0]
    meta['anchor'] = [round((xs.min() + xs.max()) / 2 / ride.shape[1], 4), round(sole / ride.shape[0], 4)]
    meta['rideTop'] = round(top / ride.shape[0], 4)
    with open(os.path.join(ROOT, 'web', 'src', 'scene', 'hero-art.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print(json.dumps({k: v for k, v in meta.items() if k != 'poses'}), len(POSES), 'poses')

if __name__ == '__main__':
    main()
