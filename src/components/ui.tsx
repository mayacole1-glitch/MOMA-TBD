import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { slabPoint } from '../lib/floorplan';
import { buildSky } from '../lib/starfield';
import type { Artwork, RouteStop } from '../lib/types';

/* Shared pieces of the Invisible Thread UI. Markup and inline styles follow the team's
   static design files (01-opening.html … 23-card.html). */

export const GREEK = 'αβγδεζηθικλμνξοπ';
export const MONO = 'var(--font-mono)';

/** Four-point sparkle centred on (x, y) with radius r. */
export const sparkle = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

/** Rounded square centred on (x, y); r matches a sparkle of the same weight. */
export function squarePath(x: number, y: number, r: number) {
  const f = (n: number) => +n.toFixed(2);
  const h = r * 0.67, k = f(h * 0.45), L = f(x - h), R = f(x + h), T = f(y - h), B = f(y + h);
  return `M${f(L + k)} ${T}H${f(R - k)}Q${R} ${T} ${R} ${f(T + k)}V${f(B - k)}Q${R} ${B} ${f(R - k)} ${B}H${f(L + k)}Q${L} ${B} ${L} ${f(B - k)}V${f(T + k)}Q${L} ${T} ${f(L + k)} ${T}Z`;
}
export const SPARKLE_24 = 'M12 0C12.8 7 17 11.2 24 12C17 12.8 12.8 17 12 24C11.2 17 7 12.8 0 12C7 11.2 11.2 7 12 0Z';

/** The stage: background, shared gradients and filters, and the star field. */
export function Stage({ children }: { children: ReactNode }) {
  const sky = useMemo(() => buildSky(430, 900), []);
  const stops = (list: [string, string, string?][]) => list.map(([o, c, op]) => <stop key={o} offset={o} stopColor={c} stopOpacity={op} />);
  return (
    <div className="stage" onScroll={(e) => { e.currentTarget.scrollTop = 0; e.currentTarget.scrollLeft = 0; }}>
      <svg aria-hidden width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <linearGradient id="cV" x1="0" y1="0" x2="0" y2="1">{stops([['0', '#ffffff'], ['.2', '#e8efff'], ['.42', '#8ea3cf'], ['.5', '#161c34'], ['.55', '#2c3145'], ['.66', '#e9e0d0'], ['.82', '#ffffff'], ['1', '#b4c0da']])}</linearGradient>
          <linearGradient id="cD" x1="0" y1="0" x2="1" y2="1">{stops([['0', '#ffffff'], ['.22', '#dfe8ff'], ['.4', '#7f93c2'], ['.47', '#121729'], ['.53', '#3a3f53'], ['.66', '#efe6d6'], ['.8', '#ffffff'], ['1', '#9fb0d4']])}</linearGradient>
          <linearGradient id="iri" x1="0" y1="0" x2="1" y2="1">{stops([['0', '#a9c2ff'], ['1', '#a9c2ff']])}</linearGradient>
          <linearGradient id="liq" x1="0" y1="0" x2="0.35" y2="1">{stops([['0', '#ffffff'], ['.16', '#cfd7ee'], ['.36', '#3b4258'], ['.5', '#0b0e18'], ['.68', '#8d94ab'], ['.84', '#f3f5fb'], ['1', '#5d6479']])}</linearGradient>
          <radialGradient id="tint" cx=".5" cy=".5" r=".5">{stops([['0', '#ffd1f0', '.9'], ['.45', '#a7c8ff', '.45'], ['1', '#a7c8ff', '0']])}</radialGradient>
          <linearGradient id="fadeH" x1="0" y1="0" x2="1" y2="0">{stops([['0', '#ffffff', '0'], ['.5', '#ffffff'], ['1', '#ffffff', '0']])}</linearGradient>
          <linearGradient id="fadeV" x1="0" y1="0" x2="0" y2="1">{stops([['0', '#ffffff', '0'], ['.5', '#ffffff'], ['1', '#ffffff', '0']])}</linearGradient>
          <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" /></filter>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <radialGradient id="halo">{stops([['0', '#7d8cff', '.45'], ['1', '#7d8cff', '0']])}</radialGradient>
        </defs>
      </svg>
      <svg aria-hidden width="430" height="900" viewBox="0 0 430 900" style={{ position: 'absolute', left: -20, top: -28, pointerEvents: 'none', animation: 'float 24s ease-in-out infinite' }}>
        <path d={sky.lines} fill="none" stroke="#ffffff" strokeOpacity=".07" strokeWidth=".6" />
        <path d={sky.small} stroke="#ffffff" strokeOpacity=".28" strokeWidth="1" strokeLinecap="round" />
        <path d={sky.medium} stroke="#ffffff" strokeOpacity=".45" strokeWidth="1.5" strokeLinecap="round" />
        <path d={sky.large} stroke="#ffffff" strokeOpacity=".6" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      {children}
    </div>
  );
}

