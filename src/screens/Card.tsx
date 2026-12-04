import { useEffect } from 'react';
import { navigate } from '../lib/router';
import { openCard, resumePath } from '../lib/session';
import { lightNextStar } from '../lib/tap';

/**
 * Entry point from the NFC tag: #/card/:cardId
 *
 * First tap: start (or return to) the questions. Once the route exists, a tap stands
 * in for the reader at the next artwork: it lights the next star; after the last
 * star it opens the blind box. (On a phone set up as the reader, App shows Reader
 * instead and the tap is sent to the visitor's phone.)
 */
export function Card({ cardId }: { cardId: string }) {
  useEffect(() => {
    const clean = cardId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!clean) return navigate('/', { replace: true });
    const { session } = openCard(clean);
    navigate(lightNextStar() ?? resumePath(session), { replace: true });
  }, [cardId]);

  return <p className="muted" role="status">Reading your card…</p>;
}
