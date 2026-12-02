import { findConnection } from '../data';
import type { Artwork, RouteStop, SharedStop, ShapeStyle } from '../types';
import { dotStar, dottedLine, trim } from './constellation';
import { f, pathD, pointInPoly, seededRandom, type Pt } from './geom';
import { svgDocument } from './svgdoc';

/**
 * Keychain charm: a soft-tipped SHOOTING STAR (five points, one stretched into
 * a tail) with a small keyring hole. One face is engraved with a HALFTONE
 * FLOWER generated for this visitor — big dots in the dark areas, small dots in
 * the light ones — so every star is unique and nothing is copied from an image.
 *
 * The star always fits inside the 2.5 × 3 in card footprint.
 * Claude chooses the flower (Phase 6); this file draws everything.
 */
export const CARD_FOOTPRINT = { w: 63.5, h: 76.2 }; // mm (2.5 × 3 in)
const MAX_W = CARD_FOOTPRINT.w - 4; // keep 2 mm clear on each side
const MAX_H = CARD_FOOTPRINT.h - 4;

export type PetalShape = 'round' | 'pointed' | 'heart' | 'frilled';
export type Background = 'leaves' | 'rays' | 'ripples' | 'speckle';

export interface CharmParams {
  /** Flower */
  petals: number; // 4–10 (default: completed stops)
  petalShape: PetalShape;
  layers: 1 | 2; // a second, smaller ring of petals
  center: number; // 0.1–0.35, size of the dark centre
  background: Background; // what fills the star around the flower
  rotation: number; // degrees
  contrast: number; // 0.6–1.2
  flowerSize: number; // 0.9–1.5, flower radius relative to the star body (big = fills the arms)
  /** Star */
  tilt: number; // −6–6 degrees (the tail points down-left at 0)
  tail: number; // 1.6–2.4, tail length relative to the other points
  dotPitch: number; // mm between halftone dots (0.8–1.2)
  seed: number;
}

export interface Charm {
  params: CharmParams;
  caption: string;
  svg: string;
  outline: Pt[];
}



// ---------------------------------------------------------------- star outline

function blur(v: number[], sigma: number): number[] {
  const n = v.length, k = Math.ceil(sigma * 3);
  const w = Array.from({ length: 2 * k + 1 }, (_, i) => Math.exp(-((i - k) ** 2) / (2 * sigma * sigma)));
  const ws = w.reduce((a, b) => a + b, 0);
  return v.map((_, i) => w.reduce((acc, wi, j) => acc + wi * v[(i + j - k + n) % n], 0) / ws);
}

/** How soft the star's tips and inner corners are (blur in outline samples; was 9). */
const ROUNDING = 16;

/** Closed outline of the shooting star in mm, top-left at (pad, pad). */
export function starOutline(p: CharmParams): { outline: Pt[]; width: number; height: number; body: Pt; bodyR: number } {
  // Unit star: 5 points, the lower-left one (tail) stretched.
  const inner = 0.47;
  const base = -Math.PI / 2 + (p.tilt * Math.PI) / 180 + 0.25; // a slight jaunty lean, like the reference
  const verts: Pt[] = [];
  for (let k = 0; k < 10; k++) {
    const a = base + (k * Math.PI) / 5;
    const isTip = k % 2 === 0;
    const tipIndex = k / 2;
    const len = isTip ? (tipIndex === 3 ? p.tail : 1) : inner;
    verts.push([Math.cos(a) * len, Math.sin(a) * len]);
  }
  // Densify, then soften every corner (rounded tips and inner corners).
  const dense: Pt[] = [];
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i], b = verts[(i + 1) % verts.length];
    for (let t = 0; t < 80; t++) dense.push([a[0] + ((b[0] - a[0]) * t) / 80, a[1] + ((b[1] - a[1]) * t) / 80]);
  }
  const xs = blur(dense.map((q) => q[0]), ROUNDING), ys = blur(dense.map((q) => q[1]), ROUNDING);
  let unit: Pt[] = xs.map((x, i) => [x, ys[i]]);
  // Scale to the largest size that fits inside MAX_W × MAX_H.
  const minX = Math.min(...unit.map((q) => q[0])), maxX = Math.max(...unit.map((q) => q[0]));
  const minY = Math.min(...unit.map((q) => q[1])), maxY = Math.max(...unit.map((q) => q[1]));
  const scale = Math.min(MAX_W / (maxX - minX), MAX_H / (maxY - minY));
  const pad = 2;
  unit = unit.map(([x, y]) => [(x - minX) * scale + pad, (y - minY) * scale + pad]);
  return {
    outline: unit,
    width: (maxX - minX) * scale + 2 * pad,
    height: (maxY - minY) * scale + 2 * pad,
    body: [-minX * scale + pad, -minY * scale + pad], // centre of the star body
    bodyR: scale, // radius of a regular point
  };
}

