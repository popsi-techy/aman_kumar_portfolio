"""Draws what the shelf objects have printed or pencilled on them. Run: python tools/shelves/pictures.py out-folder"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; rng = np.random.default_rng(4)
def save(name, img):
    img = img.convert('RGB'); img.tobytes and open(f'{out}/{name}-{img.width}x{img.height}.rgb', 'wb').write(img.tobytes())
save('oak', Image.open('src/muse/textures/oak.webp'))
save('plaster', Image.open('src/muse/textures/plaster-surface.webp'))
for name, file in (('laptop', 'uem'), ('monitor', 'iga')): save(name, Image.open(f'public/work/{file}-mockup.webp').resize((1280, 800), 3))

def paper(w, h, tint):
    n = Image.fromarray((rng.random((h, w)) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.6))
    g = (np.asarray(n, 'float32') - 127) / 255
    return Image.fromarray(np.clip(np.array(tint) + g[..., None] * 34, 0, 255).astype('uint8'))
class Pen:
    """A pencil: each line wavers and presses unevenly."""
    def __init__(s, img, ink=(64, 66, 74)): s.img, s.d, s.ink = img, ImageDraw.Draw(img, 'RGBA'), ink
    def line(s, pts, w=5, a=190, ink=None):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            n = max(3, int(math.hypot(x1 - x0, y1 - y0) / 7)); off = rng.normal(0, 2.4, 2); prev = None
            for i in range(n + 1):
                t = i / n; bow = math.sin(t * math.pi) * off[0]
                p = (x0 + (x1 - x0) * t + bow + rng.normal(0, .5), y0 + (y1 - y0) * t + bow + rng.normal(0, .5))
                if prev: s.d.line([prev, p], fill=(*(ink or s.ink), int(a * rng.uniform(.72, 1))), width=max(1, round(w * rng.uniform(.8, 1.15))))
                prev = p
    def box(s, x, y, across, down, **k):
        r, b = x + across, y + down
        for a in ([(x - 3, y), (r + 4, y)], [(r, y - 3), (r, b + 4)], [(r + 3, b), (x - 4, b)], [(x, b + 3), (x, y - 4)]): s.line(a, **k)
    def cross(s, x, y, w, h): s.box(x, y, w, h); s.line([(x, y), (x + w, y + h)], w=3, a=120); s.line([(x + w, y), (x, y + h)], w=3, a=120)
    def text(s, x, y, w, rows, gap=26):
        for r in range(rows):
            e = w * (rng.uniform(.45, .8) if r == rows - 1 else rng.uniform(.88, 1)); pts = [(x + t, y + r * gap + rng.normal(0, 2.6)) for t in range(0, int(e), 9)]
            s.d.line(pts, fill=(*s.ink, 120), width=4)
    def hatch(s, x, y, w, h, ink=None, step=11, a=95):
        for k in range(0, int(w + h), step):
            p, q = (x + min(k, w), y + max(0, k - w)), (x + max(0, k - h), y + min(k, h)); s.line([p, q], w=4, a=a, ink=ink)
    def hexagon(s, x, y, r, **k): s.line([(x + r * math.sin(i * math.pi / 3), y + r * math.cos(i * math.pi / 3)) for i in range(7)], **k)
GOLD, BLUE = (222, 158, 30), (52, 100, 160)
def sheet(name, w, h, draw, tint=(240, 235, 224)): img = paper(w, h, tint); draw(Pen(img)); save(name, img)
def left(p):
    for i, x in enumerate((70, 300)):
        p.box(x, 90, 190, 390); p.line([(x, 135), (x + 190, 135)], w=4)
        if i == 0: p.cross(x + 18, 155, 154, 100); p.text(x + 20, 285, 150, 3); p.hatch(x + 20, 385, 150, 46, GOLD); p.box(x + 20, 385, 150, 46)
        else:
            for r in range(4): p.hexagon(x + 38, 180 + r * 74, 19, w=4); p.text(x + 72, 172 + r * 74, 100, 2, 18)
    p.line([(262, 300), (292, 300)], w=5, ink=BLUE); p.line([(280, 288), (293, 300), (280, 312)], w=5, ink=BLUE)
    p.text(70, 545, 330, 3, 30); p.hexagon(478, 600, 34, ink=GOLD); 
def right(p):
    p.box(60, 80, 440, 270); p.line([(60, 122), (500, 122)], w=4); p.box(60, 122, 96, 228, w=4); p.text(76, 150, 62, 5, 34)
    for i in range(3): p.box(176 + i * 104, 142, 90, 66, w=4); 
    p.hatch(280, 142, 90, 66, BLUE); p.text(180, 240, 290, 4, 28)
    for i, (x, y) in enumerate([(120, 450), (250, 450), (380, 450), (315, 560)]): p.hexagon(x, y, 50); 
    for a, b in (((170, 450), (200, 450)), ((300, 450), (330, 450)), ((275, 492), (292, 522)), ((358, 492), (340, 522))): p.line([a, b], ink=BLUE)
    p.hatch(285, 530, 58, 58, GOLD); p.text(60, 645, 180, 2, 28)
sheet('left', 560, 720, left); sheet('right', 560, 720, right)
def note(p): p.text(34, 50, 180, 4, 36); p.line([(40, 205), (62, 226), (110, 180)], w=8, ink=(70, 60, 30))
sheet('note', 256, 256, note, (243, 200, 92))
def flow(p):
    for i in range(3): p.box(36 + i * 128, 60, 92, 120); p.text(48 + i * 128, 90, 66, 3, 24)
    for i in range(2): p.line([(132 + i * 128, 120), (160 + i * 128, 120)], ink=BLUE)
    p.text(40, 226, 330, 2, 28)
sheet('flow', 420, 300, flow)
