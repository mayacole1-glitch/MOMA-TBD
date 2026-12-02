import type { Artwork, RouteStop, SharedStop, ShapeStyle } from '../types';
import { f, pathD, seededRandom, type Pt } from './geom';
import { svgDocument } from './svgdoc';

/**
 * Keychain charm: a "sun medallion" cut from metal.
 * The outline is one polar curve r(θ), so the cut path is always a single,
 * closed, non-self-intersecting shape, whatever the parameters.
 *
 * Parameters are plain numbers/categories so Claude can choose them later
 * (Phase 6) — Claude never writes SVG; this function does.
 */
export type Ornament = 'dots' | 'rings' | 'star' | 'none';

export interface CharmRay {
  style: ShapeStyle; // geometric → sharp, organic → scalloped, textile → braided, figurative → rounded lobe
  length: number; // 0..1, from match strength
  kind: 'completed' | 'skipped';
  shared: boolean; // a shared stop adds a fine spur
}

export interface CharmParams {
  rays: CharmRay[];
  diameter: number; // mm, overall (28–42)
  core: number; // 0.4–0.7, solid centre as a fraction of the radius
  rayWidth: number; // 0.45–1, how much of each sector a ray fills
  asymmetry: number; // 0–0.25, from the wish word
  asymmetryAngle: number; // degrees
  rotation: number; // degrees, of the ray pattern
  ornament: Ornament; // engraved centre
  ornamentDensity: number; // 0–1
  edgeWobble: number; // 0–1, hand-cut feel on the rim
}

export interface Charm {
  params: CharmParams;
  caption: string;
  svg: string;
  outline: Pt[];
}

const TAB_HALF = (22 * Math.PI) / 180; // keyring tab occupies ±22° at the top
const TOP = -Math.PI / 2;

function profile(style: ShapeStyle, u: number, half: number): number {
  const x = Math.abs(u) / half; // 0 at ray centre, 1 at ray edge
  if (x >= 1) return 0;
  switch (style) {
    case 'geometric': return 1 - x;
    case 'organic': return Math.sqrt(1 - x * x) * 0.85;
    case 'textile': return (1 - Math.pow(x, 1.6)) * (0.88 + 0.12 * Math.cos(x * Math.PI * 3)) * 0.92; // gentle twisted-rope ripple
    case 'figurative': return Math.pow(Math.cos((x * Math.PI) / 2), 0.55) * 0.9;
  }
}

export function charmOutline(p: CharmParams, samples = 1440): Pt[] {
  const R = p.diameter / 2;
  const tabR = R * p.core + 6; // tab reaches past the core so the hole sits in solid metal
  const base = R * p.core;
  const n = Math.max(p.rays.length, 1);
  const span = 2 * Math.PI - 2 * TAB_HALF; // rays avoid the tab
  const sector = span / n;
  // Rotation shifts which ray sits where (rays never cross into the keyring tab).
  const shift = Math.round((p.rotation / 360) * n) % n;
  const asymA = (p.asymmetryAngle * Math.PI) / 180;
  const wob = seededRandom('wobble' + p.rays.length + p.diameter);
  const wobPhase = [wob() * 6, wob() * 6];

  const pts: Pt[] = [];
  for (let i = 0; i < samples; i++) {
    const th = TOP + (i / samples) * 2 * Math.PI;
    const fromTop = Math.atan2(Math.sin(th - TOP), Math.cos(th - TOP)); // −π..π, 0 at top
    let r = base;

    if (Math.abs(fromTop) < TAB_HALF) {
      // Keyring tab: smooth rounded bump at the top.
      const x = fromTop / TAB_HALF;
      r = base + (tabR - base) * Math.pow(Math.cos((x * Math.PI) / 2), 0.7);
    } else {
      const s = (fromTop > 0 ? fromTop - TAB_HALF : fromTop + 2 * Math.PI - TAB_HALF) % span;
      const k = Math.min(n - 1, Math.floor(s / sector));
      const u = s - (k + 0.5) * sector;
      const ray = p.rays[(k + shift) % n];
      const half = (sector * p.rayWidth) / 2;
      if (ray) {
        if (ray.kind === 'skipped') {
          // Dark star: a notch into the rim.
          const x = Math.abs(u) / half;
          if (x < 1) r = base - base * 0.14 * Math.cos((x * Math.PI) / 2);
        } else {
          const len = (R - base) * (0.35 + 0.65 * Math.max(0, Math.min(1, ray.length)));
          r = base + len * profile(ray.style, u, half);
          if (ray.shared && Math.abs(u) < half * 0.08) r = Math.max(r, base + len + 2.2 * (1 - Math.abs(u) / (half * 0.08)));
        }
      }
      r *= 1 + p.asymmetry * Math.cos(th - asymA);
      r += p.edgeWobble * 0.25 * Math.sin(th * 23 + wobPhase[0]) * Math.sin(th * 7 + wobPhase[1]);
    }
    pts.push([R + 4 + Math.cos(th) * r, R + 8 + Math.sin(th) * r]);
  }
  return pts;
}

