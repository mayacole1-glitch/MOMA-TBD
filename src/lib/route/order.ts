import type { Artwork } from '../types';

/**
 * Walking order: lowest floor first, then up (visitors start near the entrance and climb),
 * then by gallery number (neighbouring numbers are neighbouring rooms; named spaces
 * like the Sculpture Garden come after the numbered galleries), then chronologically.
 * Unknown floors go last.
 */
export function walkingOrder(works: Artwork[]): Artwork[] {
  return [...works].sort((a, b) =>
    (a.floor ?? 99) - (b.floor ?? 99) ||
    (a.gallery ?? '\uffff').localeCompare(b.gallery ?? '\uffff', undefined, { numeric: true }) || // no gallery: end of the floor
    (a.dateBegin ?? 9999) - (b.dateBegin ?? 9999),
  );
}

/** True if the works are already in walking order (floor, then gallery). */
export function isWalkingOrder(works: Artwork[]): boolean {
  const sorted = walkingOrder(works);
  return works.every((w, i) => w.id === sorted[i].id);
}