export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <button aria-label={label} className="gl" onClick={onClick}
      style={{ width: 44, height: 44, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ECEFF6', flex: 'none' }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
    </button>
  );
}

const YS = [20, 9, 18, 7, 19, 10];
/** The little constellation that fills in as you go: `done` stars are lit, the last lit one is biggest. */
export function Progress({ n, done, width, pad, label, style }: { n: number; done: number; width: number; pad: number; label: string; style?: CSSProperties }) {
  const pts = Array.from({ length: n }, (_, i) => [+(pad + (i * (width - 2 * pad)) / Math.max(1, n - 1)).toFixed(1), YS[i % 6]] as const);
  const lit = pts.slice(0, done);
  return (
    <svg role="img" aria-label={label} width={width} height="30" viewBox={`0 0 ${width} 30`} style={style}>
      <path d={lit.length ? 'M' + lit.map(([x, y]) => `${x} ${y}`).join('L') : 'M0 0'} fill="none" stroke="url(#iri)" strokeWidth="1.2" />
      <path d={pts.slice(done).map(([x, y]) => `M${x} ${y - 2}a2 2 0 1 0 .01 0`).join('') || 'M0 0'} fill="#ECEFF6" fillOpacity=".3" />
      <path d={lit.map(([x, y], i) => sparkle(x, y, i === lit.length - 1 ? 8 : 5)).join('') || 'M0 0'} fill="#ffffff" style={{ filter: 'drop-shadow(0 0 5px #a9c2ff)' }} />
    </svg>
  );
}

/** Top bar of a question step: back button and the six-star progress, as in 02-color.html. */
export function StepBar({ step, total, onBack }: { step: number; total: number; onBack: () => void }) {
  return (
    <div style={{ position: 'absolute', top: 50, left: 18, right: 26, display: 'flex', alignItems: 'center', gap: 14, zIndex: 2 }}>
      <BackButton onClick={onBack} />
      <Progress n={total} done={step + 1} width={160} pad={10} label={`Prompt ${step + 1} of ${total}`} style={{ position: 'absolute', left: '50%', top: 7, marginLeft: -76, flex: 'none' }} />
    </div>
  );
}

/** Terminal-style glass panel with scanlines. */
export const TERMINAL: CSSProperties = { position: 'relative', overflow: 'hidden', fontFamily: MONO, background: 'linear-gradient(180deg,rgba(150,190,255,.07),rgba(150,190,255,.02))' };
export const Scanlines = ({ opacity = 0.045 }: { opacity?: number }) => (
  <div aria-hidden style={{ position: 'absolute', inset: 0, background: `repeating-linear-gradient(180deg,transparent 0 3px,rgba(190,215,255,${opacity}) 3px 4px)`, pointerEvents: 'none' }} />
);
export const Led = () => <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#bfe0ff', boxShadow: '0 0 8px #bfe0ff', animation: 'blink 1.6s ease-in-out infinite' }} />;