function distToOutline(pt: Pt, outline: Pt[]) {
  let d = Infinity;
  for (let i = 0; i < outline.length; i += 2) {
    const a = outline[i], b = outline[(i + 2) % outline.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(pt[0] - a[0] - t * dx, pt[1] - a[1] - t * dy));
  }
  return d;
}

export const HOLE_R = 1.5; // mm — small hole for a split ring
const HOLE_MARGIN = 1.6; // mm of metal around it

/** Keyring hole: as close to the top of the star as possible with enough metal around it. */
function placeHole(outline: Pt[], body: Pt): Pt {
  let best: Pt = body, bestY = Infinity;
  const minY = Math.min(...outline.map((q) => q[1]));
  for (let y = minY + 2; y < body[1]; y += 0.4) {
    for (let x = body[0] - 25; x < body[0] + 25; x += 0.4) {
      if (y >= bestY) break;
      const pt: Pt = [x, y];
      if (pointInPoly(pt, outline) && distToOutline(pt, outline) >= HOLE_R + HOLE_MARGIN) { best = pt; bestY = y; }
    }
    if (bestY < Infinity) break;
  }
  return best;
}

// ---------------------------------------------------------------- halftone flower

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Darkness 0 (white) … 1 (black) of the generated flower at a point. */
function flowerTone(p: CharmParams, x: number, y: number, c: Pt, F: number, rand: (i: number) => number): number {
  const dx = x - c[0], dy = y - c[1];
  const rho = Math.hypot(dx, dy) / F;
  const phi = Math.atan2(dy, dx) - (p.rotation * Math.PI) / 180;
  const n = p.petals;

  const petalEdge = (ph: number, scale: number) => {
    const u = Math.abs(Math.cos((n * ph) / 2)); // 1 at petal centre, 0 between petals
    switch (p.petalShape) {
      case 'round': return scale * (0.3 + 0.7 * Math.pow(u, 0.7));
      case 'pointed': return scale * (0.28 + 0.72 * Math.pow(u, 2.4));
      case 'heart': return scale * (0.3 + 0.7 * Math.pow(u, 0.7) - 0.14 * Math.pow(u, 14));
      case 'frilled': return scale * (0.3 + 0.7 * Math.pow(u, 0.7) + 0.05 * Math.sin(phi * n * 4));
    }
  };

  // Centre: a dark disc ringed with light stamen dots.
  if (rho < p.center) {
    const ring = Math.abs(rho / p.center - 0.72) < 0.12 && rand(0) > 0.45;
    return ring ? 0.25 : 0.9;
  }

  // Pale petals, softly lit from the top left: each petal gets a gradual tone, a
  // darker base near the centre, a firm outline, and shadow where petals overlap.
  const light = (ph: number) => 0.5 - 0.5 * Math.cos(ph - (-Math.PI * 0.75)); // 0 lit … 1 shaded
  const petal = (t: number, seamU: number, ph: number) =>
    0.05 + 0.3 * light(ph) * smooth(0.2, 0.9, t) + 0.28 * (1 - smooth(0, 0.5, t)) + 0.75 * smooth(0.84, 0.98, t) + 0.3 * Math.pow(1 - seamU, 8);

  const absPhi = Math.atan2(dy, dx);
  if (p.layers === 2) {
    const ph2 = phi + Math.PI / n;
    const e2 = petalEdge(ph2, 0.6);
    if (rho < e2) return petal(rho / e2, Math.abs(Math.cos((n * ph2) / 2)), absPhi) + 0.06;
  }
  const e = petalEdge(phi, 1);
  if (rho < e) return petal(rho / e, Math.abs(Math.cos((n * phi) / 2)), absPhi);

  // Dark background with smooth, low-contrast variation (no busy detail).
  const bx = x / F, by = y / F;
  const soft = (v: number) => 0.84 + 0.12 * v;
  switch (p.background) {
    case 'leaves': return soft(Math.sin(bx * 2.2 + Math.sin(by * 1.7)) * Math.cos(by * 2.4 - bx * 0.8));
    case 'rays': return soft(Math.sin(absPhi * (n + 3)));
    case 'ripples': return soft(Math.sin(rho * 9));
    case 'speckle': return rand(0) > 0.92 ? 0.45 : 0.9;
  }
}

