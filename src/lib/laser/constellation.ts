import { CARD_H, CARD_W } from '../../components/AluminumCard';
import { findConnection } from '../data';
import type { RouteStop, SharedStop } from '../types';
import { f, pathD, seededRandom, type Pt } from './geom';
import { svgDocument } from './svgdoc';

/**
 * Card FRONT: the visitor's constellation.
 *  - one star per stop, in route order, flowing from the top of the card
 *    (top floor) to the bottom (lower floors), so the path never crosses itself
 *  - completed stop  → engraved dot-matrix star, sized by match strength
 *  - skipped stop    → "dark star": a small open ring, left unengraved inside
 *  - upcoming stop   → not engraved (shown faintly on screen only)
 *  - consecutive stops: solid line = documented connection, dotted = personal
 *  - shared stop     → a line from that star off the card edge, toward the other visitor
 * Dotted lines are made of real dots (laser software often ignores dasharray).
 */
const MARGIN_X = 8;
const MARGIN_TOP = 8;
const MARGIN_BOTTOM = 10;
const NFC: Pt = [CARD_W - 8, CARD_H - 8]; // keep clear of the NFC tag
const NFC_CLEAR = 7;

export interface StarPos {
  artworkId: string;
  index: number;
  at: Pt;
  r: number; // mm
  status: RouteStop['status'];
}

export function layoutStars(stops: RouteStop[], seed: string): StarPos[] {
  const rand = seededRandom('constellation:' + seed);
  const n = stops.length;
  const top = MARGIN_TOP, bottom = CARD_H - MARGIN_BOTTOM;
  const left = MARGIN_X, right = CARD_W - MARGIN_X;
  let x = left + (right - left) * (0.3 + rand() * 0.4);
  return stops.map((s, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    let y = top + (bottom - top) * t + (rand() - 0.5) * ((bottom - top) / n) * 0.6;
    if (i > 0) {
      // Zig-zag sideways by 8–22 mm, bouncing off the margins.
      const step = 8 + rand() * 14;
      const dir = rand() < 0.5 ? -1 : 1;
      x = x + dir * step;
      if (x < left || x > right) x = x - 2 * dir * step;
      x = Math.min(right, Math.max(left, x));
    }
    if (Math.hypot(x - NFC[0], y - NFC[1]) < NFC_CLEAR) x = NFC[0] - NFC_CLEAR - 2;
    y = Math.min(bottom, Math.max(top, y));
    const r = 2.2 + 1.8 * Math.max(0, Math.min(1, s.matchStrength ?? 0.6));
    return { artworkId: s.artworkId, index: i, at: [x, y] as Pt, r, status: s.status };
  });
}

/** Dot-matrix star: dots along 8 rays (long and short), like a fiber-laser star. */
export function dotStar([cx, cy]: Pt, r: number): string[] {
  const out = [`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(Math.max(0.5, r * 0.16))}" fill="#000" stroke="none"/>`];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 - Math.PI / 2;
    const len = k % 2 === 0 ? r : r * 0.55;
    const dots = k % 2 === 0 ? Math.max(3, Math.round(r / 0.6)) : Math.max(2, Math.round(r / 1));
    for (let d = 1; d <= dots; d++) {
      const t = d / dots;
      out.push(`<circle cx="${f(cx + Math.cos(a) * len * t)}" cy="${f(cy + Math.sin(a) * len * t)}" r="${f(0.28 * (1 - t * 0.4))}" fill="#000" stroke="none"/>`);
    }
  }
  return out;
}

export function dottedLine(a: Pt, b: Pt, gap = 1.1, r = 0.22): string[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.floor(len / gap));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return `<circle cx="${f(a[0] + (b[0] - a[0]) * t)}" cy="${f(a[1] + (b[1] - a[1]) * t)}" r="${r}" fill="#000" stroke="none"/>`;
  });
}

/** Shorten a segment so it starts/ends just outside each star. */
export function trim(a: Pt, b: Pt, ra: number, rb: number): [Pt, Pt] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  return [[a[0] + ux * (ra + 0.8), a[1] + uy * (ra + 0.8)], [b[0] - ux * (rb + 0.8), b[1] - uy * (rb + 0.8)]];
}

export interface Constellation {
  stars: StarPos[];
  engrave: string[]; // laser elements (completed + skipped only)
  preview: string[]; // on-screen extras (upcoming stars, faint)
}

export function buildConstellation(stops: RouteStop[], sharedStops: SharedStop[], seed: string): Constellation {
  const stars = layoutStars(stops, seed);
  const engrave: string[] = [];
  const preview: string[] = [];

  // Lines between consecutive stops once both have been reached (completed or skipped).
  for (let i = 1; i < stars.length; i++) {
    const a = stars[i - 1], b = stars[i];
    const [p, q] = trim(a.at, b.at, a.r, b.r);
    const reached = a.status !== 'upcoming' && b.status !== 'upcoming';
    const documented = !!stops[i].connectionId && !!findConnection(a.artworkId, b.artworkId);
    if (!reached) {
      preview.push(`<path d="${pathD([p, q])}" stroke="#000" stroke-opacity="0.18" stroke-width="0.25" stroke-dasharray="0.6 1.2" fill="none"/>`);
    } else if (documented && a.status === 'completed' && b.status === 'completed') {
      engrave.push(`<path d="${pathD([p, q])}" stroke-width="0.35"/>`);
    } else {
      engrave.push(...dottedLine(p, q));
    }
  }

  for (const s of stars) {
    if (s.status === 'completed') engrave.push(...dotStar(s.at, s.r));
    else if (s.status === 'skipped') engrave.push(`<circle cx="${f(s.at[0])}" cy="${f(s.at[1])}" r="${f(s.r * 0.55)}" stroke-width="0.35"/>`);
    else preview.push(`<g opacity="0.22">${dotStar(s.at, s.r).join('')}</g>`);
  }

  // Shared stops: a line off the card edge, toward the other visitor.
  for (const sh of sharedStops) {
    const s = stars.find((x) => x.artworkId === sh.artworkId);
    if (!s) continue;
    const rad = (sh.angle * Math.PI) / 180;
    const c = Math.cos(rad), sn = Math.sin(rad);
    const tx = c > 0 ? (CARD_W - 2 - s.at[0]) / c : c < 0 ? (2 - s.at[0]) / c : Infinity;
    const ty = sn > 0 ? (CARD_H - 2 - s.at[1]) / sn : sn < 0 ? (2 - s.at[1]) / sn : Infinity;
    const t = Math.min(tx, ty);
    const start: Pt = [s.at[0] + c * (s.r + 1.2), s.at[1] + sn * (s.r + 1.2)];
    engrave.push(`<path d="${pathD([start, [s.at[0] + c * t, s.at[1] + sn * t]])}" stroke-width="0.3"/>`);
  }

  return { stars, engrave, preview };
}

export function constellationSvg(stops: RouteStop[], sharedStops: SharedStop[], seed: string): string {
  const c = buildConstellation(stops, sharedStops, seed);
  return svgDocument(CARD_W, CARD_H, [
    { id: 'cut', elements: [`<rect x="0" y="0" width="${f(CARD_W)}" height="${f(CARD_H)}" rx="3" ry="3"/>`] },
    { id: 'engrave', elements: c.engrave },
  ], 'Invisible Thread — card front (constellation)');
}
