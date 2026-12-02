import type { Artwork, RouteStop, SharedStop, ShapeStyle } from '../types';
import { f, pathD, seededRandom, type Pt } from './geom';
import { svgDocument } from './svgdoc';

/**
 * Keychain charm: a simple, soft-edged flower cut from metal (no sharp corners).
 * The outline is one polar curve r(θ), so the cut path is always a single,
 * closed, non-self-intersecting shape, whatever the parameters.
 *
 * Parameters are plain numbers/categories so Claude can choose them later
 * (Phase 6) — Claude never writes SVG; this function does.
 */
export type Ornament = 'dots' | 'rings' | 'star' | 'none';

export interface CharmRay {
  style: ShapeStyle; // all petals are rounded: geometric → slim, organic → round, textile → twin-curved, figurative → wide
  length: number; // 0..1, from match strength
  kind: 'completed' | 'skipped';
  shared: boolean; // a shared stop gets a small engraved ring around its dot
}

export interface CharmParams {
  rays: CharmRay[];
  diameter: number; // mm, overall (28–42)
  core: number; // 0.4–0.7, solid centre as a fraction of the radius
  rayWidth: number; // 0.6–1, how much of each sector a petal fills
  asymmetry: number; // 0–0.06, a gentle tilt from the wish word
  asymmetryAngle: number; // degrees
  rotation: number; // degrees, of the ray pattern
  ornament: Ornament; // engraved centre
  ornamentDensity: number; // 0–1
}

export interface Charm {
  params: CharmParams;
  caption: string;
  svg: string;
  outline: Pt[];
}

const TAB_HALF = (24 * Math.PI) / 180; // keyring tab occupies ±24° at the top
const TOP = -Math.PI / 2;

/**
 * Soft petal profiles — every style is rounded; styles differ in width and fullness.
 * x: 0 at the petal centre, 1 at its edge.
 */
function profile(style: ShapeStyle, x: number): number {
  if (x >= 1) return 0;
  switch (style) {
    case 'organic': return Math.sqrt(1 - x * x); // round scallop
    case 'figurative': return Math.pow(1 - x * x, 0.35); // full, wide lobe
    case 'textile': return Math.sqrt(1 - x * x) * (0.92 + 0.08 * Math.cos(x * Math.PI * 2)); // soft twin bump
    case 'geometric': return Math.pow(1 - x * x, 0.75); // slimmer, still rounded
  }
}
const PETAL_WIDTH: Record<ShapeStyle, number> = { organic: 0.95, figurative: 1, textile: 0.9, geometric: 0.72 };

/** Circular Gaussian blur of the radius samples: guarantees no sharp corners anywhere. */
function smooth(r: number[], sigmaSamples: number): number[] {
  const n = r.length, k = Math.ceil(sigmaSamples * 3);
  const w = Array.from({ length: 2 * k + 1 }, (_, i) => Math.exp(-((i - k) ** 2) / (2 * sigmaSamples ** 2)));
  const ws = w.reduce((a, b) => a + b, 0);
  return r.map((_, i) => w.reduce((acc, wi, j) => acc + wi * r[(i + j - k + n) % n], 0) / ws);
}

export function charmOutline(p: CharmParams, samples = 1440): Pt[] {
  const R = p.diameter / 2;
  const base = R * p.core;
  const tabR = base + 6.5; // tab reaches past the core so the hole sits in solid metal
  const n = Math.max(p.rays.length, 1);
  const span = 2 * Math.PI - 2 * TAB_HALF; // petals avoid the tab
  const sector = span / n;
  // Rotation shifts which petal sits where (petals never cross into the keyring tab).
  const shift = Math.round((p.rotation / 360) * n) % n;
  const asymA = (p.asymmetryAngle * Math.PI) / 180;

  const radii: number[] = [];
  const angles: number[] = [];
  for (let i = 0; i < samples; i++) {
    const th = TOP + (i / samples) * 2 * Math.PI;
    const fromTop = Math.atan2(Math.sin(th - TOP), Math.cos(th - TOP)); // −π..π, 0 at top
    let r = base;
    if (Math.abs(fromTop) < TAB_HALF) {
      const x = fromTop / TAB_HALF;
      r = base + (tabR - base) * Math.sqrt(Math.max(0, 1 - x * x));
    } else {
      const s = (fromTop > 0 ? fromTop - TAB_HALF : fromTop + 2 * Math.PI - TAB_HALF) % span;
      const k = Math.min(n - 1, Math.floor(s / sector));
      const ray = p.rays[(k + shift) % n];
      if (ray && ray.kind === 'completed') {
        const half = (sector * p.rayWidth * PETAL_WIDTH[ray.style]) / 2;
        const x = Math.abs(s - (k + 0.5) * sector) / half;
        const len = (R - base) * (0.45 + 0.55 * Math.max(0, Math.min(1, ray.length)));
        r = base + len * profile(ray.style, x);
      }
      // Skipped stops: no petal, just a smooth gap in the rim.
      r *= 1 + p.asymmetry * Math.cos(th - asymA);
    }
    radii.push(r);
    angles.push(th);
  }
  // ~2.5° blur rounds every join (petal ↔ core, tab ↔ core).
  const rs = smooth(radii, (samples / 360) * 2.5);
  return rs.map((r, i) => [R + 4 + Math.cos(angles[i]) * r, R + 9 + Math.sin(angles[i]) * r] as Pt);
}

