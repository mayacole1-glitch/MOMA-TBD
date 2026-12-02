import type { Artwork } from '../types';
import { clipSegment, f, pointInPoly, type Poly, type Pt } from './geom';

/**
 * Engraving motifs for the card-back collage. Each one echoes a way of making
 * art (a technique or a movement's visual language) without reproducing any
 * image. All output is pre-clipped to the piece and to the pieces above it.
 */
export type Motif =
  | 'stipple' | 'halftone' | 'swirl' | 'bands' | 'destijl' | 'drip' | 'target' | 'stripes'
  | 'constructivist' | 'biomorphic' | 'typewriter' | 'repeat' | 'weave' | 'contour' | 'plan'
  | 'scanline' | 'crosshatch' | 'isometric';

/** Shown to Claude (and used for captions). */
export const MOTIFS: Record<Motif, string> = {
  stipple: 'pointillist stipple of tiny dots (Seurat, Signac, Neo-Impressionism)',
  halftone: 'photographic halftone dot screen (photography, printed images)',
  swirl: 'swirling flow lines like expressive brushwork (Van Gogh, Munch, Expressionism)',
  bands: 'soft stacked horizontal bands of tone (Rothko, Color Field painting)',
  destijl: 'grid of thick black lines and blocks (Mondrian, De Stijl, Rietveld)',
  drip: 'tangled poured lines and splatters (Pollock, Krasner, gestural abstraction)',
  target: 'concentric rings (Jasper Johns, Kenneth Noland, Orphism)',
  stripes: 'vertical stripes and a single zip (Barnett Newman, Frank Stella, Agnes Martin)',
  constructivist: 'diagonal bars, circles and arcs (Popova, Lissitzky, Malevich, Bauhaus, Kandinsky)',
  biomorphic: 'floating soft organic shapes (Miró, Arp, Calder, Matisse cut-outs, Surrealism)',
  typewriter: 'lines of typed text marks (conceptual and text-based art, posters, books)',
  repeat: 'a grid of one repeated small mark (Warhol, Kusama, Pop and serial art)',
  weave: 'over-under woven texture (textiles, fibre art)',
  contour: 'topographic contour lines around a form (sculpture, objects)',
  plan: 'architectural plan lines (architecture, buildings)',
  scanline: 'horizontal scan lines (film, video, screens)',
  crosshatch: 'fine crosshatching (drawing, etching, printmaking)',
  isometric: 'isometric construction grid (industrial design, products, furniture)',
};

// ---------- choosing a motif for an artwork (rules; Claude can override) ----------

const ARTIST_MOTIF: [RegExp, Motif][] = [
  [/seurat|signac|cross, henri|luce|rysselberghe|pissarro/i, 'stipple'],
  [/van gogh|munch|kirchner|soutine|kokoschka|nolde|schiele|heckel|pechstein/i, 'swirl'],
  [/rothko|frankenthaler|morris louis|clyfford still|gottlieb|helen frankenthaler|olitski/i, 'bands'],
  [/mondrian|doesburg|rietveld|huszár|vantongerloo|van der leck/i, 'destijl'],
  [/pollock|krasner|de kooning|joan mitchell|kline|twombly|tobey|gorky/i, 'drip'],
  [/jasper johns|noland|delaunay|kupka/i, 'target'],
  [/newman|stella|agnes martin|ellsworth kelly|bridget riley|reinhardt|ryman|judd/i, 'stripes'],
  [/popova|lissitzky|malevich|rodchenko|moholy-nagy|kandinsky|stepanova|klucis|léger|leger|taeuber|exter|bayer|albers|schlemmer|gabo/i, 'constructivist'],
  [/miró|miro|arp|calder|matisse|tanguy|noguchi|hepworth|ernst|masson|matta|kusama/i, 'biomorphic'],
  [/holzer|kosuth|weiner|baldessari|kruger|ono|ruscha|broodthaers|art & language|vaništa|vanista|kawara|gonzalez-torres/i, 'typewriter'],
  [/warhol|lichtenstein|hirst|indiana|oldenburg|rosenquist|wesselmann/i, 'repeat'],
];

