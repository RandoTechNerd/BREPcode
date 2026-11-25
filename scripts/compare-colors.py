# Run with:  python scripts/compare-colors.py <reference> <render> x,y[,name] [x,y[,name] ...] [--r=6]
#
# The same small patches in a reference photo and in a render made from its
# solved camera (render camera:, so their pixels line up), side by side as
# numbers: mean colour, brightness, and the render's error in stops. This is
# how to set exposure, light balance and a paint colour against a photo
# instead of by eye: "front panel 1.1 stops hot, side panel 0.2 stops hot"
# means the key light is too strong on the front, not that the red is wrong.
# x, y are reference pixels; the render may be any multiple of its size.
import sys, math
from PIL import Image

args = [a for a in sys.argv[1:] if not a.startswith("--")]
opt = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
R = int(opt.get("r", 6))
ref = Image.open(args[0]).convert("RGB")
ren = Image.open(args[1]).convert("RGB")
k = ren.width / ref.width


def lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def mean(im, x, y, r):
    px = [im.getpixel((xx, yy)) for xx in range(max(0, x - r), min(im.width, x + r + 1)) for yy in range(max(0, y - r), min(im.height, y + r + 1))]
    return tuple(sum(p[i] for p in px) / len(px) for i in range(3))


def lum(c):
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])


print(f"{'patch':<18}{'reference rgb':<20}{'render rgb':<20}{'render vs ref'}")
for a in args[2:]:
    parts = a.split(",")
    x, y = int(parts[0]), int(parts[1])
    name = parts[2] if len(parts) > 2 else f"{x},{y}"
    a1 = mean(ref, x, y, R)
    a2 = mean(ren, round(x * k), round(y * k), round(R * k))
    st = math.log2(max(lum(a2), 1e-5) / max(lum(a1), 1e-5))
    f = lambda c: "(%3d,%3d,%3d)" % tuple(round(v) for v in c)
    print(f"{name:<18}{f(a1):<20}{f(a2):<20}{st:+.2f} stops")
