import type { Artwork } from '../types';

const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
const where = (a: Artwork) => (a.gallery ? (/^\d/.test(a.gallery) ? `gallery ${a.gallery}` : a.gallery) : null);

/** Plain walking directions from one stop to the next (floors and galleries only). */
export function directionsTo(from: Artwork | undefined, to: Artwork): { headline: string; detail: string } {
  const place = where(to);
  if (to.floor == null) return { headline: 'Next stop', detail: 'Ask a guard or check the museum map for where to find it.' };
  if (!from || from.floor == null) {
    return { headline: `Floor ${to.floor}`, detail: place ? `Find ${place} on floor ${to.floor}.` : `It’s on floor ${to.floor}.` };
  }
  if (from.floor === to.floor) {
    if (place && from.gallery === to.gallery) return { headline: 'Same gallery', detail: 'It’s right here in this gallery. Take a look around.' };
    return { headline: `Stay on floor ${to.floor}`, detail: place ? `Walk to ${place}.` : `It’s on this floor.` };
  }
  const diff = to.floor - from.floor;
  const n = Math.abs(diff);
  const dir = diff < 0 ? 'down' : 'up';
  return {
    headline: `Go ${dir} to floor ${to.floor}`,
    detail: `Take the stairs or an elevator ${dir} ${NUM[n] ?? n} floor${n === 1 ? '' : 's'}${place ? `, then find ${place}` : ''}.`,
  };
}