export function motifFor(a: Artwork): Motif {
  const who = a.artist;
  for (const [re, m] of ARTIST_MOTIF) if (re.test(who)) return m;
  const text = `${a.title} ${a.description ?? ''} ${a.medium}`;
  if (a.tags.materials.includes('textile')) return 'weave';
  if (/target|circle|disk|sun\b|orb/i.test(text)) return 'target';
  if (/\b(text|word|letter|typewrit|book|poster|alphabet|sign)\b/i.test(text)) return 'typewriter';
  if (/screenprint|silkscreen|multiple/i.test(text)) return 'repeat';
  switch (a.classification) {
    case 'Photograph': return 'halftone';
    case 'Sculpture': case 'Installation': return 'contour';
    case 'Architecture': return 'plan';
    case 'Design': return /chair|lamp|table|car|radio|machine|kettle|appliance/i.test(text) ? 'isometric' : 'biomorphic';
    case 'Moving Image': case 'Video': case 'Media': case 'Performance': return 'scanline';
    case 'Drawing': case 'Print': case 'Illustrated Book': return 'crosshatch';
    case 'Multiple': return 'repeat';
    case 'Painting': {
      if (/composition|construction|architectonic|suprematist|abstract/i.test(text)) return 'constructivist';
      const y = a.dateBegin ?? 1950;
      if (y < 1905) return 'stipple';
      if (y < 1940) return 'swirl';
      if (y < 1965) return 'drip';
      return 'bands';
    }
  }
  return 'crosshatch';
}

/** Cut-paper shape that suits each motif. */
export type PieceShape = 'torn' | 'rect' | 'circle' | 'arch' | 'blob' | 'strip';
export const SHAPE_FOR_MOTIF: Record<Motif, PieceShape> = {
  stipple: 'torn', halftone: 'rect', swirl: 'torn', bands: 'rect', destijl: 'rect', drip: 'torn', target: 'circle',
  stripes: 'strip', constructivist: 'arch', biomorphic: 'blob', typewriter: 'rect', repeat: 'rect', weave: 'torn',
  contour: 'blob', plan: 'rect', scanline: 'rect', crosshatch: 'torn', isometric: 'arch',
};

// ---------- drawing ----------

interface Ctx {
  poly: Poly;
  cover: Poly[];
  rand: () => number;
  c: Pt; // centre
  R: number; // radius that covers the piece
}

const visible = (ctx: Ctx, p: Pt) => pointInPoly(p, ctx.poly) && !ctx.cover.some((q) => pointInPoly(p, q));
const dot = ([x, y]: Pt, r: number) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#000" stroke="none"/>`;

/** Clip a polyline; returns one path element (or nothing). */
function polyline(ctx: Ctx, pts: Pt[], width?: number): string[] {
  let d = '';
  let last: Pt | null = null;
  for (let i = 0; i < pts.length - 1; i++) {
    for (const [a, b] of clipSegment(pts[i], pts[i + 1], ctx.poly, ctx.cover)) {
      if (!last || Math.hypot(last[0] - a[0], last[1] - a[1]) > 1e-3) d += `M${f(a[0])} ${f(a[1])}`;
      d += `L${f(b[0])} ${f(b[1])}`;
      last = b;
    }
  }
  return d ? [`<path d="${d}"${width ? ` stroke-width="${width}"` : ''}/>`] : [];
}

const segs = (ctx: Ctx, list: [Pt, Pt][], width?: number) => {
  let d = '';
  for (const [a, b] of list) for (const [p, q] of clipSegment(a, b, ctx.poly, ctx.cover)) d += `M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}`;
  return d ? [`<path d="${d}"${width ? ` stroke-width="${width}"` : ''}/>`] : [];
};

