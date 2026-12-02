import { CARD_H, CARD_W } from '../../components/AluminumCard';
import type { Artwork, RouteStop, SharedStop } from '../types';
import { centroid, f, pathD, pointInPoly, seededRandom, transform, type Poly, type Pt } from './geom';
import { drawMotif, motifFor, SHAPE_FOR_MOTIF, type Motif, type PieceShape } from './motifs';
import { svgDocument, type Layer } from './svgdoc';

/**
 * Card BACK: a black-and-white cut-paper collage, one piece per stop reached.
 * Each piece is engraved with a motif that echoes how that artwork was made
 * (see motifs.ts) — never a reproduction of the image. Pieces sit on a loose
 * grid so the card is covered and balanced; the best matches are layered on top.
 * All clipping happens here, so the SVG has no clipPaths.
 */
export interface CollageInput {
  stops: RouteStop[];
  artworks: Map<string, Artwork>;
  sharedStops?: SharedStop[];
  seed: string;
  motifs?: Record<string, Motif>; // artworkId → motif (from Claude); rules otherwise
}

const MARGIN = 4;

function tornPiece(rand: () => number, w: number, h: number): Poly {
  const pts: Pt[] = [];
  const edge = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    const steps = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 1.4));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const j = (rand() - 0.5) * 1.4 + (rand() < 0.1 ? (rand() - 0.5) * 2.6 : 0);
      pts.push([x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j]);
    }
  };
  const hw = w / 2, hh = h / 2;
  edge(-hw, -hh, hw, -hh, 0, 1);
  edge(hw, -hh, hw, hh, 1, 0);
  edge(hw, hh, -hw, hh, 0, 1);
  edge(-hw, hh, -hw, -hh, 1, 0);
  return pts;
}

/** Cut-paper shape centred on the origin. */
function pieceShape(kind: PieceShape, w: number, h: number, rand: () => number): Poly {
  switch (kind) {
    case 'torn': return tornPiece(rand, w, h);
    case 'rect': return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    case 'strip': return [[-w * 0.28, -h * 0.62], [w * 0.28, -h * 0.62], [w * 0.28, h * 0.62], [-w * 0.28, h * 0.62]];
    case 'circle': {
      const r = Math.min(w, h) * 0.58;
      return Array.from({ length: 72 }, (_, i) => [Math.cos((i / 72) * Math.PI * 2) * r, Math.sin((i / 72) * Math.PI * 2) * r] as Pt);
    }
    case 'arch': {
      const r = w / 2, top = -h / 2 + r;
      const arc = Array.from({ length: 37 }, (_, i) => {
        const a = Math.PI + (i / 36) * Math.PI;
        return [Math.cos(a) * r, top + Math.sin(a) * r] as Pt;
      });
      return [...arc, [r, h / 2], [-r, h / 2]];
    }
    case 'blob': {
      const r = Math.min(w, h) * 0.55, ph = rand() * 6;
      return Array.from({ length: 72 }, (_, i) => {
        const t = (i / 72) * Math.PI * 2;
        const k = r * (1 + 0.14 * Math.sin(2 * t + ph) + 0.08 * Math.cos(3 * t - ph));
        return [Math.cos(t) * k * (w / Math.min(w, h)) ** 0.3, Math.sin(t) * k] as Pt;
      });
    }
  }
}

/** Split long edges into ≤ step mm pieces so partial covering is handled precisely. */
function densify(poly: Poly, step = 0.8): Poly {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

/** Visible part of a piece's edge (hidden where later pieces cover it). */
function edgeElements(poly: Poly, cover: Poly[], width: number): string[] {
  let d = '';
  let open = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (cover.some((c) => pointInPoly(mid, c))) { open = false; continue; }
    d += (open ? '' : `M${f(a[0])} ${f(a[1])}`) + `L${f(b[0])} ${f(b[1])}`;
    open = true;
  }
  return d ? [`<path d="${d}" stroke-width="${width}"/>`] : [];
}

export interface Piece {
  artworkId: string;
  motif: Motif;
  shape: PieceShape;
  poly: Poly;
  skipped: boolean;
  match: number;
}