function halftoneFlower(p: CharmParams, outline: Pt[], hole: Pt, body: Pt, bodyR: number): string[] {
  const rand = seededRandom('flower' + p.seed);
  const jitter: number[] = Array.from({ length: 4096 }, () => rand());
  const c: Pt = [body[0] + bodyR * 0.05, body[1] + bodyR * 0.05];
  const F = bodyR * 0.58 * p.flowerSize;
  const pitch = p.dotPitch;
  const maxR = pitch * 0.56; // neighbouring dots just touch in the darkest areas
  const out: string[] = [];
  const xs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]);
  let i = 0;
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += pitch) {
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += pitch) {
      const pt: Pt = [x, y];
      i++;
      if (!pointInPoly(pt, outline)) continue;
      if (Math.hypot(x - hole[0], y - hole[1]) < HOLE_R + 1) continue;
      if (distToOutline(pt, outline) < 0.9) continue; // keep the rim clean for the cut
      let tone = flowerTone(p, x, y, c, F, () => jitter[i % jitter.length]);
      tone = Math.min(1, Math.max(0, 0.5 + (tone - 0.5) * p.contrast));
      const r = maxR * Math.sqrt(tone); // dot area ∝ darkness
      if (r >= 0.1) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#000" stroke="none"/>`);
    }
  }
  return out;
}

export function charmSvg(p: CharmParams, caption = ''): { svg: string; outline: Pt[] } {
  const { outline, width, height, body, bodyR } = starOutline(p);
  const hole = placeHole(outline, body);
  const svg = svgDocument(width, height, [
    { id: 'cut', elements: [`<path d="${pathD(outline, true)}"/>`, `<circle cx="${f(hole[0])}" cy="${f(hole[1])}" r="${HOLE_R}"/>`] },
    { id: 'engrave', elements: halftoneFlower(p, outline, hole, body, bodyR) },
  ], `Invisible Thread — shooting-star charm${caption ? ': ' + caption.replace(/[<&]/g, '') : ''}`);
  return { svg, outline };
}

// ---------------------------------------------------------------- parameters from a route (rules; Claude can override)

const PETAL_FOR_STYLE: Record<ShapeStyle, PetalShape> = { organic: 'round', geometric: 'pointed', textile: 'frilled', figurative: 'heart' };
const BACKGROUND_FOR_THEME: Record<string, Background> = {
  nature: 'leaves', home: 'leaves', water: 'ripples', time: 'ripples', music: 'ripples',
  light: 'rays', night: 'speckle', city: 'rays', geometry: 'rays', machine: 'rays', play: 'speckle', color: 'rays',
};

