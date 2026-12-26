"""Makes the old paper of the specimen poster: python3 scripts/paper.py (needs numpy and pillow).

A cream sheet printed black, with the letters left bare. Where the ink has rubbed off, along the
edges, the folds and the scratches, the paper shows; on the bare paper of the letters the same folds
hold dirt instead, and it has yellowed. So there are two pictures of one sheet: public/paper/ink.webp
for the ground and bare.webp for the letters.
"""
from pathlib import Path

import numpy as np
from PIL import Image

W, H = 1180, round(1180 * 682.05 / 464)
OUT = Path(__file__).parent.parent / 'public' / 'paper'
INK, PAPER, DIRT, AGE = (np.array(c, float) for c in ([18, 18, 18], [222, 214, 196], [74, 62, 46], [206, 184, 140]))
BARE = np.array([237, 235, 230], float)

rng = np.random.default_rng(1741)
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
FY, FX = np.fft.fftfreq(H)[:, None], np.fft.rfftfreq(W)[None, :]
F = np.hypot(FX, FY)


def noise(coarse, fine, slope=1.0, stretch=(1, 1)):
    """Random relief with features from `fine` to `coarse` px, mean 0 and deviation 1."""
    f = np.hypot(FX * stretch[0], FY * stretch[1])
    keep = np.where(f > 0, 1 / np.maximum(f, 1e-6) ** slope, 0) * np.exp(-(f * fine) ** 2) * (1 - np.exp(-(f * coarse) ** 2))
    n = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((H, W))) * keep, s=(H, W))
    return ((n - n.mean()) / n.std()).astype(np.float32)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def wander(n, size):
    """A line of noise: n values, features of about `size`."""
    knots = rng.standard_normal(max(4, int(n / size) + 3))
    return np.interp(np.linspace(0, len(knots) - 1, n), np.arange(len(knots)), knots)


grain, flake, blot, cloud = noise(8, 1.1, 0.2), noise(26, 1.6, 0.7), noise(160, 9, 1.2), noise(900, 60, 1.6)
fibre = noise(60, 1, 0.6, (0.25, 1.6)) + noise(60, 1, 0.6, (1.6, 0.25))
rough = 0.7 * flake + 0.45 * grain + 0.35 * blot

worn = np.zeros((H, W), np.float32)    # how far the ink is gone, 0–1
relief = np.zeros((H, W), np.float32)  # light and shade of the folds
soil = np.zeros((H, W), np.float32)    # dirt in the folds of the bare paper


def fold(a, b, strength=1.0, wide=2.2, sway=5, soft=26, fade=0.12):
    """A fold from a to b, given in shares of the width: the ink has cracked off along it, unevenly."""
    global worn, relief, soil
    (ax, ay), (bx, by) = np.array(a) * W, np.array(b) * W
    long = np.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / long, (by - ay) / long
    u, v = (X - ax) * ux + (Y - ay) * uy, (Y - ay) * ux - (X - ax) * uy
    n = int(long) + 1
    line = sway * wander(n, 170) + 0.9 * wander(n, 16) + 0.5 * wander(n, 5)
    much = np.clip(0.72 + 0.4 * wander(n, 90) + 0.25 * wander(n, 22), 0, 1.3) * strength
    ends = np.minimum(1, np.minimum(np.arange(n), np.arange(n)[::-1]) / (fade * n + 1))
    k = np.clip(u, 0, n - 1)
    here = (u > 0) & (u < n - 1)
    d = v - np.interp(k, np.arange(n), line)
    m = np.interp(k, np.arange(n), much * ends) * here
    near = np.exp(-np.abs(d) / wide)
    worn = np.maximum(worn, step(0.0, 0.75, 1.95 * near * m - 0.6 + 0.22 * rough * (m > 0.02)) * np.minimum(1, m * 1.4))
    relief += m * (np.exp(-((d + 5) / soft) ** 2) - np.exp(-((d - 5) / soft) ** 2)) * 1.6 + m * 0.5 * np.exp(-(d / 5) ** 2)
    soil = np.maximum(soil, np.clip(near * m * (0.8 + 0.35 * rough), 0, 1))


