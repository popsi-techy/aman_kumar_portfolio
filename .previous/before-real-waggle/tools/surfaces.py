"""Draws the oak and painted-wall surfaces used by Waggle's room. Run: python tools/surfaces.py"""
import numpy as np
from PIL import Image
rng = np.random.default_rng(7)
OUT = 'src/muse/textures/'

def field(h, w, sx, sy):
    """Smooth noise, 0 mean, unit spread, tiling. sx, sy: feature size in pixels."""
    f = np.fft.fft2(rng.standard_normal((h, w)))
    fx, fy = np.fft.fftfreq(w)[None], np.fft.fftfreq(h)[:, None]
    n = np.fft.ifft2(f * np.exp(-2 * np.pi ** 2 * ((fx * sx) ** 2 + (fy * sy) ** 2))).real
    return (n - n.mean()) / n.std()
def save(rgb, name, q): Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).save(OUT + name, quality=q, method=6)
step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# Oak, 4.4 by 1.5 units: five planks, grain along x.
W, H, N = 2048, 698, 5
y, x = np.mgrid[0:H, 0:W].astype(float)
plank = np.minimum((y / H * N).astype(int), N - 1); at = y / H * N - plank
shift = rng.uniform(0, 900, N)[plank]; cut = rng.uniform(-.5, 1.4, N)[plank]; pitch = rng.uniform(9, 17, N)[plank]
wander, wobble = field(H, W, 260, 26), field(H, W, 60, 9)
roll = lambda f: f[y.astype(int), ((x + shift).astype(int)) % W]
# A plank cut near the heart shows arches, one cut further out shows straight lines.
arch = ((x + shift * 2) % W / W - .5) * 2
r = np.sqrt((at - cut) ** 2 + (arch * .42) ** 2 * step(np.abs(cut - .5), .9, .2)) * pitch + roll(wander) * .55 + roll(wobble) * .13
ring = r % 1; late = step(ring, .35, .93) * step(ring, 1, .95)
fibre = field(H, W, 34, .7); fine = field(H, W, 12, .45)
pore = step(field(H, W, 9, .55), 1.55, 2.4) * (.35 + .65 * (1 - late))
blotch = field(H, W, 150, 50)
tone = np.array([.97, 1.05, .93, 1.02, .98])[plank]
edge = np.minimum(at, 1 - at) * H / N
seam = step(edge, .3, 1.9)
k = (1 - .17 * late + .035 * fibre + .025 * fine + .03 * blotch) * tone * (1 - .3 * pore) * (.38 + .62 * seam)
warm = np.stack([k ** .82, k, k ** 1.22], -1) * np.array([186, 140, 95])
save(warm, 'oak.webp', 82)
height = .62 + .05 * fibre + .04 * fine - .1 * late - .3 * pore - .55 * (1 - seam)
gloss = .5 + .07 * blotch + .05 * fibre + .13 * late * -1 + .3 * pore + .05 * field(H, W, 40, 40)
save(np.stack([height * 255, np.clip(gloss, .25, 1) * 255, height * 0 + 255], -1), 'oak-surface.webp', 76)

# Painted plaster, one tile is 1.1 units: roller stipple, a few trowel marks showing through.
S = 768
stipple = field(S, S, 2.6, 2.9); nap = field(S, S, 7, 9); trowel = field(S, S, 70, 16) * .6 + field(S, S, 18, 60) * .4
h = .5 + .085 * np.tanh(stipple) + .05 * nap + .075 * trowel
save(np.stack([h * 255, np.clip(.8 - .09 * trowel - .05 * nap, 0, 1) * 255, h * 0 + 255], -1), 'plaster-surface.webp', 74)