export function charmParamsFromRoute(stops: RouteStop[], artworks: Map<string, Artwork>, opts: { wish?: string | null; seed: string; themes?: string[] }): CharmParams {
  const done = stops.filter((s) => s.status === 'completed');
  const works = done.map((s) => artworks.get(s.artworkId)).filter((a): a is Artwork => !!a);
  const count = new Map<ShapeStyle, number>();
  works.forEach((a) => count.set(a.shapeStyle, (count.get(a.shapeStyle) ?? 0) + 1));
  const dominant = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'organic';
  const themeCount = new Map<string, number>();
  works.forEach((a) => a.tags.themes.forEach((t) => themeCount.set(t, (themeCount.get(t) ?? 0) + 1)));
  const themes = [...(opts.themes ?? []), ...[...themeCount.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t)];
  const background = themes.map((t) => BACKGROUND_FOR_THEME[t]).find(Boolean) ?? 'leaves';
  const avgMatch = done.length ? done.reduce((s, x) => s + (x.matchStrength ?? 0.6), 0) / done.length : 0.6;
  const wish = (opts.wish ?? '').toLowerCase();
  const wishHash = [...wish].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const seed = [...opts.seed].reduce((h, ch) => (h * 33 + ch.charCodeAt(0)) >>> 0, 5381) % 100000;
  return {
    petals: Math.max(4, Math.min(10, done.length || 6)),
    petalShape: PETAL_FOR_STYLE[dominant],
    layers: done.length >= 7 ? 2 : 1,
    center: 0.16 + 0.1 * (1 - avgMatch),
    background,
    rotation: wishHash % 360,
    contrast: 0.9 + 0.3 * avgMatch,
    flowerSize: 1,
    tilt: wish ? (wishHash % 13) - 6 : 0,
    tail: 2,
    dotPitch: 0.7,
    seed,
  };
}

const PETAL_WORD: Record<PetalShape, string> = { round: 'round', pointed: 'pointed', heart: 'heart-shaped', frilled: 'frilled' };

export function charmCaption(p: CharmParams, _artworks: Map<string, Artwork>, stops: RouteStop[], wish?: string | null): string {
  const done = stops.filter((s) => s.status === 'completed').length;
  return `A shooting star carrying a flower with ${p.petals} ${PETAL_WORD[p.petalShape]} petals, one for each of the ${done} works you stood in front of.` +
    (wish ? ` Your wish for “${wish}” sets its tilt.` : '');
}

export function buildCharm(stops: RouteStop[], artworks: Map<string, Artwork>, opts: { wish?: string | null; seed: string; sharedStops?: SharedStop[]; themes?: string[] }): Charm {
  const params = charmParamsFromRoute(stops, artworks, opts);
  const caption = charmCaption(params, artworks, stops, opts.wish);
  const { svg, outline } = charmSvg(params, caption);
  return { params, caption, svg, outline };
}

export const PETAL_SHAPES: PetalShape[] = ['round', 'pointed', 'heart', 'frilled'];
export const BACKGROUNDS: Background[] = ['leaves', 'rays', 'ripples', 'speckle'];

// ---------------------------------------------------------------- back: the constellation

/**
 * Back face of the star: the visitor's constellation, fitted inside the star.
 * The outline and hole are MIRRORED, because the star is flipped over to
 * engrave this side; the file lines up with the front when cut.
 * Stars are spread through the body and arms (farthest-point sampling) and
 * joined in route order around the centre, so lines never cross.
 */
