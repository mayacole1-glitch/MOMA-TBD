/**
 * Where a gallery sits on its floor, as (u, v) in 0..1 across the gallery wing
 * (u: west → east, v: north → south). Read off MoMA's floor plans for floors 2, 4 and 5;
 * other floors and unnumbered spaces get a stable spot from a hash. Approximate: it is
 * used to place stars on the stacked-floor route map, not for navigation.
 */
type XY = [number, number];
const F5: Record<number, XY> = { 500: [570, 170], 501: [430, 185], 502: [475, 120], 503: [355, 120], 504: [355, 185], 505: [300, 120], 506: [300, 250], 507: [258, 120], 508: [172, 120], 509: [125, 120], 510: [80, 120], 511: [80, 220], 512: [80, 275], 513: [80, 320], 514: [80, 420], 515: [25, 395], 516: [185, 275], 517: [300, 312], 518: [390, 298], 519: [300, 422], 520: [390, 422], 521: [470, 422], 522: [390, 357], 523: [545, 357] };
const F4: Record<number, XY> = { 400: [612, 152], 401: [476, 172], 402: [476, 105], 403: [380, 105], 404: [380, 172], 405: [322, 105], 406: [340, 240], 407: [278, 105], 408: [138, 105], 409: [90, 105], 410: [136, 210], 411: [88, 210], 412: [88, 278], 413: [30, 395], 414: [200, 298], 415: [322, 316], 416: [417, 298], 417: [322, 422], 418: [417, 357], 419: [417, 422], 420: [507, 357], 421: [583, 357] };
const F2: Record<number, XY> = { 201: [390, 182], 202: [298, 182], 203: [298, 118], 204: [390, 118], 205: [256, 118], 206: [172, 118], 207: [82, 118], 208: [82, 220], 209: [82, 317], 210: [25, 390], 211: [116, 390], 212: [185, 390], 213: [298, 407], 214: [370, 407], 215: [298, 319], 216: [298, 245] };
const PLANS: Record<number, { pts: Record<number, XY>; x0: number; w: number; y0: number; h: number }> = {
  5: { pts: F5, x0: 10, w: 640, y0: 105, h: 365 },
  4: { pts: F4, x0: 10, w: 690, y0: 92, h: 386 },
  2: { pts: F2, x0: 8, w: 517, y0: 105, h: 363 },
};
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

export function galleryUV(floor: number | null, gallery: string | null, id: string): XY {
  const num = gallery ? parseInt(gallery, 10) : NaN;
  const plan = floor != null ? PLANS[floor] : undefined;
  const p = plan && Number.isFinite(num) ? plan.pts[num] : undefined;
  const j = (hash(id) - 0.5) * 0.08; // works in the same gallery don't sit on top of each other
  if (plan && p) return [Math.min(0.94, Math.max(0.06, (p[0] - plan.x0) / plan.w + j)), Math.min(0.9, Math.max(0.1, (p[1] - plan.y0) / plan.h - j))];
  return [0.15 + 0.7 * hash(id + 'u'), 0.2 + 0.6 * hash(id + 'v')];
}

/** A point on the route map's stacked floors (viewBox 342 × 370; floor 5 on top, floor 1 at the bottom). */
export function slabPoint(floor: number | null, gallery: string | null, id: string): XY {
  const k = Math.min(4, Math.max(0, 5 - (floor ?? 3))); // floor 6 shares the top slab
  const [u, v] = galleryUV(floor, gallery, id);
  const uu = 0.08 + 0.84 * u, vv = 0.14 + 0.72 * v;
  return [Math.round(14 + 276 * uu + 34 * vv), Math.round(16 + 72 * k - 10 * uu + 52 * vv)];
}

export const FLOOR_CAPTION: Record<number, string> = {
  1: 'FL 1 · LOBBY · SCULPTURE GARDEN',
  2: 'FL 2 · COLLECTION 1980s–PRESENT · 201–216',
  3: 'FL 3 · 3 NORTH · 3 SOUTH · 3 EAST',
  4: 'FL 4 · COLLECTION 1950s–1970s · 400–421',
  5: 'FL 5 · COLLECTION 1880s–1940s · 500–523',
  6: 'FL 6 · SPECIAL EXHIBITIONS',
};
