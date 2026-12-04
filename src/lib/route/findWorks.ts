import { artworks } from '../data';
import type { Artwork } from '../types';

/**
 * Works shown in "What do you see hiding in this image?": abstract or ambiguous pieces from
 * MoMA's collection data, hand-picked from the on-view pool (object IDs from the MoMA dataset).
 * Only works that are in the current pool and have an image are used, so the list survives
 * pool rebuilds. To add or remove a work, edit the IDs.
 */
const FIND_IDS = [
  88311, 151039, 450964, 79040, 450965, 421939, 136175, 78444, 78320, 459900, 459902, 78677, 79865, 80564, 80604, 80496, 78634,
  79347, 78719, 33235, 79763, 79321, 79242, 78901, 78472, 80467, 79452, 79418, 78841, 79001, 78728, 80388, 78651, 79251, 78699,
  79474, 79523, 80269, 80565, 79691, 78335, 220979, 78348, 79309, 80104, 79929, 79492, 79450, 79846, 78617,
];
const ids = new Set(FIND_IDS);
export const FIND_WORKS: Artwork[] = artworks.filter((a) => ids.has(a.objectID) && !!a.image);

const LAST = 'it:lastFind';
/** A random work, never the same one twice in a row on this phone. */
export function pickFindWork(): Artwork | undefined {
  if (!FIND_WORKS.length) return undefined;
  let last = '';
  try { last = localStorage.getItem(LAST) ?? ''; } catch { /* private mode */ }
  const pool = FIND_WORKS.length > 1 ? FIND_WORKS.filter((a) => a.id !== last) : FIND_WORKS;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  try { localStorage.setItem(LAST, pick.id); } catch { /* private mode */ }
  return pick;
}
