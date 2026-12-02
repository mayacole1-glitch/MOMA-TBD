# Fiber-laser files for the shooting-star keychain

Each folder is one sample visitor (all 7 stops visited). All files share the same artboard: the star's bounding box, 62.05 × 55.02 mm, top-left origin. Line them up by that box and they register.

| File | What it is | How to use it |
|---|---|---|
| `*-cut.ai` | Star outline plus key-ring hole. Stroke RGB 255/0/0, 0.001 pt, no fill | Cut pass |
| `*-front-flower.jpg` | Flower halftone. Black = engrave. 1000 dpi, 1-bit black/white | Engrave the front **before** cutting |
| `*-back-constellation.jpg` | Constellation, **already mirrored** for the flipped star. 1000 dpi | Engrave after flipping the star left↔right |
| `*-jig.ai` | Mirrored outline (same red hairline) | Cut from scrap to make a pocket that holds the flipped star |
| `preview-alignment.png` | Visual check only (thick red line) | Don't send to the laser |
| `route.json` | The works behind the constellation | Reference |

Order: engrave front → cut → cut jig in scrap (do not move the scrap) → drop star in face-down → engrave back.

If your software ignores the JPG's dpi, set the image size to **62.05 × 55.02 mm**.

Regenerate (or make another sample visitor: dreamer, builder, host):

    npm run laser:files --visitor=dreamer
