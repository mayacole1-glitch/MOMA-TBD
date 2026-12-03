import type { Scored } from './score';

/**
 * Keep routes easy to walk: every stop is on ONE floor, or on TWO neighbouring floors
 * (e.g. 5 and 4), never 2 → 5 → 1. We choose the floors before any works are picked:
 * each single floor and each pair of neighbouring floors is rated by how well its best
 * works match the visitor, with a bonus for staying on one floor.
 */
export const SINGLE_FLOOR_BONUS = 1.12; // one floor wins unless two floors match clearly better
const MIN_WORKS_IN_WINDOW = 14; // enough choice for Claude and for a varied route

export function bestFloors(scored: Scored[], stops = 7): number[] {
  const floors = [...new Set(scored.map((s) => s.artwork.floor).filter((f): f is number => f != null))].sort((a, b) => a - b);
  const windows: number[][] = [];
  for (const f of floors) {
    windows.push([f]);
    if (floors.includes(f + 1)) windows.push([f + 1, f]);
  }
  let best: number[] = floors, bestValue = -Infinity;
  for (const w of windows) {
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
    if (w.length === 1) value *= SINGLE_FLOOR_BONUS;
    if (value > bestValue) { bestValue = value; best = w; }
  }
  return best;
}

/** Only the works on the chosen floors (falls back to everything if that's too few). */
export function onFloors(scored: Scored[], floors: number[]): Scored[] {
  const inside = scored.filter((s) => s.artwork.floor != null && floors.includes(s.artwork.floor));
  return inside.length >= MIN_WORKS_IN_WINDOW ? inside : scored;
}