/** Parallel lines across the piece, in a band [from, to] of offsets (default: all). */
function hatch(ctx: Ctx, angle: number, spacing: number, from = -ctx.R, to = ctx.R, jitter = 0): [Pt, Pt][] {
  const out: [Pt, Pt][] = [];
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let d = from; d <= to; d += spacing) {
    const mx = ctx.c[0] - s * d, my = ctx.c[1] + c * d;
    const j1 = (ctx.rand() - 0.5) * jitter, j2 = (ctx.rand() - 0.5) * jitter;
    out.push([[mx - c * (ctx.R + j1), my - s * (ctx.R + j1)], [mx + c * (ctx.R + j2), my + s * (ctx.R + j2)]]);
  }
  return out;
}

function ring(c: Pt, r: number, n = 64, wobble = 0, phase = 0): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const w = r * (1 + wobble * Math.sin(3 * t + phase) + wobble * 0.5 * Math.cos(5 * t + phase));
    return [c[0] + Math.cos(t) * w, c[1] + Math.sin(t) * w] as Pt;
  });
}

/** Fill a polygon region with hatch (used for "solid" blocks). */
function fillRegion(ctx: Ctx, region: Poly, angle: number, spacing: number): string[] {
  const inner: Ctx = { ...ctx, cover: ctx.cover };
  const list = hatch(ctx, angle, spacing);
  let d = '';
  for (const [a, b] of list) {
    for (const [p, q] of clipSegment(a, b, region, [])) {
      for (const [p2, q2] of clipSegment(p, q, inner.poly, inner.cover)) d += `M${f(p2[0])} ${f(p2[1])}L${f(q2[0])} ${f(q2[1])}`;
    }
  }
  return d ? [`<path d="${d}"/>`] : [];
}

