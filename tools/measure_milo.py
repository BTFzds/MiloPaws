"""Measure Milo's coat colours from the reference photos.

Uses the same vocabulary the built-in MCP schema uses (fur / patch / accent / eye)
so the measured values can be dropped straight into the coat table.
"""

import sys
from collections import Counter

from PIL import Image

PATHS = [
    r"C:\Users\BTFzds\.dsh\attachments\v1\objects\b5\b51b5142807ef4c2c48d0ed407dc4f5d7c15b0fd53bb472262ff0920adaf3cc8",
    r"C:\Users\BTFzds\.dsh\attachments\v1\objects\ad\adee1f676372b40e692b45a90d7a69f904be3fe9cef32824ecb7a8d16b851334",
]
LABELS = ["milo2 (cutout, front)", "milo正脸1 (close-up)"]


def hexof(rgb):
    return "#%02x%02x%02x" % rgb


def quantise(img, k=8):
    small = img.convert("RGB")
    small.thumbnail((220, 220))
    pal = small.quantize(colors=k, method=Image.Quantize.MEDIANCUT)
    palette = pal.getpalette()
    counts = Counter(pal.getdata())
    out = []
    for idx, n in counts.most_common(k):
        rgb = tuple(palette[idx * 3: idx * 3 + 3])
        out.append((n / sum(counts.values()), rgb))
    return out


def is_background(rgb, bg, tol=26):
    return all(abs(a - b) <= tol for a, b in zip(rgb, bg))


def analyse(path, label):
    img = Image.open(path)
    w, h = img.size
    rgb = img.convert("RGB")
    corners = [rgb.getpixel(p) for p in [(2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3)]]
    bg = Counter(corners).most_common(1)[0][0]
    print(f"\n=== {label} ===  {w}x{h}  bg={hexof(bg)}")

    # 1. dominant colours among pixels that are not the background
    clusters = [(share, c) for share, c in quantise(img, 8) if not is_background(c, bg, 30)]
    clusters.sort(key=lambda t: -t[0])
    print("  dominant buckets (share, hex):")
    for share, c in clusters[:6]:
        print(f"    {share * 100:5.1f}%  {hexof(c)}")

    # 2. named probes: dark fur, white bib, eye, nose
    probes = {
        "black fur (top of head)": [(0.50, 0.045), (0.62, 0.10)],
        "black fur (shoulder)": [(0.16, 0.44), (0.72, 0.42)],
        "white bib": [(0.40, 0.34), (0.34, 0.42)],
        "white muzzle": [(0.31, 0.24)],
        "eye iris": [(0.19, 0.185), (0.45, 0.185)],
        "nose": [(0.305, 0.262)],
        "ear inner": [(0.115, 0.075)],
    }
    for name, pts in probes.items():
        vals = []
        for px, py in pts:
            x, y = int(px * w), int(py * h)
            if not (0 <= x < w and 0 <= y < h):
                continue
            patch = [rgb.getpixel((min(w - 1, x + dx), min(h - 1, y + dy)))
                     for dx in (-3, 0, 3) for dy in (-3, 0, 3)]
            avg = tuple(sum(c[i] for c in patch) // len(patch) for i in range(3))
            vals.append(hexof(avg))
        print(f"  {name:24s} {', '.join(vals)}")

    # 3. darkest / lightest 5% of cat pixels (true fur extremes, ignores highlights)
    px = [rgb.getpixel((x, y)) for x in range(0, w, 4) for y in range(0, h, 4)]
    px = [c for c in px if not is_background(c, bg, 30)]
    if px:
        lum = sorted(px, key=lambda c: 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2])
        n = max(1, len(lum) // 20)
        dark = tuple(sum(c[i] for c in lum[:n]) // n for i in range(3))
        light = tuple(sum(c[i] for c in lum[-n:]) // n for i in range(3))
        print(f"  darkest  5% (black fur): {hexof(dark)}")
        print(f"  lightest 5% (white fur): {hexof(light)}")


for p, l in zip(PATHS, LABELS):
    try:
        analyse(p, l)
    except Exception as exc:
        print(f"{l}: {exc}", file=sys.stderr)