function ornamentElements(p: CharmParams, c: Pt): string[] {
  const R = (p.diameter / 2) * p.core;
  const out: string[] = [];
  const stops = Math.max(p.rays.length, 3);
  if (p.ornament === 'dots' || p.ornament === 'star') {
    // One engraved dot per stop around the centre; skipped stops are open circles.
    const rr = R * 0.55;
    p.rays.forEach((ray, k) => {
      const a = (k / stops) * Math.PI * 2 - Math.PI / 2;
      const [x, y] = [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr];
      out.push(ray.kind === 'completed'
        ? `<circle cx="${f(x)}" cy="${f(y)}" r="0.6" fill="#000" stroke="none"/>`
        : `<circle cx="${f(x)}" cy="${f(y)}" r="0.6" stroke-width="0.15"/>`);
      if (ray.shared) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="1.2" stroke-width="0.15"/>`);
    });
    if (p.ornamentDensity > 0.5) out.push(`<circle cx="${f(c[0])}" cy="${f(c[1])}" r="0.8" fill="#000" stroke="none"/>`);
  } else if (p.ornament === 'rings') {
    const rings = 1 + Math.round(p.ornamentDensity);
    for (let k = 1; k <= rings; k++) out.push(`<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f((R * 0.7 * k) / rings)}"/>`);
  }
  return out;
}

export function charmSvg(p: CharmParams, caption = ''): { svg: string; outline: Pt[] } {
  const R = p.diameter / 2;
  const outline = charmOutline(p);
  const c: Pt = [R + 4, R + 9];
  const hole: Pt = [c[0], c[1] - (R * p.core + 6.5) + 3]; // 3 mm from the tab tip
  const w = p.diameter * (1 + p.asymmetry) + 8;
  const h = p.diameter * (1 + p.asymmetry) + 18;
  const svg = svgDocument(w, h, [
    { id: 'cut', elements: [`<path d="${pathD(outline, true)}"/>`, `<circle cx="${f(hole[0])}" cy="${f(hole[1])}" r="1.6"/>`] },
    { id: 'engrave', elements: ornamentElements(p, c) },
  ], `Invisible Thread — charm${caption ? ': ' + caption.replace(/[<&]/g, '') : ''}`);
  return { svg, outline };
}

// ---------------- parameters from a route (deterministic; Claude can override) ----------------

const ORNAMENT_FOR_STYLE: Record<ShapeStyle, Ornament> = { geometric: 'dots', organic: 'rings', textile: 'dots', figurative: 'dots' };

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
    core: 0.58,
    rayWidth: 0.95,
    asymmetry: wish ? 0.02 + ((wishHash % 100) / 100) * 0.04 : 0, // a gentle tilt, never lopsided
    asymmetryAngle: wishHash % 360,
    rotation: rand() * 360,
    ornament: ORNAMENT_FOR_STYLE[dominant],
    ornamentDensity: Math.min(1, wish.length / 10),
  };
}

const STYLE_WORD: Record<ShapeStyle, string> = { geometric: 'slim', organic: 'round', textile: 'twin-curved', figurative: 'wide' };

export function charmCaption(p: CharmParams, wish?: string | null): string {
  const done = p.rays.filter((r) => r.kind === 'completed');
  const counts = (['geometric', 'organic', 'textile', 'figurative'] as ShapeStyle[])
    .map((s) => [s, done.filter((r) => r.style === s).length] as const)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1]);
  const parts = counts.map(([s, c]) => `${c} ${STYLE_WORD[s]}`).join(', ');
  const dark = p.rays.length - done.length;
  return `A flower with ${done.length} petals (${parts}), one for each work you stood in front of; the longest petals are your closest matches.` +
    (dark ? ` ${dark === 1 ? 'A gap marks the stop' : `${dark} gaps mark the stops`} you skipped.` : '') +
    (wish ? ` Your wish for “${wish}” gives it a gentle tilt.` : '');
}

export function buildCharm(stops: RouteStop[], artworks: Map<string, Artwork>, opts: { wish?: string | null; seed: string; sharedStops?: SharedStop[] }): Charm {
  const params = charmParamsFromRoute(stops, artworks, opts);
  const caption = charmCaption(params, opts.wish);
  const { svg, outline } = charmSvg(params, caption);
  return { params, caption, svg, outline };
}
