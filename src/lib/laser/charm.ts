import toneJson from '../../data/charm-image-tone.json';
import { findConnection } from '../data';
import type { Artwork, RouteStop, SharedStop } from '../types';
import { dotStar, dottedLine, trim } from './constellation';
import { f, pathD, pointInPoly, seededRandom, type Pt } from './geom';
import { svgDocument } from './svgdoc';

/**
 * Keychain charm: a SHOOTING STAR (five points, one stretched into a tail,
 * straight sides, rounded corners) with a small keyring hole. The front is
 * engraved with the team's flower image as laser halftone dots (big dots =
 * dark); the back carries the visitor's constellation.
 *
 * The star always fits inside the 2.5 × 3 in card footprint.
 */
export const CARD_FOOTPRINT = { w: 63.5, h: 76.2 }; // mm (2.5 × 3 in)
const MAX_W = CARD_FOOTPRINT.w - 4; // keep 2 mm clear on each side
const MAX_H = CARD_FOOTPRINT.h - 4;

export interface CharmParams {
  tilt: number; // −6–6 degrees (the tail points down-left at 0)
  tail: number; // 1.6–2.4, tail length relative to the other points
  dotPitch: number; // mm between halftone dots (0.6–1.0)
  contrast: number; // 0.8–1.2
  seed: number;
}

export interface Charm {
  params: CharmParams;
  caption: string;
  svg: string;
  outline: Pt[];
}



// ---------------------------------------------------------------- star outline

/** Corner radii (mm): only the corners are rounded; the sides stay straight. */
const TIP_RADIUS = 1.0;
const INNER_RADIUS = 1.5;

/** Replace each corner of a polygon with a circular arc (a fillet) of the given radius. */
function fillet(poly: Pt[], radiusAt: (i: number) => number, steps = 14): Pt[] {
  const out: Pt[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p0 = poly[(i - 1 + n) % n], p1 = poly[i], p2 = poly[(i + 1) % n];
    const v1: Pt = [p0[0] - p1[0], p0[1] - p1[1]], v2: Pt = [p2[0] - p1[0], p2[1] - p1[1]];
    const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2);
    const u1: Pt = [v1[0] / l1, v1[1] / l1], u2: Pt = [v2[0] / l2, v2[1] / l2];
    const angle = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
    const r = radiusAt(i);
    let d = r / Math.tan(angle / 2); // distance from the corner to where the arc starts
    d = Math.min(d, l1 * 0.45, l2 * 0.45);
    const rr = d * Math.tan(angle / 2);
    const a: Pt = [p1[0] + u1[0] * d, p1[1] + u1[1] * d], b: Pt = [p1[0] + u2[0] * d, p1[1] + u2[1] * d];
    const bis: Pt = [u1[0] + u2[0], u1[1] + u2[1]];
    const bl = Math.hypot(...bis);
    const c: Pt = [p1[0] + (bis[0] / bl) * (rr / Math.sin(angle / 2)), p1[1] + (bis[1] / bl) * (rr / Math.sin(angle / 2))];
    let a0 = Math.atan2(a[1] - c[1], a[0] - c[0]), a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
    let da = a1 - a0;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    for (let k = 0; k <= steps; k++) out.push([c[0] + Math.cos(a0 + (da * k) / steps) * rr, c[1] + Math.sin(a0 + (da * k) / steps) * rr]);
  }
  // Even spacing for later distance checks.
  const dense: Pt[] = [];
  for (let i = 0; i < out.length; i++) {
    const p = out[i], q = out[(i + 1) % out.length];
    const m = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5));
    for (let k = 0; k < m; k++) dense.push([p[0] + ((q[0] - p[0]) * k) / m, p[1] + ((q[1] - p[1]) * k) / m]);
  }
  return dense;
}

