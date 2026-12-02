"""Turn a star's front/back SVGs into fiber-laser files.

  python3 scripts/laser/make_files.py <dir-with-front.svg-and-back.svg> <name>

Writes, all on the same artboard (the star's bounding box, top-left origin):
  <name>-cut.ai        red RGB(255,0,0) 0.001 pt hairline: star outline + key-ring hole
  <name>-jig.ai        the same outline mirrored, for cutting a flip jig from scrap
  <name>-front-flower.jpg        engrave bitmap, black = engrave, 1000 dpi
  <name>-back-constellation.jpg  engrave bitmap, already mirrored for the flipped star
The .ai files are PDF-compatible Illustrator files (plain vector paths, no fills).
"""
import io, re, subprocess, sys, json
from pathlib import Path

DPI = 1000
MM2PT = 72 / 25.4
K = 0.5522847498  # circle → bezier

def parse_svg(svg):
    w, h = (float(x) for x in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg).groups())
    cut = re.search(r'<g id="cut".*?</g>', svg, re.S).group(0)
    polys = []
    for d in re.findall(r'<path d="([^"]+)"', cut):
        nums = [float(n) for n in re.findall(r'-?[\d.]+', d)]
        polys.append(list(zip(nums[0::2], nums[1::2])))
    circles = [tuple(map(float, c)) for c in re.findall(r'<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)"', cut)]
    return w, h, polys, circles

def write_ai(path, w, h, polys, circles, title):
    W, H = w * MM2PT, h * MM2PT
    P = lambda x, y: f'{x * MM2PT:.4f} {H - y * MM2PT:.4f}'
    ops = ['q', '1 0 0 RG', '0.001 w', '1 j', '1 J']
    for poly in polys:
        ops.append(P(*poly[0]) + ' m')
        ops += [P(*p) + ' l' for p in poly[1:]]
        ops.append('h S')
    for cx, cy, r in circles:
        k = r * K
        ops.append(P(cx + r, cy) + ' m')
        for (a, b, c) in [((cx + r, cy + k), (cx + k, cy + r), (cx, cy + r)),
                          ((cx - k, cy + r), (cx - r, cy + k), (cx - r, cy)),
                          ((cx - r, cy - k), (cx - k, cy - r), (cx, cy - r)),
                          ((cx + k, cy - r), (cx + r, cy - k), (cx + r, cy))]:
            ops.append(f'{P(*a)} {P(*b)} {P(*c)} c')
        ops.append('h S')
    ops.append('Q')
    stream = '\n'.join(ops).encode()
    objs = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {W:.4f} {H:.4f}] /ArtBox [0 0 {W:.4f} {H:.4f}] /TrimBox [0 0 {W:.4f} {H:.4f}] /Contents 4 0 R /Resources << >> >>'.encode(),
        b'<< /Length %d >>\nstream\n' % len(stream) + stream + b'\nendstream',
        f'<< /Title ({title}) /Creator (Invisible Thread) >>'.encode(),
    ]
    out = io.BytesIO()
    out.write(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
    offs = []
    for i, o in enumerate(objs, 1):
        offs.append(out.tell())
        out.write(f'{i} 0 obj\n'.encode() + o + b'\nendobj\n')
    xref = out.tell()
    out.write(f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode())
    for o in offs:
        out.write(f'{o:010d} 00000 n \n'.encode())
    out.write(f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())
    Path(path).write_bytes(out.getvalue())

def engrave_only(svg, w, h):
    """Drop the cut layer; white background; exact pixel size at DPI."""
    W, H = round(w / 25.4 * DPI), round(h / 25.4 * DPI)
    svg = re.sub(r'<g id="cut".*?</g>', '', svg, flags=re.S)
    svg = re.sub(r'<\?xml[^>]*>', '', svg)
    svg = re.sub(r'width="[\d.]+mm" height="[\d.]+mm"', f'width="{W}" height="{H}" preserveAspectRatio="none"', svg, count=1)
    svg = svg.replace('<title>', f'<rect x="0" y="0" width="{w}" height="{h}" fill="#fff"/><title>', 1)
    return svg, W, H

def main(src, name):
    src = Path(src)
    renders = []
    for side, label in [('front', 'front-flower'), ('back', 'back-constellation')]:
        svg = (src / f'{side}.svg').read_text()
        w, h, polys, circles = parse_svg(svg)
        if side == 'front':
            write_ai(src / f'{name}-cut.ai', w, h, polys, circles, f'{name} cut')
        else:
            write_ai(src / f'{name}-jig.ai', w, h, polys, circles, f'{name} flip jig (mirrored)')
        esvg, W, H = engrave_only(svg, w, h)
        (src / f'_{side}-engrave.svg').write_text(esvg)
        renders.append({'svg': str(src / f'_{side}-engrave.svg'), 'png': str(src / f'_{side}.png'),
                        'jpg': str(src / f'{name}-{label}.jpg'), 'W': W, 'H': H, 'mm': [w, h]})
    subprocess.run(['node', str(Path(__file__).with_name('rasterize.mjs')), json.dumps(renders)], check=True)
    from PIL import Image
    for r in renders:
        im = Image.open(r['png']).convert('L').point(lambda v: 0 if v < 128 else 255)  # pure black/white
        im.save(r['jpg'], 'JPEG', quality=100, subsampling=0, dpi=(DPI, DPI))
        Path(r['png']).unlink(); Path(r['svg']).unlink()
        print(f"{Path(r['jpg']).name}: {r['W']}x{r['H']} px @ {DPI} dpi = {r['mm'][0]:.2f} x {r['mm'][1]:.2f} mm")

if __name__ == '__main__':
    main(*sys.argv[1:3])
