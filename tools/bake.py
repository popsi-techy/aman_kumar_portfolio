"""Cleans the light worked out by bake.mjs and saves it as pictures. Run: python tools/bake.py folder"""
import sys
import numpy as np
from PIL import Image
W, H, RANGE = 1024, 768, {'day': 4, 'night': 9}  # as in src/muse/baked.ts
rng = np.random.default_rng(1)
def shifted(a, dy, dx):
    return np.roll(a, (dy, dx), (0, 1))
for name, top in RANGE.items():
    a = np.fromfile(f'{sys.argv[1]}/light-{name}.raw', 'float32').reshape(H, W, 4)
    rgb, full = a[..., :3], a[..., 3:] > 0
    # Smooth the grain without crossing a change in light or the edge of a patch.
    for reach in (1, 2, 1):
        total, weight = np.zeros_like(rgb), np.zeros((H, W, 1), 'float32')
        lum = np.log(rgb.mean(-1, keepdims=True) + .02)
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                n, m = shifted(rgb, dy * reach, dx * reach), shifted(full, dy * reach, dx * reach)
                w = np.exp(-(dy * dy + dx * dx) / 3 - ((shifted(lum, dy * reach, dx * reach) - lum) / .14) ** 2) * m
                total += n * w; weight += w
        rgb = np.where(full, total / np.maximum(weight, 1e-6), rgb)
    # Spread each patch outwards, so its edges never pick up black.
    done = full.copy()
    for _ in range(6):
        total, weight = np.zeros_like(rgb), np.zeros((H, W, 1), 'float32')
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            m = shifted(done, dy, dx); total += shifted(rgb, dy, dx) * m; weight += m
        rgb = np.where(done, rgb, total / np.maximum(weight, 1)); done |= weight > 0
    x = np.sqrt(np.clip(rgb / top, 0, 1))  # squared again in the shader
    s = np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
    img = np.clip(s * 255 + rng.uniform(-.5, .5, s.shape) + .5, 0, 255).astype('uint8')
    Image.fromarray(img[::-1]).save(f'src/muse/textures/light-{name}.webp', quality=95, method=6)
    print(name, 'mean', rgb[full[..., 0]].mean(0).round(2), 'max', rgb.max().round(2), 'over', (rgb > top).mean().round(4))
