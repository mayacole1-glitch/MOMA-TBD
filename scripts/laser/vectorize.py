"""Laser vectors from the charm SVGs: no bitmaps, every dot is a real circle.

  python3 scripts/laser/vectorize.py <dir with front.svg/back.svg> <name>

Writes <name>-front.{dxf,ai,svg} (CUT + ENGRAVE) and <name>-back.{dxf,ai,svg} (JIG + ENGRAVE).
Cut / jig: red RGB(255,0,0), 0.001 pt.  Engrave: black, filled circles (+ any lines).
"""
import io, re, sys
from pathlib import Path
import ezdxf

MM2PT = 72 / 25.4
K = 0.5522847498
HAIR_MM = 0.001 / MM2PT

def parse(svg):
    w, h = (float(x) for x in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg).groups())
    def group(gid):
        m = re.search(rf'<g id="{gid}".*?</g>', svg, re.S)
        if not m: return [], [], []
        g = m.group(0)
        polys, lines = [], []
        for el in re.findall(r'<path [^>]*>', g):
            d = re.search(r' d="([^"]+)"', el).group(1)
            n = [float(x) for x in re.findall(r'-?[\d.]+', d)]
            pts = list(zip(n[0::2], n[1::2]))
            sw = re.search(r'stroke-width="([\d.]+)"', el)
            (polys if d.strip().endswith('Z') else lines).append((pts, float(sw.group(1)) if sw else 0.12))
        circles = []
        for el in re.findall(r'<circle [^>]*>', g):
            cx, cy, r = (float(re.search(rf' {a}="([-\d.]+)"', el).group(1)) for a in ('cx', 'cy', 'r'))
            filled = 'fill="#000"' in el
            sw = re.search(r'stroke-width="([\d.]+)"', el)
            circles.append((cx, cy, r, filled, float(sw.group(1)) if sw else 0.12))
        return polys, lines, circles
    return w, h, group('cut'), group('engrave')

def write_dxf(path, w, h, cut, eng, cut_layer):
    doc = ezdxf.new('R12', setup=False)
    doc.layers.add(cut_layer, color=1)      # red
    doc.layers.add('ENGRAVE', color=7)      # black/white
    msp = doc.modelspace()
    Y = lambda p: (p[0], h - p[1])           # DXF is y-up
    polys, lines, circles = cut
    for pts, _ in polys: msp.add_polyline2d([Y(p) for p in pts], close=True, dxfattribs={'layer': cut_layer, 'color': 1})
    for cx, cy, r, *_ in circles: msp.add_circle(Y((cx, cy)), r, dxfattribs={'layer': cut_layer, 'color': 1})
    polys, lines, circles = eng
    for pts, _ in polys: msp.add_polyline2d([Y(p) for p in pts], close=True, dxfattribs={'layer': 'ENGRAVE'})
    for pts, _ in lines: msp.add_polyline2d([Y(p) for p in pts], dxfattribs={'layer': 'ENGRAVE'})
    for cx, cy, r, *_ in circles: msp.add_circle(Y((cx, cy)), r, dxfattribs={'layer': 'ENGRAVE'})
    doc.saveas(path)

def pdf_circle(P, cx, cy, r):
    k = r * K
    s = [P(cx + r, cy) + ' m']
    for a, b, c in [((cx + r, cy + k), (cx + k, cy + r), (cx, cy + r)), ((cx - k, cy + r), (cx - r, cy + k), (cx - r, cy)),
                    ((cx - r, cy - k), (cx - k, cy - r), (cx, cy - r)), ((cx + k, cy - r), (cx + r, cy - k), (cx + r, cy))]:
        s.append(f'{P(*a)} {P(*b)} {P(*c)} c')
    return s