/** A swatch for a work: its image, or a soft gradient from its id when there is no image. */
export function swatch(a: Artwork | undefined): CSSProperties {
  if (a?.image) return { backgroundImage: `url(${a.image})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundColor: '#111' };
  let h = 0;
  for (const c of a?.id ?? 'x') h = (h * 31 + c.charCodeAt(0)) % 360;
  return { background: `radial-gradient(circle at 30% 28%,hsl(${h} 45% 80%) 0%,hsl(${(h + 40) % 360} 40% 45%) 38%,hsl(${h} 30% 10%) 100%)` };
}

const SLABS = 'M14 16L290 6L324 58L48 68ZM14 88L290 78L324 130L48 140ZM14 160L290 150L324 202L48 212ZM14 232L290 222L324 274L48 284ZM14 304L290 294L324 346L48 356Z';
/** Route points on the stacked floors, in route order. */
export function routePoints(route: RouteStop[], art: (id: string) => Artwork | undefined): [number, number][] {
  const pts = route.map((s) => { const a = art(s.artworkId); return { floor: a?.floor ?? 3, at: slabPoint(a?.floor ?? null, a?.gallery ?? null, s.artworkId) }; });
  // Works in neighbouring galleries would sit on top of each other at this size, so the stars on
  // each floor are spaced out along the floor, keeping their west-to-east order.
  for (const f of new Set(pts.map((p) => p.floor))) {
    const on = pts.filter((p) => p.floor === f).sort((a, b) => a.at[0] - b.at[0]);
    const span = on.length > 1 ? on[on.length - 1].at[0] - on[0].at[0] : 0, need = (on.length - 1) * 34;
    if (on.length < 2 || span >= need) continue;
    const width = Math.min(230, need), mid = Math.min(300 - width / 2, Math.max(50 + width / 2, (on[0].at[0] + on[on.length - 1].at[0]) / 2));
    const k = Math.min(4, Math.max(0, 5 - f)), top = 16 + 72 * k;
    on.forEach((p, i) => {
      const x = mid - width / 2 + (width * i) / (on.length - 1);
      const y = top + 14 + (i % 2 ? 30 : 8) + ((p.at[1] - top) % 8) - (x - 14) * 0.036; // zig-zag inside the slab
      p.at = [Math.round(x), Math.round(y)];
    });
  }
  return pts.map((p) => p.at);
}
/** The stacked-floor map (14-route.html and 18-star-lit.html). `children` draws the route on top. */
export function FloorStack({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg role="img" aria-label={label} width="338" height="366" viewBox="0 0 342 370">
      <path d={SLABS} fill="#ECEFF6" fillOpacity=".03" stroke="#ECEFF6" strokeOpacity=".14" />
      <g style={{ fontFamily: MONO }} fontSize="10" fill="#ECEFF6" fillOpacity=".5" textAnchor="end">
        {[5, 4, 3, 2, 1].map((f, k) => <text key={f} x="342" y={22 + 72 * k}>fl {f}</text>)}
      </g>
      {children}
    </svg>
  );
}

/** The design's ten constellation points; a route of n works uses n of them, spread evenly. */
const CONSTELLATION: [number, number][] = [[60, 40], [128, 72], [196, 52], [262, 104], [176, 138], [78, 196], [156, 232], [240, 214], [104, 306], [214, 330]];
export function constellationPoints(n: number): [number, number][] {
  if (n >= 10) return Array.from({ length: n }, (_, i) => CONSTELLATION[i % 10]);
  return Array.from({ length: n }, (_, i) => CONSTELLATION[Math.round((i * 9) / Math.max(1, n - 1))]);
}
export const pathThrough = (pts: [number, number][]) => (pts.length ? 'M' + pts.map(([x, y]) => `${x} ${y}`).join('L') : 'M0 0');