function ornamentElements(p: CharmParams, c: Pt): string[] {
  const R = (p.diameter / 2) * p.core;
  const out: string[] = [];
  const completed = p.rays.filter((r) => r.kind === 'completed').length;
  switch (p.ornament) {
    case 'dots': {
      const rings = 1 + Math.round(p.ornamentDensity * 2);
      for (let ring = 1; ring <= rings; ring++) {
        const rr = (R * 0.75 * ring) / (rings + 0.5);
        const count = Math.max(completed, 3) * ring;
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2;
          out.push(`<circle cx="${f(c[0] + Math.cos(a) * rr)}" cy="${f(c[1] + Math.sin(a) * rr)}" r="0.28" fill="#000" stroke="none"/>`);
        }
      }
      break;
    }
    case 'rings':
      for (let k = 1; k <= 2 + Math.round(p.ornamentDensity * 3); k++) {
        out.push(`<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f((R * 0.8 * k) / (3 + p.ornamentDensity * 3))}"/>`);
      }
      break;
    case 'star': {
      // Dot-matrix star, like the stars engraved on the card.
      const arms = Math.max(completed, 4);
      for (let k = 0; k < arms * 2; k++) {
        const a = (k / (arms * 2)) * Math.PI * 2 - Math.PI / 2;
        const len = k % 2 === 0 ? R * 0.7 : R * 0.35;
        for (let d = 1; d <= 4; d++) {
          out.push(`<circle cx="${f(c[0] + Math.cos(a) * len * (d / 4))}" cy="${f(c[1] + Math.sin(a) * len * (d / 4))}" r="0.3" fill="#000" stroke="none"/>`);
        }
      }
      out.push(`<circle cx="${f(c[0])}" cy="${f(c[1])}" r="0.5" fill="#000" stroke="none"/>`);
      break;
    }
    case 'none':
      break;
  }
  return out;
}

export function charmSvg(p: CharmParams, caption = ''): { svg: string; outline: Pt[] } {
  const R = p.diameter / 2;
  const outline = charmOutline(p);
  const c: Pt = [R + 4, R + 8];
  const hole: Pt = [c[0], c[1] - (R * p.core + 6) + 2.6]; // 2.6 mm from the tab tip
  const w = p.diameter * (1 + p.asymmetry) + 8;
  const h = p.diameter * (1 + p.asymmetry) + 16;
  const svg = svgDocument(w, h, [
    { id: 'cut', elements: [`<path d="${pathD(outline, true)}"/>`, `<circle cx="${f(hole[0])}" cy="${f(hole[1])}" r="1.6"/>`] },
    { id: 'engrave', elements: ornamentElements(p, c) },
  ], `Invisible Thread — charm${caption ? ': ' + caption.replace(/[<&]/g, '') : ''}`);
  return { svg, outline };
}

// ---------------- parameters from a route (deterministic; Claude can override) ----------------

const ORNAMENT_FOR_STYLE: Record<ShapeStyle, Ornament> = { geometric: 'star', organic: 'rings', textile: 'dots', figurative: 'dots' };

export function charmParamsFromRoute(stops: RouteStop[], artworks: Map<string, Artwork>, opts: { wish?: string | null; seed: string; sharedStops?: SharedStop[] }): CharmParams {
  const rand = seededRandom('charm:' + opts.seed);
  const shared = new Set((opts.sharedStops ?? []).map((s) => s.artworkId));
  const rays: CharmRay[] = stops
    .filter((s) => s.status !== 'upcoming')
    .map((s) => ({
      style: artworks.get(s.artworkId)?.shapeStyle ?? 'organic',
      length: s.matchStrength ?? 0.6,
      kind: s.status === 'skipped' ? 'skipped' : 'completed',
      shared: shared.has(s.artworkId),
    }));
  const styles = rays.filter((r) => r.kind === 'completed').map((r) => r.style);
  const dominant = (['geometric', 'organic', 'textile', 'figurative'] as ShapeStyle[])
    .map((s) => [s, styles.filter((x) => x === s).length] as const)
    .sort((a, b) => b[1] - a[1])[0][0];
  // The wish word sets how lopsided and how ornamented the charm is (a stable hash of the word).
  const wish = (opts.wish ?? '').toLowerCase();
  const wishHash = [...wish].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return {
    rays,
    diameter: 30 + Math.min(rays.length, 12) * 0.8,
    core: dominant === 'geometric' ? 0.46 : dominant === 'figurative' ? 0.6 : 0.52,
    rayWidth: dominant === 'organic' || dominant === 'figurative' ? 0.92 : 0.7,
    asymmetry: wish ? 0.04 + ((wishHash % 100) / 100) * 0.14 : 0,
    asymmetryAngle: wishHash % 360,
    rotation: rand() * 360,
    ornament: ORNAMENT_FOR_STYLE[dominant],
    ornamentDensity: Math.min(1, wish.length / 10),
    edgeWobble: dominant === 'organic' || dominant === 'textile' ? 0.6 : 0.15,
  };
}

const STYLE_WORD: Record<ShapeStyle, string> = { geometric: 'sharp', organic: 'scalloped', textile: 'braided', figurative: 'rounded' };

export function charmCaption(p: CharmParams, wish?: string | null): string {
  const done = p.rays.filter((r) => r.kind === 'completed');
  const counts = (['geometric', 'organic', 'textile', 'figurative'] as ShapeStyle[])
    .map((s) => [s, done.filter((r) => r.style === s).length] as const)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1]);
  const parts = counts.map(([s, c]) => `${c} ${STYLE_WORD[s]}`).join(', ');
  const dark = p.rays.length - done.length;
  return `A sun with ${done.length} rays (${parts}), one for each work you stood in front of; the longest rays are the closest matches.` +
    (dark ? ` ${dark} notch${dark > 1 ? 'es' : ''} mark${dark > 1 ? '' : 's'} the stops you skipped.` : '') +
    (wish ? ` Your wish for “${wish}” tilts it off-centre.` : '');
}

export function buildCharm(stops: RouteStop[], artworks: Map<string, Artwork>, opts: { wish?: string | null; seed: string; sharedStops?: SharedStop[] }): Charm {
  const params = charmParamsFromRoute(stops, artworks, opts);
  const caption = charmCaption(params, opts.wish);
  const { svg, outline } = charmSvg(params, caption);
  return { params, caption, svg, outline };
}