/** Closed outline of the shooting star in mm, top-left at (pad, pad). */
export function starOutline(p: CharmParams): { outline: Pt[]; width: number; height: number; body: Pt; bodyR: number } {
  // Unit star: 5 points, the lower-left one (tail) stretched; straight sides.
  const inner = 0.47;
  const base = -Math.PI / 2 + (p.tilt * Math.PI) / 180 + 0.25; // a slight jaunty lean, like the reference
  const verts: Pt[] = [];
  for (let k = 0; k < 10; k++) {
    const a = base + (k * Math.PI) / 5;
    const isTip = k % 2 === 0;
    const len = isTip ? (k / 2 === 3 ? p.tail : 1) : inner;
    verts.push([Math.cos(a) * len, Math.sin(a) * len]);
  }
  // Scale to fit MAX_W × MAX_H, then round only the corners (in mm).
  const minX = Math.min(...verts.map((q) => q[0])), maxX = Math.max(...verts.map((q) => q[0]));
  const minY = Math.min(...verts.map((q) => q[1])), maxY = Math.max(...verts.map((q) => q[1]));
  const scale = Math.min(MAX_W / (maxX - minX), MAX_H / (maxY - minY));
  const pad = 2;
  const mm: Pt[] = verts.map(([x, y]) => [(x - minX) * scale + pad, (y - minY) * scale + pad]);
  const outline = fillet(mm, (i) => (i % 2 === 0 ? TIP_RADIUS : INNER_RADIUS));
  const oMaxX = Math.max(...outline.map((q) => q[0])), oMaxY = Math.max(...outline.map((q) => q[1]));
  return {
    outline,
    width: oMaxX + pad,
    height: oMaxY + pad,
    body: [-minX * scale + pad, -minY * scale + pad],
    bodyR: scale,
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

export const HOLE_R = 1.1; // mm — small hole for a jump ring (2.2 mm across)
const HOLE_MARGIN = 2.4; // mm of metal around it, so it sits well inside the edge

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

// ---------------------------------------------------------------- halftone image (the team's flower)

/** Tone map of the team's flower image (see scripts/art/charm-image.py): 0 = white, 255 = black. */
const tone = (() => {
  const bytes = Uint8Array.from(atob(toneJson.data), (c) => c.charCodeAt(0));
  return { w: toneJson.w, h: toneJson.h, bytes };
})();

/** Image width relative to the star's point radius, and the tone used beyond its edges. */
const IMAGE_SPAN = 1.2;
const OUTSIDE_DARKNESS = 0.82;

/** Darkness 0–1 at image coordinates (u, v ∈ 0..1), bilinear. */
function darkness(u: number, v: number): number {
  const x = Math.min(tone.w - 1.001, Math.max(0, u * (tone.w - 1)));
  const y = Math.min(tone.h - 1.001, Math.max(0, v * (tone.h - 1)));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const at = (xx: number, yy: number) => tone.bytes[yy * tone.w + xx] / 255;
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

/**
 * Halftone the image across the star: the image is scaled to cover the star's
 * bounding box (centred), and re-screened as laser dots on a 45° grid.
 * Dot area follows darkness, so neighbouring dots just touch in the darkest areas.
 */
function halftoneImage(p: CharmParams, outline: Pt[], hole: Pt, body: Pt, bodyR: number): string[] {
  const xs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = maxX - minX, h = maxY - minY;
  // Place the image so the flower sits in the star's body with its petals reaching
  // into the arms (the image is about IMAGE_SPAN × the star's point radius across).
  const imgW = bodyR * IMAGE_SPAN, imgH = (imgW * tone.h) / tone.w;
  const ox = body[0] - imgW / 2, oy = body[1] - imgH / 2;
  const pitch = p.dotPitch, maxR = pitch * 0.6;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, R = Math.hypot(w, h) / 2 + pitch;
  const c45 = Math.SQRT1_2;
  const out: string[] = [];
  for (let a = -R; a <= R; a += pitch) {
    for (let b = -R; b <= R; b += pitch) {
      const x = cx + (a - b) * c45, y = cy + (a + b) * c45; // 45° screen
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const pt: Pt = [x, y];
      if (!pointInPoly(pt, outline)) continue;
      if (Math.hypot(x - hole[0], y - hole[1]) < HOLE_R + 1) continue;
      if (distToOutline(pt, outline) < 0.8) continue; // keep the rim clean for the cut
      const u = (x - ox) / imgW, v = (y - oy) / imgH;
      // Outside the image: the dark, grassy tone of its background.
      let d = u < 0 || u > 1 || v < 0 || v > 1 ? OUTSIDE_DARKNESS : darkness(u, v);
      d = Math.min(1, Math.max(0, 0.5 + (d - 0.5) * p.contrast));
      const r = maxR * Math.sqrt(d);
      if (r >= 0.08) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#000" stroke="none"/>`);
    }
  }
  return out;
}

export function charmSvg(p: CharmParams, caption = ''): { svg: string; outline: Pt[] } {
  const { outline, width, height, body, bodyR } = starOutline(p);
  const hole = placeHole(outline, body);
  const svg = svgDocument(width, height, [
    { id: 'cut', elements: [`<path d="${pathD(outline, true)}"/>`, `<circle cx="${f(hole[0])}" cy="${f(hole[1])}" r="${HOLE_R}"/>`] },
    { id: 'engrave', elements: halftoneImage(p, outline, hole, body, bodyR) },
  ], `Invisible Thread — shooting-star charm${caption ? ': ' + caption.replace(/[<&]/g, '') : ''}`);
  return { svg, outline };
}

// ---------------------------------------------------------------- parameters from a route

export function charmParamsFromRoute(stops: RouteStop[], _artworks: Map<string, Artwork>, opts: { wish?: string | null; seed: string; themes?: string[] }): CharmParams {
  const done = stops.filter((s) => s.status === 'completed');
  const avgMatch = done.length ? done.reduce((s, x) => s + (x.matchStrength ?? 0.6), 0) / done.length : 0.6;
  const wish = (opts.wish ?? '').toLowerCase();
  const wishHash = [...wish].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const seed = [...opts.seed].reduce((h, ch) => (h * 33 + ch.charCodeAt(0)) >>> 0, 5381) % 100000;
  return {
    tilt: wish ? (wishHash % 13) - 6 : 0,
    tail: 2,
    dotPitch: 0.7,
    contrast: 0.95 + 0.15 * avgMatch,
    seed,
  };
}

export function charmCaption(_p: CharmParams, _artworks: Map<string, Artwork>, stops: RouteStop[], wish?: string | null): string {
  const done = stops.filter((s) => s.status === 'completed').length;
  return `A shooting star for the ${done} works you stood in front of: the flower on the front, your constellation on the back.` +
    (wish ? ` Your wish for “${wish}” sets its tilt.` : '');
}

export function buildCharm(stops: RouteStop[], artworks: Map<string, Artwork>, opts: { wish?: string | null; seed: string; sharedStops?: SharedStop[]; themes?: string[] }): Charm {
  const params = charmParamsFromRoute(stops, artworks, opts);
  const caption = charmCaption(params, artworks, stops, opts.wish);
  const { svg, outline } = charmSvg(params, caption);
  return { params, caption, svg, outline };
}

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

  // Precomputed 0.25 mm grid of where a line may run: inside the star with
  // margin and clear of the hole. Lines are checked against it (fast).
  const GRID = 0.25;
  const gw = Math.ceil(g.width / GRID) + 1, gh = Math.ceil(g.height / GRID) + 1;
  const ok = new Uint8Array(gw * gh);
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const q: Pt = [i * GRID, j * GRID];
      ok[j * gw + i] = pointInPoly(q, outline) && distToOutline(q, outline) >= LINE_MARGIN && Math.hypot(q[0] - hole[0], q[1] - hole[1]) >= HOLE_R + 1.5 ? 1 : 0;
    }
  const okAt = (q: Pt) => {
    const i = Math.round(q[0] / GRID), j = Math.round(q[1] / GRID);
    return i >= 0 && j >= 0 && i < gw && j < gh && ok[j * gw + i] === 1;
  };
  // Is the straight line a→b entirely inside the star (with margin) and clear of the hole?
  const lineInside = (a: Pt, b: Pt) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 0; t <= len; t += 0.25) {
      if (!okAt([a[0] + ((b[0] - a[0]) * t) / len, a[1] + ((b[1] - a[1]) * t) / len])) return false;
    }
    return okAt(b);
  };
  const cross = (p1: Pt, p2: Pt, p3: Pt, p4: Pt) => {
    const d = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    return d(p1, p2, p3) * d(p1, p2, p4) < 0 && d(p3, p4, p1) * d(p3, p4, p2) < 0;
  };

  // Build the path one star at a time: each next star must be reachable by a
  // straight line that stays inside the star and doesn't cross earlier lines.
  // Prefer spreading out; relax spacing if stuck; restart from a new seed point if needed.
  // Every complete layout is scored by how clear it is (closest star-to-star or
  // star-to-other-line distance); the clearest one of many attempts wins.
  const segDist = (q: Pt, a: Pt, b: Pt) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
  };
  const clearance = (path: Pt[]) => {
    let m = Infinity;
    for (let i = 0; i < path.length; i++) {
      for (let j = i + 1; j < path.length; j++) m = Math.min(m, Math.hypot(path[i][0] - path[j][0], path[i][1] - path[j][1]));
      for (let j = 0; j + 1 < path.length; j++) if (j !== i && j + 1 !== i) m = Math.min(m, segDist(path[i], path[j], path[j + 1]) * 1.6);
    }
    return m;
  };
  let ordered: Pt[] = [], bestClear = -1;
  for (let attempt = 0; attempt < 80; attempt++) {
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
        // Keep stars off lines: the new line clears earlier stars, the new star clears earlier lines.
        const clear = Math.max(3, minGap * 0.45);
        for (let j = 0; j < path.length - 1 && ok; j++) if (segDist(path[j], cur, c) < clear) ok = false;
        for (let j = 0; j < path.length - 1 && ok; j++) if (segDist(c, path[j], path[j + 1]) < clear) ok = false;
        if (!ok) continue;
        const score = gap * (0.75 + rand() * 0.5);
        if (score > bestScore) { bestScore = score; best = c; }
      }
      if (best) path.push(best);
      else minGap -= 1;
    }
    const c = path.length === n ? clearance(path) : -1;
    if (path.length > ordered.length || (path.length === ordered.length && c > bestClear)) { ordered = path; bestClear = c; }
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
