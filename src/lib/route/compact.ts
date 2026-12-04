import type { Scored } from './score';

/**
 * Keep routes easy to walk: every stop is on TWO neighbouring floors (e.g. 5 and 4), or
 * on ONE floor, never 2 → 5 → 1. We choose the floors before any works are picked: each
 * single floor and each pair of neighbouring floors is rated by how well its best works
 * match the visitor. Two floors are preferred, so most visits cross more of the museum;
 * a single floor still wins when it matches clearly better.
 */
export const TWO_FLOOR_BONUS = 1.15;
const MIN_WORKS_IN_WINDOW = 14; // enough choice for Claude and for a varied route

export function bestFloors(scored: Scored[], stops = 7, mustInclude?: number): number[] {
  const floors = [...new Set(scored.map((s) => s.artwork.floor).filter((f): f is number => f != null))].sort((a, b) => a - b);
  const windows: number[][] = [];
  for (const f of floors) {
    windows.push([f]);
    if (floors.includes(f + 1)) windows.push([f + 1, f]);
  }
  let best: number[] = floors, bestValue = -Infinity;
  for (const w of windows) {
    if (mustInclude != null && !w.includes(mustInclude)) continue;
    const inside = scored.filter((s) => s.artwork.floor != null && w.includes(s.artwork.floor));
    if (inside.length < MIN_WORKS_IN_WINDOW) continue;
    // Quality = the visitor's best matches here, one per artist (scored is best-first).
    const artists = new Set<number>();
    let value = 0, n = 0;
    for (const s of inside) {
      if (n >= stops) break;
      if (s.artwork.artists.some((p) => artists.has(p.id))) continue;
      s.artwork.artists.forEach((p) => artists.add(p.id));
      value += s.score;
      n++;
    }
    if (w.length === 2) value *= TWO_FLOOR_BONUS;
    if (value > bestValue) { bestValue = value; best = w; }
  }
  return best;
}

/** Only the works on the chosen floors (falls back to everything if that's too few). */
export function onFloors(scored: Scored[], floors: number[]): Scored[] {
  const inside = scored.filter((s) => s.artwork.floor != null && floors.includes(s.artwork.floor));
  if (inside.length < MIN_WORKS_IN_WINDOW) return scored;
  if (floors.length < 2) return inside;
  // Two floors: alternate each floor's best works at the top of the list (two from the
  // stronger floor, then one from the other), so the picked route really uses both.
  const [a, b] = floors.map((f) => inside.filter((s) => s.artwork.floor === f)).sort((x, y) => (y[0]?.score ?? 0) - (x[0]?.score ?? 0));
  const head: Scored[] = [];
  for (let i = 0, j = 0; head.length < 30 && (i < a.length || j < b.length);) {
    if (i < a.length) head.push(a[i++]);
    if (i < a.length && head.length % 3 === 1) head.push(a[i++]);
    if (j < b.length) head.push(b[j++]);
  }
  const used = new Set(head);
  return [...head, ...inside.filter((s) => !used.has(s))];
}
