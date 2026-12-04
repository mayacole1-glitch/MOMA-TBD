import { store, updateActive } from './session';

const TAP_GAP_MS = 4000; // a phone can read the tag twice in one touch: count that as one tap

/**
 * A star was read at "the next artwork": light the next stop on the active card.
 * Returns where the app should go, or null if the card has no route yet.
 * (Taps relayed from the reader phone are already de-duplicated there: pass false.)
 */
export function lightNextStar(guardDoubleRead = true): string | null {
  const id = store.getActiveCardId();
  const session = id ? store.load(id) : null;
  const route = session?.route;
  if (!session || !route || session.phase === 'new' || session.phase === 'calibrating') return null;
  if (session.phase === 'revealed') return '/reveal';
  if (session.phase === 'exported') return '/export';
  const lastLit = route.filter((s) => s.status === 'completed').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))[0];
  if (guardDoubleRead && lastLit && Date.now() - (lastLit.completedAt ?? 0) < TAP_GAP_MS) return `/lit/${lastLit.artworkId}`;
  const nextStop = route.find((s) => s.status !== 'completed' && s.status !== 'skipped');
  if (!nextStop) return '/reveal';
  updateActive((s) => { const st = s.route?.find((r) => r.artworkId === nextStop.artworkId); if (st) { st.status = 'completed'; st.completedAt = Date.now(); } });
  return `/lit/${nextStop.artworkId}`;
}
