"""Cleans the renders and mixes the light. Run: python tools/shelves/develop.py folder out-folder width name..."""
import sys, os
import numpy as np
from PIL import Image
folder, out, W = sys.argv[1], sys.argv[2], int(sys.argv[3])
H = (round(W * 2 / 3 ** .5) + 2) & ~1
# day, evening, lamp, screens
MIX = {'day': (1, 0, 0, 1.35), 'day-lit': (1, 0, .38, 1.45), 'night': (0, 1, 0, .4), 'night-lit': (0, 1, 1, .8)}
EXPOSE = {'day': .52, 'day-lit': .5, 'night': 1.15, 'night-lit': 1}
sh = lambda a, y, x: np.roll(a, (y, x), (0, 1))
def clean(img, guide, passes, tight):
    for reach in passes:
        total = np.zeros_like(img); weight = np.zeros(img.shape[:2] + (1,), 'float32'); lum = np.log(img.mean(-1, keepdims=True) + .01)
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                y, x = dy * reach, dx * reach
                w = np.exp(-(dy * dy + dx * dx) / 3 - ((sh(guide, y, x) - guide) ** 2).sum(-1, keepdims=True) * 60 - ((sh(lum, y, x) - lum) / tight) ** 2)
                total += sh(img, y, x) * w; weight += w
        img = total / weight
    return img
def curve(x):
    """Khronos PBR Neutral, the curve Waggle's room uses."""
    m = x.min(-1, keepdims=True); off = np.where(m < .08, m - 6.25 * m * m, .04); x = x - off
    p = x.max(-1, keepdims=True); d = 1 - .76; n = 1 - d * d / (p + d - .76)
    g = 1 - 1 / (.15 * (p - n) + 1); y = x * n / np.maximum(p, 1e-6)
    return np.where(p < .76, x, y * (1 - g) + n * g)
VISOR = {'visor-wide': 1.6, 'visor-tall': .5}
def visor(name):
    """The helmet keeps its four lights apart, so the page can relight it: grey light in one picture, colour in another."""
    h = round(W / VISOR[name]) & ~1; a = np.fromfile(f'{folder}/{name}.raw', 'float32').reshape(h, W, -1)
    alpha = np.clip(a[..., 30:31], 0, 1); colour, normal = a[..., 24:27], a[..., 27:30]; guide = np.concatenate([normal, np.sqrt(np.maximum(colour, 0)) * 1.2], -1)
    light = [clean(a[..., l * 6:l * 6 + 3], guide, (1, 2), .5) * colour + clean(a[..., l * 6 + 3:l * 6 + 6], guide, (1, 1), .6) for l in range(4)]
    total = sum(light) + 1e-4; grey = lambda x: x @ np.array([.3, .5, .2], 'float32'); tint = total / (grey(total)[..., None] * 2.6)
    # The scenery shows through: spread the edge a little so filtering finds metal, not black.
    root = lambda x: np.sqrt(np.clip(x / 2, 0, 1)); q = lambda *c: Image.fromarray((np.clip(np.stack(c, -1), 0, 1) * 255 + .5).astype('uint8'))
    for part, img in (('light', q(*[root(grey(light[l])) for l in range(3)])), ('tint', Image.fromarray((np.clip(tint, 0, 1) * 255 + .5).astype('uint8')).resize((W // 2, h // 2), 3)), ('mask', q(root(grey(light[3])), alpha[..., 0], alpha[..., 0] * 0))):
        img.save(f'{out}/{name}-{part}.webp', quality=86, method=6); print(name, part, round(os.path.getsize(f'{out}/{name}-{part}.webp') / 1024), 'KB')
for name in sys.argv[4:]:
    if name in VISOR: visor(name); continue
    a = np.fromfile(f'{folder}/{name}.raw', 'float32').reshape(H, W, -1)
    alpha = a[..., 30:31]; k = 1 / np.maximum(alpha, 1e-3); a = a * k
    colour, normal = a[..., 24:27], a[..., 27:30]; guide = np.concatenate([normal, np.sqrt(np.maximum(colour, 0)) * 1.2], -1)
    light = []
    for l in range(4):
        diff, shine = a[..., l * 6:l * 6 + 3], a[..., l * 6 + 3:l * 6 + 6]
        if l < 3: diff = clean(diff, guide, (1, 2), .3)
        light.append(diff * colour + clean(shine, guide, (1,), .7))
    for key, mix in MIX.items():
        x = curve(np.maximum(sum(m * l for m, l in zip(mix, light)) * EXPOSE[key], 0))
        s = np.clip(np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055), 0, 1)
        # Spread colour past the outline so its edge has no dark fringe.
        solid = (alpha[..., 0] > .5); s = np.where(solid[..., None], s, 0); cover = solid.astype('float32')[..., None]
        for _ in range(3):
            t = sum(sh(s * cover, y, x) for y, x in ((0, 1), (0, -1), (1, 0), (-1, 0))); c = sum(sh(cover, y, x) for y, x in ((0, 1), (0, -1), (1, 0), (-1, 0)))
            s = np.where(cover > 0, s, t / np.maximum(c, 1)); cover = np.maximum(cover, (c > 0).astype('float32'))
        img = Image.fromarray((np.concatenate([s, np.clip(alpha, 0, 1)], -1) * 255 + .5).astype('uint8'))
        img.save(f'{out}/{name}-{key}.webp', quality=84, alpha_quality=90, method=6)
    print(name, [round(os.path.getsize(f'{out}/{name}-{k}.webp') / 1024) for k in MIX], 'KB')