def write_ai(path, w, h, cut, eng, title):
    W, H = w * MM2PT, h * MM2PT
    P = lambda x, y: f'{x * MM2PT:.4f} {H - y * MM2PT:.4f}'
    ops = []
    # engrave layer first (drawn under the cut line)
    polys, lines, circles = eng
    ops += ['q', '0 0 0 rg', '0 0 0 RG', '1 J', '1 j']
    for cx, cy, r, filled, sw in circles:
        ops += pdf_circle(P, cx, cy, r) + ['h f' if filled else f'{sw * MM2PT:.4f} w h S']
    for pts, sw in lines:
        ops += [f'{sw * MM2PT:.4f} w', P(*pts[0]) + ' m'] + [P(*p) + ' l' for p in pts[1:]] + ['S']
    for pts, sw in polys:
        ops += [P(*pts[0]) + ' m'] + [P(*p) + ' l' for p in pts[1:]] + ['h f']
    ops += ['Q', 'q', '1 0 0 RG', '0.001 w', '1 j', '1 J']
    polys, lines, circles = cut
    for pts, _ in polys: ops += [P(*pts[0]) + ' m'] + [P(*p) + ' l' for p in pts[1:]] + ['h S']
    for cx, cy, r, *_ in circles: ops += pdf_circle(P, cx, cy, r) + ['h S']
    ops.append('Q')
    stream = '\n'.join(ops).encode()
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {W:.4f} {H:.4f}] /ArtBox [0 0 {W:.4f} {H:.4f}] /Contents 4 0 R /Resources << >> >>'.encode(),
            b'<< /Length %d >>\nstream\n' % len(stream) + stream + b'\nendstream',
            f'<< /Title ({title}) /Creator (Invisible Thread) >>'.encode()]
    out = io.BytesIO(); out.write(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); offs = []
    for i, o in enumerate(objs, 1):
        offs.append(out.tell()); out.write(f'{i} 0 obj\n'.encode() + o + b'\nendobj\n')
    x = out.tell(); out.write(f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode())
    for o in offs: out.write(f'{o:010d} 00000 n \n'.encode())
    out.write(f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n{x}\n%%EOF\n'.encode())
    Path(path).write_bytes(out.getvalue())

def write_svg(path, w, h, cut, eng, cut_layer):
    f = lambda v: f'{v:.3f}'.rstrip('0').rstrip('.')
    e = []
    polys, lines, circles = eng
    for cx, cy, r, filled, sw in circles:
        e.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}"' + (' fill="#000000"/>' if filled else f' fill="none" stroke="#000000" stroke-width="{sw}"/>'))
    for pts, sw in lines:
        e.append(f'<polyline points="{" ".join(f(x) + "," + f(y) for x, y in pts)}" fill="none" stroke="#000000" stroke-width="{sw}" stroke-linecap="round"/>')
    c = []
    polys2, _, circles2 = cut
    for pts, _ in polys2: c.append(f'<polygon points="{" ".join(f(x) + "," + f(y) for x, y in pts)}"/>')
    for cx, cy, r, *_ in circles2: c.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}"/>')
    Path(path).write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{f(w)}mm" height="{f(h)}mm" viewBox="0 0 {f(w)} {f(h)}">
  <g id="ENGRAVE">
    {chr(10).join(e)}
  </g>
  <g id="{cut_layer}" fill="none" stroke="#FF0000" stroke-width="{HAIR_MM:.6f}">
    {chr(10).join(c)}
  </g>
</svg>
''')

def main(src, name):
    src = Path(src)
    for side, cut_layer in [('front', 'CUT'), ('back', 'JIG')]:
        w, h, cut, eng = parse((src / f'{side}.svg').read_text())
        if side == 'back':   # the jig is only the outline; no key-ring hole needed
            cut = (cut[0], cut[1], [])
        write_dxf(src / f'{name}-{side}.dxf', w, h, cut, eng, cut_layer)
        write_ai(src / f'{name}-{side}.ai', w, h, cut, eng, f'{name} {side}')
        write_svg(src / f'{name}-{side}.svg', w, h, cut, eng, cut_layer)
        print(f'{name}-{side}: {w:.2f} x {h:.2f} mm, {len(eng[2])} engrave circles, {len(eng[1])} lines')

if __name__ == '__main__':
    main(*sys.argv[1:3])