const rectPoly = (x: number, y: number, w: number, h: number, rot = 0, c: Pt = [x + w / 2, y + h / 2]): Poly => {
  const pts: Pt[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const cs = Math.cos(rot), sn = Math.sin(rot);
  return pts.map(([px, py]) => [c[0] + (px - c[0]) * cs - (py - c[1]) * sn, c[1] + (px - c[0]) * sn + (py - c[1]) * cs]);
};

export function drawMotif(m: Motif, poly: Poly, cover: Poly[], rand: () => number): string[] {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const c: Pt = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const R = Math.max(...poly.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))) + 1;
  const ctx: Ctx = { poly, cover, rand, c, R };
  const angle = rand() * Math.PI;
  const out: string[] = [];

  switch (m) {
    case 'stipple': {
      // Pointillist: fine dots whose density follows soft light and shade.
      const la = rand() * Math.PI * 2, ph = rand() * 6;
      const n = Math.round(R * R * 9);
      for (let i = 0; i < n; i++) {
        const p: Pt = [c[0] + (rand() - 0.5) * 2 * R, c[1] + (rand() - 0.5) * 2 * R];
        const u = ((p[0] - c[0]) * Math.cos(la) + (p[1] - c[1]) * Math.sin(la)) / R;
        const tone = Math.min(1, Math.max(0, 0.5 + 0.45 * u + 0.25 * Math.sin((p[1] - c[1]) / 4 + ph)));
        if (rand() > tone * tone) continue;
        if (visible(ctx, p)) out.push(dot(p, 0.14 + rand() * 0.1));
      }
      return out;
    }
    case 'halftone': {
      const step = 1.15, cs = Math.cos(angle), sn = Math.sin(angle), ph = rand() * 6;
      for (let u = -R; u <= R; u += step)
        for (let v = -R; v <= R; v += step) {
          const p: Pt = [c[0] + u * cs - v * sn, c[1] + u * sn + v * cs];
          if (!visible(ctx, p)) continue;
          const tone = 0.5 + 0.5 * Math.sin(u / 7 + ph) * Math.cos(v / 10 - ph);
          const r = 0.1 + 0.45 * tone;
          if (r > 0.14) out.push(dot(p, r));
        }
      return out;
    }
    case 'swirl': {
      // Streamlines through a curling flow field.
      const k1 = 4 + rand() * 5, k2 = 5 + rand() * 6, ph = rand() * 6;
      const field = (x: number, y: number) => Math.sin((x - c[0]) / k1 + ph) * 1.6 + Math.cos((y - c[1]) / k2 - ph) * 1.6 + Math.atan2(y - c[1], x - c[0]) * 0.5;
      for (let gx = -R; gx < R; gx += 2.4)
        for (let gy = -R; gy < R; gy += 2.4) {
          let p: Pt = [c[0] + gx + rand() * 1.2, c[1] + gy + rand() * 1.2];
          if (!visible(ctx, p)) continue;
          const pts: Pt[] = [p];
          for (let s = 0; s < 9; s++) {
            const a = field(p[0], p[1]);
            p = [p[0] + Math.cos(a) * 0.6, p[1] + Math.sin(a) * 0.6];
            pts.push(p);
          }
          out.push(...polyline(ctx, pts, 0.16));
        }
      return out;
    }
    case 'bands': {
      // Two or three soft-edged rectangles floating on a pale ground (Color Field).
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const w = maxX - minX, h = maxY - minY;
      const mx = w * 0.14, my = h * 0.1;
      const n = 2 + Math.floor(rand() * 2), gap = h * 0.07;
      const hs = Array.from({ length: n }, () => 0.6 + rand() * 0.8);
      const sum = hs.reduce((p2, q) => p2 + q, 0);
      const lines: [Pt, Pt][] = [];
      // pale ground: widely spaced lines
      for (let y = minY; y <= maxY; y += 1.8) lines.push([[minX - 2, y], [maxX + 2, y]]);
      let y = minY + my;
      for (let i = 0; i < n; i++) {
        const bh = ((h - 2 * my - gap * (n - 1)) * hs[i]) / sum;
        const spacing = 0.26 + rand() * 0.22; // tone differs per block
        for (let yy = y; yy <= y + bh; yy += spacing) {
          const edge = Math.min(yy - y, y + bh - yy) / bh; // feather near top/bottom
          const j = (rand() - 0.5) * (1.4 + (edge < 0.15 ? 2 : 0));
          lines.push([[minX + mx + j, yy], [maxX - mx - (rand() - 0.5) * 1.4, yy]]);
        }
        y += bh + gap;
      }
      return segs(ctx, lines);
    }
    case 'destijl': {
      // Recursive splits → thick grid lines, a few solid blocks.
      const rects: [number, number, number, number][] = [[c[0] - R, c[1] - R, 2 * R, 2 * R]];
      for (let i = 0; i < 8; i++) {
        rects.sort((a, b) => b[2] * b[3] - a[2] * a[3]);
        const [x, y, w, h] = rects.shift()!;
        const t = 0.3 + rand() * 0.4;
        if (w > h) rects.push([x, y, w * t, h], [x + w * t, y, w * (1 - t), h]);
        else rects.push([x, y, w, h * t], [x, y + h * t, w, h * (1 - t)]);
      }
      // Fill two smaller cells solid (the "colour" blocks).
      [...rects].sort(() => rand() - 0.5).slice(0, 2).forEach(([x, y, w, h]) =>
        out.push(...fillRegion(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], Math.PI / 4, 0.3)));
      const lines: [Pt, Pt][] = [];
      for (const [x, y, w, h] of rects) {
        for (const o of [-0.35, -0.12, 0.12, 0.35]) {
          lines.push([[x, y + o], [x + w, y + o]], [[x + o, y], [x + o, y + h]]);
        }
      }
      out.push(...segs(ctx, lines, 0.22));
      return out;
    }
    case 'drip': {
      // Long, looping poured lines with momentum, plus splatter.
      for (let i = 0; i < 9; i++) {
        let p: Pt = [c[0] + (rand() - 0.5) * 2 * R, c[1] + (rand() - 0.5) * 2 * R];
        let a = rand() * Math.PI * 2, v = 0;
        const pts: Pt[] = [p];
        for (let s = 0; s < 140; s++) {
          v += (rand() - 0.5) * 0.5; v *= 0.9; a += v;
          p = [p[0] + Math.cos(a) * 0.7, p[1] + Math.sin(a) * 0.7];
          pts.push(p);
        }
        out.push(...polyline(ctx, pts, i % 3 === 0 ? 0.35 : 0.15));
      }
      for (let i = 0; i < R * 3; i++) {
        const p: Pt = [c[0] + (rand() - 0.5) * 2 * R, c[1] + (rand() - 0.5) * 2 * R];
        if (visible(ctx, p)) out.push(dot(p, 0.15 + rand() * rand() * 0.8));
      }
      return out;
    }
    case 'target': {
      // Concentric rings; alternate rings are doubled for a darker band.
      const oc: Pt = [c[0] + (rand() - 0.5) * R * 0.3, c[1] + (rand() - 0.5) * R * 0.3];
      for (let r = 1, i = 0; r < R * 1.4; r += 1.6, i++) {
        out.push(...polyline(ctx, ring(oc, r, 72)));
        if (i % 2 === 0) for (const d of [0.4, 0.8]) out.push(...polyline(ctx, ring(oc, r + d, 72)));
      }
      out.push(dot(oc, 0.8));
      return out;
    }
    case 'stripes': {
      // Vertical bands of different densities, one bold "zip".
      let x = -R;
      while (x < R) {
        const w = 2 + rand() * 5;
        const spacing = rand() < 0.5 ? 0.45 : 1.1;
        out.push(...segs(ctx, hatch(ctx, Math.PI / 2, spacing, x, x + w - 0.8)));
        x += w + 0.8;
      }
      const zx = c[0] + (rand() - 0.5) * R;
      out.push(...segs(ctx, [[[zx, c[1] - R], [zx, c[1] + R]], [[zx + 0.3, c[1] - R], [zx + 0.3, c[1] + R]]], 0.4));
      return out;
    }
    case 'constructivist': {
      // Diagonal bars (solid), a circle, and arcs.
      for (let i = 0; i < 4; i++) {
        const w = R * (0.9 + rand() * 0.9), h = 1.6 + rand() * 3.2;
        const p: Pt = [c[0] + (rand() - 0.5) * R, c[1] + (rand() - 0.5) * R];
        const bar = rectPoly(p[0] - w / 2, p[1] - h / 2, w, h, angle + (i % 2 ? 0.9 : 0) + (rand() - 0.5) * 0.3, p);
        out.push(...fillRegion(ctx, bar, angle + 0.8, 0.4));
      }
      const cc: Pt = [c[0] + (rand() - 0.5) * R * 0.8, c[1] + (rand() - 0.5) * R * 0.8];
      const cr = R * (0.18 + rand() * 0.15);
      out.push(...fillRegion(ctx, ring(cc, cr, 48), -0.6, 0.35));
      for (let k = 0; k < 3; k++) {
        const a0 = rand() * Math.PI * 2;
        const r = R * (0.4 + rand() * 0.6);
        out.push(...polyline(ctx, Array.from({ length: 30 }, (_, i) => [cc[0] + Math.cos(a0 + i * 0.06) * r, cc[1] + Math.sin(a0 + i * 0.06) * r] as Pt), 0.3));
      }
      return out;
    }
    case 'biomorphic': {
      // A few floating soft shapes that don't collide: some solid, some outlined, plus dots.
      const placed: [Pt, number][] = [];
      for (let tries = 0; tries < 80 && placed.length < 5; tries++) {
        const br = R * (0.14 + rand() * 0.2);
        const bc: Pt = [c[0] + (rand() - 0.5) * R * 1.3, c[1] + (rand() - 0.5) * R * 1.3];
        if (placed.some(([pc, pr]) => Math.hypot(pc[0] - bc[0], pc[1] - bc[1]) < (pr + br) * 1.15)) continue;
        placed.push([bc, br]);
      }
      placed.forEach(([bc, br], i) => {
        const shape = ring(bc, br, 60, 0.16 + rand() * 0.1, rand() * 6);
        if (i % 2 === 0) out.push(...fillRegion(ctx, shape, rand() * Math.PI, 0.3));
        else out.push(...polyline(ctx, shape, 0.35));
      });
      for (let i = 0; i < 6; i++) {
        const p: Pt = [c[0] + (rand() - 0.5) * R * 1.5, c[1] + (rand() - 0.5) * R * 1.5];
        if (visible(ctx, p) && !placed.some(([pc, pr]) => Math.hypot(pc[0] - p[0], pc[1] - p[1]) < pr * 1.2)) out.push(dot(p, 0.5 + rand() * 0.5));
      }
      return out;
    }
    case 'typewriter': {
      // Rows of word-length dashes, ragged right, with paragraph gaps.
      const lines: [Pt, Pt][] = [];
      let row = 0;
      for (let y = -R; y < R; y += 1.7, row++) {
        if (rand() < 0.08) continue; // paragraph break
        let x = -R * 0.8;
        const end = R * (0.4 + rand() * 0.45);
        while (x < end) {
          const w = 0.8 + rand() * 3.2;
          lines.push([[c[0] + x, c[1] + y], [c[0] + Math.min(x + w, end), c[1] + y]]);
          x += w + 0.9;
        }
      }
      return segs(ctx, lines, 0.32);
    }
    case 'repeat': {
      // One small mark repeated on a grid (Pop/serial).
      const step = 3.6;
      const kind = Math.floor(rand() * 3);
      for (let u = -R; u <= R; u += step)
        for (let v = -R; v <= R; v += step) {
          const p: Pt = [c[0] + u, c[1] + v];
          if (!visible(ctx, p)) continue;
          if (kind === 0) out.push(dot(p, 1.1));
          else if (kind === 1) out.push(...polyline(ctx, ring(p, 1.2, 20)), dot(p, 0.35));
          else out.push(...fillRegion(ctx, rectPoly(p[0] - 1.1, p[1] - 1.1, 2.2, 2.2), Math.PI / 4, 0.35));
        }
      return out;
    }
    case 'weave': {
      const list: [Pt, Pt][] = [];
      const cell = 2.2, cs = Math.cos(angle), sn = Math.sin(angle);
      const rot = (p: Pt): Pt => [c[0] + p[0] * cs - p[1] * sn, c[1] + p[0] * sn + p[1] * cs];
      for (let u = -R; u < R; u += cell)
        for (let v = -R; v < R; v += cell) {
          const horiz = (Math.round(u / cell) + Math.round(v / cell)) % 2 === 0;
          for (let k = 1; k < 4; k++) {
            const o = (k / 4) * cell;
            list.push(horiz ? [rot([u, v + o]), rot([u + cell, v + o])] : [rot([u + o, v]), rot([u + o, v + cell])]);
          }
        }
      return segs(ctx, list);
    }
    case 'contour': {
      const oc: Pt = [c[0] + (rand() - 0.5) * R * 0.6, c[1] + (rand() - 0.5) * R * 0.6];
      const ph = rand() * 6;
      for (let r = 1.2; r < R * 1.6; r += 1.1) out.push(...polyline(ctx, ring(oc, r, 72, 0.12, ph + r * 0.05)));
      return out;
    }
    case 'plan': {
      const list: [Pt, Pt][] = [];
      const cs = Math.cos(angle), sn = Math.sin(angle);
      const rot = (x: number, y: number): Pt => [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs];
      for (let i = 0; i < 10; i++) {
        const w = 3 + rand() * R, h = 3 + rand() * R, x = (rand() - 0.5) * R, y = (rand() - 0.5) * R;
        const k = [rot(x, y), rot(x + w, y), rot(x + w, y + h), rot(x, y + h)];
        for (let j = 0; j < 4; j++) list.push([k[j], k[(j + 1) % 4]]);
      }
      return [...segs(ctx, list, 0.25), ...segs(ctx, hatch(ctx, angle, 6))];
    }
    case 'scanline':
      return segs(ctx, hatch(ctx, 0, 0.55).filter((_, i) => i % 7 !== 3));
    case 'crosshatch':
      return [...segs(ctx, hatch(ctx, angle, 0.9)), ...segs(ctx, hatch(ctx, angle + Math.PI / 2.4, 1.6))];
    case 'isometric': {
      const list = [...hatch(ctx, Math.PI / 6, 2.2), ...hatch(ctx, -Math.PI / 6, 2.2), ...hatch(ctx, Math.PI / 2, 2.2)];
      return segs(ctx, list, 0.12);
    }
  }
}
