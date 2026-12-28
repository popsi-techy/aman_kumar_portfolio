"""Lights the helmet for the card on the main page, from the pictures develop.py made. Run: python tools/shelves/entry.py"""
import numpy as np
from PIL import Image
A = 'src/immersive/assets/'
f = lambda n: np.asarray(Image.open(f'{A}visor-wide-{n}.webp').convert('RGB').resize((1600, 1000), 3), 'float32') / 255
light, tint, mask = f('light') ** 2 * 2, f('tint') * 2.6, f('mask'); own = mask[..., :1] ** 2 * 2
x = tint * (light[..., :1] * [1.5, .72, .24] + light[..., 1:2] * [.95, .55, .28] + light[..., 2:3] * [.5, .36, .27] + own * [.3, .19, .08])
x = x * .7
x = np.clip(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0, 1) ** (1 / 2.2)
out = Image.fromarray((np.concatenate([x, mask[..., 1:2]], -1) * 255).astype('uint8')).crop((72, 45, 1528, 955)).resize((1600, 800), 3)
out.save(f'{A}entry-helmet.webp', quality=84, alpha_quality=90, method=6)
