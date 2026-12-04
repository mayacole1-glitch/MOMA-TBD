import { artworks, DEMO_WORK, getArtwork } from '../data';
import { ClaudeUnavailable, cleanText } from '../claude';
import { isDemo } from '../config';
import type { CalibrationAnswers, RouteStop } from '../types';
import { claudeRoute, pickCandidates } from './claudeRoute';
import { bestFloors, onFloors } from './compact';
import { fallbackRoute, toStops } from './fallback';
import { buildProfile, type Profile } from './profile';
import { scoreAll } from './score';

const ROLES = ['Cartographer', 'Keeper', 'Collector', 'Listener', 'Weaver', 'Navigator', 'Gardener', 'Archivist'];
const THINGS: Record<string, string> = {
  memory: 'Echoes', material: 'Surfaces', identity: 'Faces', ritual: 'Small Rites', movement: 'Currents', technology: 'Signals', place: 'Thresholds',
  night: 'Quiet Hours', water: 'Tides', city: 'Lit Windows', nature: 'Slow Growth', portrait: 'Glances', geometry: 'Clean Lines', color: 'Bright Things',
};
/** A title for the visitor when Claude isn't available: stable per card, steered by their thread. */
export function fallbackPersona(p: Profile, seed: string): string {
  let h = 7;
  for (const c of seed + (p.wish ?? '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const top = p.focus[0] ?? Object.entries(p.themes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'memory';
  return `The ${ROLES[h % ROLES.length]} of ${THINGS[top] ?? 'Echoes'}`;
}

export interface RouteResult {
  stops: RouteStop[];
  intro: string;
  persona: string;
  source: 'claude' | 'fallback' | 'demo';
  profile: Profile;
  error?: string;
}

/**
 * answers → profile → score the pool → Claude picks and explains (validated)
 *        ↘ on any error, timeout, or demo mode: deterministic diverse route
 */
export async function generateRoute(answers: CalibrationAnswers, seed: string): Promise<RouteResult> {
  const profile = buildProfile(answers);
  // Easy to walk: choose one floor (or two neighbouring floors) first, then pick works there.
  const all = scoreAll(artworks, profile, seed);
  let scored = onFloors(all, bestFloors(all, 8, isDemo() ? DEMO_WORK.floor ?? undefined : undefined));
  // Demo: the route always includes Warhol's Flowers, the work on the film's keychain.
  if (isDemo()) scored = [{ artwork: DEMO_WORK, score: (scored[0]?.score ?? 1) + 1, match: 1, why: ['theme:nature'] }, ...scored.filter((s) => !s.artwork.artists.some((a) => a.id === DEMO_WORK.artists[0].id))];
  const candidates = pickCandidates(scored);

  try {
    const r = await claudeRoute(answers, profile, candidates);
    const works = r.stops.map((s) => getArtwork(s.artworkId)!);
    const reasons = new Map(r.stops.map((s) => [s.artworkId, cleanText(s.personalReason)]));
    const links = new Map(r.stops.filter((s) => s.personalLink).map((s) => [s.artworkId, cleanText(s.personalLink)]));
    const match = new Map(scored.map((s) => [s.artwork.id, s.match]));
    const persona = /^The \S+( \S+){1,4}$/.test((r.persona ?? '').trim()) ? cleanText(r.persona!) : fallbackPersona(profile, seed);
    return { stops: toStops(works, reasons, links, match), intro: cleanText(r.intro), persona, source: 'claude', profile };
  } catch (e) {
    const fb = fallbackRoute(scored, profile);
    return {
      ...fb,
      persona: fallbackPersona(profile, seed),
      source: isDemo() ? 'demo' : 'fallback',
      profile,
      error: e instanceof ClaudeUnavailable ? undefined : String(e),
    };
  }
}
