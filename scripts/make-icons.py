"""Regenerate every logo file from docs/brand/lotus-logo-original.png.

    pip install pillow numpy
    python scripts/make-icons.py

Writes src/assets/logo.png (in-app, transparent) and the favicon, home-screen and app icons in public/.
The original is cropped to its circle and cut out of its white background.
"""
import os
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs/brand/lotus-logo-original.png')
CX, CY, HALF = 767, 474, 432   # centre of the circle and half the crop size, in the original's pixels
BG = 254.0                     # the original's near-white background

src = Image.open(SRC).convert('RGB')
a = np.array(src.crop((CX - HALF, CY - HALF, CX + HALF, CY + HALF))).astype(float)
alpha = np.clip((BG - a).max(axis=2) / BG, 0, 1)
alpha = np.where(alpha < 0.03, 0, alpha)
rgb = np.clip((a - BG * (1 - alpha[..., None])) / np.maximum(alpha, 1e-6)[..., None], 0, 255)
logo = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')


def out(*parts):
    path = os.path.join(ROOT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    return path


def disc(size):
    """Logo on a white disc with a transparent corner: readable on dark browser tabs."""
    big = size * 4
    canvas = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    ImageDraw.Draw(canvas).ellipse((0, 0, big, big), fill=(255, 255, 255, 255))
    canvas.alpha_composite(logo.resize((big, big), Image.LANCZOS))
    return canvas.resize((size, size), Image.LANCZOS)


def tile(size, scale):
    """Logo centred on an opaque white square (home-screen icons)."""
    t = Image.new('RGBA', (size, size), (255, 255, 255, 255))
    lg = logo.resize((int(size * scale),) * 2, Image.LANCZOS)
    t.alpha_composite(lg, ((size - lg.width) // 2,) * 2)
    return t.convert('RGB')


# 288 px is sharp up to the 96 px login logo on a 3x screen; a 128-colour palette keeps it near 7 KB with no visible loss.
logo.resize((288, 288), Image.LANCZOS).quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(out('src/assets/logo.png'), optimize=True)
disc(32).save(out('public/favicon-32.png'), optimize=True)
disc(48).save(out('public/favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])
tile(180, 0.86).save(out('public/apple-touch-icon.png'), optimize=True)
tile(192, 0.86).save(out('public/icon-192.png'), optimize=True)
tile(512, 0.86).save(out('public/icon-512.png'), optimize=True)
tile(512, 0.70).save(out('public/icon-maskable-512.png'), optimize=True)   # inside the 80% safe zone
tile(120, 0.94).save(out('docs/brand/google-consent-logo-120.png'), optimize=True)   # upload by hand: see SETUP.md
print('done')
