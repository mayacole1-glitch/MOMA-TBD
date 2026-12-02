#!/usr/bin/env python3
"""
Turn the keychain image into a tone map the app can halftone for the laser.

    python3 scripts/art/charm-image.py data/art/flower-halftone.webp

The source is already a halftone, so we blur away its dots first (otherwise
re-halftoning creates moire), then store a small grayscale map:
src/data/charm-image-tone.json  ->  { w, h, data: base64 bytes, 0 = white, 255 = black }
Requires Pillow (pip install pillow). Only needed when the image changes.
"""
import base64, json, sys
from PIL import Image, ImageFilter, ImageOps

src = sys.argv[1] if len(sys.argv) > 1 else 'data/art/flower-halftone.webp'
im = ImageOps.grayscale(Image.open(src))
dot_pitch_px = im.width / 110  # the source has roughly 110 dots across
smooth = im.filter(ImageFilter.GaussianBlur(radius=dot_pitch_px * 0.7))
w = 220
small = ImageOps.autocontrast(smooth.resize((w, round(w * im.height / im.width)), Image.LANCZOS), cutoff=1)
dark = bytes(255 - v for v in small.tobytes())
json.dump({'w': small.width, 'h': small.height, 'data': base64.b64encode(dark).decode()},
          open('src/data/charm-image-tone.json', 'w'))
print('wrote src/data/charm-image-tone.json', small.size)