# It has been crumpled and smoothed out again: flat facets that meet in sharp ridges.
folds = [noise(520, 70, 1.5), noise(300, 40, 1.4), noise(170, 24, 1.3)]
height = sum(a * np.abs(n) for a, n in zip((1, 0.6, 0.3), folds))
crumple = np.gradient(height, axis=1) * 0.75 + np.gradient(height, axis=0)
crumple = np.clip(crumple / crumple.std(), -2.6, 2.6)
for a, n in zip((0.75, 0.55), folds):
    dy, dx = np.gradient(n)
    ridge = np.exp(-(n / np.maximum(np.hypot(dx, dy), 1e-4) / 1.1) ** 2)  # within a px or so of the ridge
    worn = np.maximum(worn, a * ridge * step(0.75, 2.0, rough + 0.5 * cloud) * 0.8)
    soil = np.maximum(soil, a * ridge * step(0.1, 1.6, rough + 0.4 * cloud) * 0.6)

FOOT = H / W
# The hinge of the cover, dog-eared corners, and what years of handling have added.
fold((0.021, -0.01), (0.024, FOOT + 0.01), 0.85, 1.9, 1.5, 12, 0.01)
fold((0.845, -0.01), (1.01, 0.148), 1.15, 2.6, 3, 24, 0.02)
fold((0.905, -0.01), (1.01, 0.083), 0.8, 1.8, 2, 14, 0.02)
fold((-0.01, FOOT - 0.215), (0.232, FOOT + 0.01), 1.1, 2.6, 3, 26, 0.02)
fold((1.01, FOOT - 0.108), (0.888, FOOT + 0.01), 1.0, 2.2, 2, 16, 0.02)
fold((-0.01, 0.093), (0.1, -0.01), 1.0, 2.2, 2, 16, 0.02)
fold((-0.01, 0.742), (1.01, 0.729), 0.72, 1.8, 5, 34, 0.01)  # once folded in half
fold((0.60, 0.70), (1.01, 0.42), 0.5, 1.4, 9, 30, 0.3)
fold((0.10, 0.735), (0.47, 1.12), 0.42, 1.3, 9, 28, 0.35)
fold((0.36, -0.01), (0.47, 0.34), 0.42, 1.3, 8, 26, 0.3)
fold((0.70, FOOT + 0.01), (0.80, 1.08), 0.5, 1.4, 6, 24, 0.3)
fold((-0.01, 0.47), (0.21, 0.40), 0.5, 1.4, 5, 22, 0.3)

# Small tears in from the edges.
for a, b in (((1.005, 0.565), (0.972, 0.590)), ((-0.005, 1.215), (0.041, 1.196)), ((0.305, -0.005), (0.318, 0.030)), ((0.627, FOOT + 0.005), (0.609, FOOT - 0.038)), ((1.005, 1.07), (0.981, 1.052))):
    fold(a, b, 1.6, 2.4, 1.2, 12, 0.02)

# Edges and corners: rubbed bare, most where a hand or a shelf has been.
side = np.minimum(np.minimum(X, W - 1 - X), np.minimum(Y, H - 1 - Y))
corner = np.minimum(np.minimum(np.hypot(X, Y), np.hypot(W - X, Y)), np.minimum(np.hypot(X, H - Y), np.hypot(W - X, H - Y)))
hand = np.clip(1 + 0.6 * noise(700, 90, 1.4) + 0.45 * noise(120, 18, 1), 0.2, 3.2)
reach = np.clip(6 * hand, 2, 20) + 34 * np.exp(-corner / 60)
worn = np.maximum(worn, step(0, 0.8, 1.5 * np.exp(-side / reach) - 0.52 + 0.27 * rough))
nick = np.clip(noise(70, 7, 1) - 1.1, 0, 2)  # where bits have broken off
gone = step(0.35, 0.55, np.exp(-side / np.clip(1.7 * hand + 5 * nick, 0.7, 11)) + 0.7 * np.exp(-corner / 15) - 0.5 + 0.12 * flake)

# Shelf wear: a dust of tiny bare spots, in patches, and scratches.
patch = step(0.35, 2.2, 0.75 * blot + 0.8 * cloud + 0.9 * np.exp(-side / 110))
worn = np.maximum(worn, 0.5 * step(2.35, 3.5, grain + 0.6 * flake + 1.05 * patch) * (0.2 + 0.8 * patch))


