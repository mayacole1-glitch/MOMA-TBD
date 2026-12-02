import { artworks } from './data';
import { findConnection } from './data';
import type { RouteStop } from './types';

/**
 * Phase 1 stand-in for route generation: the first `n` artworks sorted by
 * floor. Phase 3 replaces this with Claude + the tag-matching fallback.
 */
export function stubRoute(n = 6): RouteStop[] {
  const picks = [...artworks].sort((a, b) => b.floor - a.floor).slice(0, n);
  return picks.map((a, i) => ({
    artworkId: a.id,
    personalReason: 'Placeholder reason. Claude will link this work to your Tuning In answers.',
    connectionId: i > 0 ? findConnection(picks[i - 1].id, a.id)?.id ?? null : null,
    status: 'upcoming',
  }));
}
