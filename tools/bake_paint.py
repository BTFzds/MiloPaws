"""Bake the hand-painted Milo overlay into the project, trimmed to the requested shape.

Input : the user's exported milo-paint.json (head/body RGBA layers, 512x512)
Output: public/coats/milo-head.png, public/coats/milo-body.png

Edits on top of the user's painting:
  * body: drop everything below v 0.45 (smaller belly white) and outside |u-0.25| 0.12
    (black flanks running from the front legs to the back), with a soft falloff
  * both : a light gaussian pass so the rims match the feathered procedural coat
"""

import base64
import io
import json
import os

from PIL import Image, ImageFilter

SRC = r"C:\Users\BTFzds\Downloads\milo-paint-latest.json"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "coats")
TEX = 512

BIB_BOTTOM = 0.42      # white stops here; below is black belly
BIB_HALF_WIDTH = 0.20   # their painting already defines the black flanks; keep a wide margin
FEATHER = 1.3


def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3 - 2 * t)


def load_layer(pack, key):
    raw = base64.b64decode(pack[key].split(",", 1)[1])
    return Image.open(io.BytesIO(raw)).convert("RGBA")


def trim_body(img):
    px = img.load()
    for y in range(TEX):
        v = 1 - y / TEX
        if v >= BIB_BOTTOM:
            continue
        # fade out just above the cut so the belly edge is not a hard line
        cut = smoothstep(BIB_BOTTOM, BIB_BOTTOM + 0.05, v)
        for x in range(TEX):
            u = x / TEX
            du = abs(u - 0.25)
            du = min(du, 1 - du)
            side = 1 - smoothstep(BIB_HALF_WIDTH - 0.03, BIB_HALF_WIDTH + 0.02, du)
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = (r, g, b, int(a * cut * side))
    return img


def feather(img):
    alpha = img.getchannel("A").filter(ImageFilter.GaussianBlur(FEATHER))
    img.putalpha(alpha)
    return img


def main():
    pack = json.load(open(SRC, encoding="utf-8"))
    os.makedirs(OUT, exist_ok=True)

    head = feather(load_layer(pack, "head"))
    body = feather(trim_body(load_layer(pack, "body")))

    head_path = os.path.join(OUT, "milo-head.png")
    body_path = os.path.join(OUT, "milo-body.png")
    head.save(head_path, optimize=True)
    body.save(body_path, optimize=True)
    for p in (head_path, body_path):
        print(f"{os.path.basename(p):16s} {os.path.getsize(p) / 1024:6.1f} KB")


if __name__ == "__main__":
    main()
