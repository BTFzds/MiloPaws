import json
import math

WHITE = "#f8f5ee"


def layered(part, x, y, rx, ry, rotation=0, layers=3):
    """One soft-edged marking: a wide faint ellipse, a mid one, then a solid core."""
    out = []
    for i in range(layers):
        spread = 1 + 0.045 * (layers - 1 - i)
        alpha = [0.18, 0.5, 1.0][i] if layers >= 3 else [0.35, 1.0][i]
        out.append({
            "part": part,
            "x": round(x, 4),
            "y": round(y, 4),
            "rx": round(rx * spread, 4),
            "ry": round(ry * spread, 4),
            "rotation": rotation,
            "color": WHITE,
            "opacity": round(min(1.0, alpha), 3),
        })
    return out


spots = []
# chest and belly: a soft white front
spots += layered("body", 0.25, 0.80, 0.105, 0.115)
spots += layered("body", 0.25, 0.58, 0.132, 0.145)
spots += layered("body", 0.25, 0.33, 0.140, 0.150)
# muzzle / lower face
spots += layered("head", 0.25, 0.225, 0.165, 0.108, layers=3)
# nose-bridge blaze
spots += layered("head", 0.25, 0.335, 0.030, 0.060, layers=2)
spots += layered("head", 0.25, 0.430, 0.018, 0.044, layers=2)

cat = {
    "id": "milo",
    "name": "Milo",
    "fur": "#141314",
    "patch": WHITE,
    "accent": WHITE,
    "eye": "#c8a94a",
    "eye2": "#c8a94a",
    "pattern": "bicolor",
    "spots": spots,
}
print(json.dumps(cat, ensure_ascii=False))
