import { useEffect } from 'react';
import { navigate } from '../lib/router';
import { openCard, resumePath, updateActive } from '../lib/session';

const TAP_GAP_MS = 4000; // a phone can read the tag twice in one touch: count that as one tap

/**
 * Entry point from the NFC tag: #/card/:cardId
 *
 * The same tag does everything. First tap: start (or return to) the questions.
 * Once the route exists, every tap stands in for the reader at the next artwork:
 * it lights the next star and plays the transition; after the last star it opens
 * the blind box.
 */
export function Card({ cardId }: { cardId: string }) {
  useEffect(() => {
    const clean = cardId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!clean) return navigate('/', { replace: true });
    const { session } = openCard(clean);
    const route = session.route;
    if (!route || session.phase === 'new' || session.phase === 'calibrating' || session.phase === 'revealed' || session.phase === 'exported') {
      return navigate(resumePath(session), { replace: true });
    }
    const lastLit = route.filter((s) => s.status === 'completed').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))[0];
    if (lastLit && Date.now() - (lastLit.completedAt ?? 0) < TAP_GAP_MS) return navigate(`/lit/${lastLit.artworkId}`, { replace: true });
    const nextStop = route.find((s) => s.status !== 'completed' && s.status !== 'skipped');
    if (!nextStop) return navigate('/reveal', { replace: true });
    updateActive((s) => { const st = s.route?.find((r) => r.artworkId === nextStop.artworkId); if (st) { st.status = 'completed'; st.completedAt = Date.now(); } });
    navigate(`/lit/${nextStop.artworkId}`, { replace: true });
  }, [cardId]);

  return <p className="muted" role="status">Reading your card…</p>;
}