export function charmBackSvg(p: CharmParams, stops: RouteStop[], sharedStops: SharedStop[]): string {
  const g = starOutline(p);
  const front = { outline: g.outline, hole: placeHole(g.outline, g.body) };
  const mirror = ([x, y]: Pt): Pt => [g.width - x, y];
  const outline = front.outline.map(mirror);
  const hole = mirror(front.hole);


  // Candidate positions: inside, ≥ 3.2 mm from the edge, clear of the hole.
  const xs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]);
  const cand: Pt[] = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += 1)
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1) {
      const pt: Pt = [x, y];
      if (pointInPoly(pt, outline) && distToOutline(pt, outline) >= 3.2 && Math.hypot(x - hole[0], y - hole[1]) > HOLE_R + 4) cand.push(pt);
    }
  const n = stops.length;
  const rand = seededRandom('star-back' + p.seed);
  const LINE_MARGIN = 1.5; // every line stays this far inside the edge

  // Is the straight line a→b entirely inside the star (with margin) and clear of the hole?
  const lineInside = (a: Pt, b: Pt) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 0; t <= len; t += 0.5) {
      const q: Pt = [a[0] + ((b[0] - a[0]) * t) / len, a[1] + ((b[1] - a[1]) * t) / len];
      if (!pointInPoly(q, outline) || distToOutline(q, outline) < LINE_MARGIN) return false;
      if (Math.hypot(q[0] - hole[0], q[1] - hole[1]) < HOLE_R + 1.5) return false;
    }
    return true;
  };
  const cross = (p1: Pt, p2: Pt, p3: Pt, p4: Pt) => {
    const d = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    return d(p1, p2, p3) * d(p1, p2, p4) < 0 && d(p3, p4, p1) * d(p3, p4, p2) < 0;
  };

  // Build the path one star at a time: each next star must be reachable by a
  // straight line that stays inside the star and doesn't cross earlier lines.
  // Prefer spreading out; relax spacing if stuck; restart from a new seed point if needed.
  let ordered: Pt[] = [];
  for (let attempt = 0; attempt < 40 && ordered.length < n; attempt++) {
    const path: Pt[] = [cand[Math.floor(rand() * cand.length)]];
    let minGap = 9;
    while (path.length < n && minGap >= 3) {
      const cur = path[path.length - 1];
      let best: Pt | null = null, bestScore = -1;
      for (let k = 0; k < cand.length; k += 2) {
        const c = cand[k];
        const gap = Math.min(...path.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])));
        if (gap < minGap) continue;
        const step = Math.hypot(c[0] - cur[0], c[1] - cur[1]);
        if (step > 24) continue; // keep it a constellation, not a scribble
        if (!lineInside(cur, c)) continue;
        let ok = true;
        for (let j = 0; j < path.length - 2 && ok; j++) if (cross(path[j], path[j + 1], cur, c)) ok = false;
        if (!ok) continue;
        const score = gap * (0.75 + rand() * 0.5);
        if (score > bestScore) { bestScore = score; best = c; }
      }
      if (best) path.push(best);
      else minGap -= 1;
    }
    if (path.length > ordered.length) ordered = path;
  }

  const stars = stops.map((s, i) => ({ s, at: ordered[i % ordered.length], r: 1.6 + 1.4 * Math.max(0, Math.min(1, s.matchStrength ?? 0.6)) }));
  const engrave: string[] = [];
  for (let i = 1; i < stars.length; i++) {
    const a = stars[i - 1], b = stars[i];
    if (a.s.status === 'upcoming' || b.s.status === 'upcoming') continue;
    const [q1, q2] = trim(a.at, b.at, a.r, b.r);
    const documented = !!b.s.connectionId && !!findConnection(a.s.artworkId, b.s.artworkId) && a.s.status === 'completed' && b.s.status === 'completed';
    engrave.push(...(documented ? [`<path d="${pathD([q1, q2])}" stroke-width="0.3"/>`] : dottedLine(q1, q2, 1, 0.2)));
  }
  for (const st of stars) {
    if (st.s.status === 'completed') engrave.push(...dotStar(st.at, st.r));
    else if (st.s.status === 'skipped') engrave.push(`<circle cx="${f(st.at[0])}" cy="${f(st.at[1])}" r="${f(st.r * 0.55)}" stroke-width="0.25"/>`);
  }
  // Shared stops: a line from that star to the edge of the keychain.
  for (const sh of sharedStops) {
    const st = stars.find((x) => x.s.artworkId === sh.artworkId);
    if (!st) continue;
    const rad = (sh.angle * Math.PI) / 180, c = Math.cos(rad), sn = Math.sin(rad);
    let t = st.r + 0.8;
    while (pointInPoly([st.at[0] + c * t, st.at[1] + sn * t], outline) && distToOutline([st.at[0] + c * t, st.at[1] + sn * t], outline) > 0.6) t += 0.2;
    engrave.push(`<path d="${pathD([[st.at[0] + c * (st.r + 0.8), st.at[1] + sn * (st.r + 0.8)], [st.at[0] + c * t, st.at[1] + sn * t]])}" stroke-width="0.3"/>`);
  }
  return svgDocument(g.width, g.height, [
    { id: 'cut', elements: [`<path d="${pathD(outline, true)}"/>`, `<circle cx="${f(hole[0])}" cy="${f(hole[1])}" r="${HOLE_R}"/>`] },
    { id: 'engrave', elements: engrave },
  ], 'Invisible Thread — shooting-star charm, back (constellation, mirrored)');
}