def scratch(x, y, q, r, much, bend=0.0, thin=0.75):
    """A scratch through (x, y) at the angle q, r px to either side, skipping where the sheet lies lower."""
    global worn
    u, v = (X - x) * np.cos(q) + (Y - y) * np.sin(q), (Y - y) * np.cos(q) - (X - x) * np.sin(q)
    on = np.exp(-((v - (u / r) ** 2 * bend) / thin) ** 2) * np.clip(1 - np.abs(u) / r, 0, 1) ** 0.5
    worn = np.maximum(worn, on * much * step(-0.9, 0.6, flake))


for _ in range(30):
    scratch(rng.random() * W, rng.random() * H, rng.normal(0.9, 0.55), 40 + 330 * rng.random() ** 2.4, 0.12 + 0.3 * rng.random(), 5 * rng.normal())
# Something hard has been dragged over it here: bundles of short ones, side by side.
for x, y, q, r, n in ((0.40, 0.335, 0.15, 60, 16), (0.76, 0.93, -0.5, 80, 18), (0.16, 1.02, -0.2, 45, 10), (0.90, 0.52, 1.2, 55, 12), (0.55, 1.33, -0.1, 70, 14)):
    for _ in range(n):
        a, b = rng.normal(0, 0.45) * r, rng.normal(0, 0.16) * r
        scratch(x * W + a * np.cos(q) - b * np.sin(q), y * W + a * np.sin(q) + b * np.cos(q), q + rng.normal(0, 0.05), r * (0.2 + 0.7 * rng.random()), 0.15 + 0.4 * rng.random(), 0, 0.6 + 0.8 * rng.random())

light = cloud * 0.5 + blot * 0.3 + relief * 3 + crumple * 1.15  # how the sheet lies in the light
lay = lambda under, over, a: under + (over - under) * a[..., None]

# The printed ground: the black has faded, unevenly and most towards the edges, and the grain shows.
fade = np.clip(0.028 + 0.016 * cloud + 0.010 * blot + 0.05 * np.exp(-side / 90) + 0.045 * relief + 0.015 * crumple, 0, 0.24)
ink = lay(np.broadcast_to(INK, (H, W, 3)), np.array([196, 186, 168.0]), fade)
ink = ink + (1.7 * grain + 1.1 * fibre)[..., None]
ink = lay(ink, PAPER + (5 * grain)[..., None], np.clip(worn, 0, 1) * 0.82)
ink = lay(ink, BARE, gone)

# The bare paper: yellowed towards the edges, foxed, and grey with dirt in the folds.
yellow = np.clip(0.36 + 0.13 * cloud + 0.07 * blot + 0.42 * np.exp(-side / 120), 0, 0.85)
bare = lay(np.broadcast_to(BARE, (H, W, 3)), AGE, yellow * 0.62)
bare = bare + (2.2 * grain + 1.6 * fibre + 3.0 * np.minimum(light, 1.5))[..., None]
for _ in range(120):
    x, y, r = rng.random() * W, rng.random() * H, 1.5 + 7 * rng.random() ** 3
    x0, x1, y0, y1 = int(max(0, x - 4 * r)), int(min(W, x + 4 * r)), int(max(0, y - 4 * r)), int(min(H, y + 4 * r))
    cut = np.s_[y0:y1, x0:x1]
    bare[cut] = lay(bare[cut], np.array([150, 104, 56.0]), (0.1 + 0.32 * rng.random()) * np.exp(-((X[cut] - x) ** 2 + (Y[cut] - y) ** 2) / r ** 2 * np.maximum(0.3, 1 + 0.4 * flake[cut])))
# A tide line, where it has once been wet.
wet = np.hypot((X - 0.93 * W) / 1.25, Y - 0.62 * H) - 0.245 * W + 16 * cloud + 4 * noise(120, 22, 1.4)
bare = lay(bare, np.array([158, 122, 74.0]), 0.3 * np.exp(-(wet / 5) ** 2) + 0.10 * step(0, -70, wet))
ink = lay(ink, np.array([92, 74, 50.0]), 0.12 * np.exp(-(wet / 6) ** 2))
bare = lay(bare, DIRT, np.maximum(np.clip(0.75 * soil, 0, 0.75), 0.22 * step(1.9, 3.2, grain + 0.5 * flake + 0.9 * patch)))

OUT.mkdir(parents=True, exist_ok=True)
for name, picture, quality in (('ink', ink, 62), ('bare', bare, 50)):
    file = OUT / f'{name}.webp'
    Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8)).save(file, quality=quality, method=6)
    print(file.name, W, H, file.stat().st_size // 1024, 'KB')
