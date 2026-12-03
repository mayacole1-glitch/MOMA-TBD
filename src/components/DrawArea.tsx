import { useRef, useState } from 'react';

type Pt = [number, number];
/** Drawing area from 04-draw.html: glowing strokes on glass. Reports a small PNG (dark on white) for Claude. */
export function DrawArea({ color, onChange }: { color: string; onChange: (png: string | undefined) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const live = useRef<Pt[][]>([]);
  const pos = (e: React.PointerEvent): Pt => {
    const r = svg.current!.getBoundingClientRect();
    return [+(((e.clientX - r.left) / r.width) * 342).toFixed(1), +(((e.clientY - r.top) / r.height) * 342).toFixed(1)];
  };
  const emit = (all: Pt[][]) => {
    if (!all.length) return onChange(undefined);
    const c = document.createElement('canvas');
    c.width = c.height = 384;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 384, 384);
    g.strokeStyle = '#111'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const s of all) { g.beginPath(); s.forEach(([x, y], i) => (i ? g.lineTo((x * 384) / 342, (y * 384) / 342) : g.moveTo((x * 384) / 342, (y * 384) / 342))); if (s.length === 1) g.lineTo((s[0][0] * 384) / 342 + 0.1, (s[0][1] * 384) / 342); g.stroke(); }
    onChange(c.toDataURL('image/png'));
  };
  const d = (s: Pt[]) => 'M' + s.map(([x, y]) => `${x} ${y}`).join('L') + (s.length === 1 ? 'h.01' : '');
  return (
    <>
      <svg ref={svg} role="img" aria-label="Drawing area" width="338" height="338" viewBox="0 0 342 342" className="gl" style={{ touchAction: 'none', borderRadius: 28, cursor: 'crosshair' }}
        onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); live.current = [...live.current, [pos(e)]]; setStrokes(live.current); }}
        onPointerMove={(e) => { if (!e.buttons || !live.current.length) return; const all = live.current.slice(); all[all.length - 1] = [...all[all.length - 1], pos(e)]; live.current = all; setStrokes(all); }}
        onPointerUp={() => emit(live.current)}>
        <path d="M171 0V342M0 171H342" stroke="#ECEFF6" strokeOpacity=".06" />
        <circle cx="171" cy="171" r="120" fill="none" stroke="#ECEFF6" strokeOpacity=".06" strokeDasharray="2 6" />
        {strokes.map((s, i) => <path key={i} d={d(s)} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 8px ${color})` }} />)}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="gbtn" type="button" onClick={() => { live.current = []; setStrokes([]); emit([]); }}>Clear</button>
      </div>
    </>
  );
}