export interface Collage {
  layers: Layer[];
  pieces: Piece[];
}

export function layoutPieces({ stops, artworks, seed, motifs = {} }: CollageInput): Piece[] {
  const rand = seededRandom('collage:' + seed);
  const reached = stops.filter((s) => s.status !== 'upcoming');
  const n = reached.length;
  if (!n) return [];
  const cols = n <= 2 ? 1 : n <= 8 ? 2 : 3; // small card: 2 columns up to 8 pieces
  const rows = Math.ceil(n / cols);
  const innerW = CARD_W - 2 * MARGIN, innerH = CARD_H - 2 * MARGIN;
  const cw = innerW / cols, ch = innerH / rows;
  return reached.map((stop, i) => {
    const a = artworks.get(stop.artworkId)!;
    const motif = motifs[stop.artworkId] ?? motifFor(a);
    const shape = SHAPE_FOR_MOTIF[motif];
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const col = i % cols;
    const rowOffset = ((cols - inRow) * cw) / 2; // centre a short last row
    const cx = MARGIN + rowOffset + cw * (col + 0.5) + (rand() - 0.5) * cw * 0.25;
    const cy = MARGIN + ch * (row + 0.5) + (rand() - 0.5) * ch * 0.25;
    const grow = 1.1 + rand() * 0.3 + (stop.matchStrength ?? 0.5) * 0.15;
    const w = cw * grow, h = ch * grow;
    const rot = shape === 'circle' ? 0 : (rand() - 0.5) * (shape === 'rect' || shape === 'strip' ? 0.35 : 0.5);
    let poly = transform(pieceShape(shape, w, h, rand), [cx, cy], rot);
    poly = densify(poly.map(([x, y]) => [Math.min(CARD_W - MARGIN, Math.max(MARGIN, x)), Math.min(CARD_H - MARGIN, Math.max(MARGIN, y))] as Pt));
    return { artworkId: stop.artworkId, motif, shape, poly, skipped: stop.status === 'skipped', match: stop.matchStrength ?? 0.5 };
  });
}

export function buildCollage(input: CollageInput): Collage {
  // Draw order: weakest match at the bottom, best match on top (most visible).
  const pieces = layoutPieces(input).sort((a, b) => a.match - b.match);
  const engrave: string[] = [];
  const emboss: string[] = [];
  pieces.forEach((p, i) => {
    const cover = pieces.slice(i + 1).map((q) => q.poly);
    if (!p.skipped) engrave.push(...drawMotif(p.motif, p.poly, cover, seededRandom(`${input.seed}:${p.artworkId}`)));
    const edges = edgeElements(p.poly, cover, p.skipped ? 0.2 : 0.35);
    engrave.push(...edges);
    emboss.push(...edges.map((e) => e.replace(/ stroke-width="[\d.]+"/, '')));
  });

  for (const s of input.sharedStops ?? []) {
    const p = pieces.find((q) => q.artworkId === s.artworkId);
    if (!p) continue;
    const c = centroid(p.poly);
    const rad = (s.angle * Math.PI) / 180, cs = Math.cos(rad), sn = Math.sin(rad);
    const tx = cs > 0 ? (CARD_W - 3 - c[0]) / cs : cs < 0 ? (3 - c[0]) / cs : Infinity;
    const ty = sn > 0 ? (CARD_H - 3 - c[1]) / sn : sn < 0 ? (3 - c[1]) / sn : Infinity;
    const t = Math.min(tx, ty);
    engrave.push(`<path d="${pathD([c, [c[0] + cs * t, c[1] + sn * t]])}" stroke-width="0.35"/>`);
  }

  return {
    pieces,
    layers: [
      { id: 'cut', elements: [`<rect x="0" y="0" width="${f(CARD_W)}" height="${f(CARD_H)}" rx="3" ry="3"/>`] },
      { id: 'engrave', elements: engrave },
      { id: 'emboss', elements: emboss },
    ],
  };
}

export function collageSvg(input: CollageInput) {
  return svgDocument(CARD_W, CARD_H, buildCollage(input).layers, 'Invisible Thread — card back (collage)');
}
