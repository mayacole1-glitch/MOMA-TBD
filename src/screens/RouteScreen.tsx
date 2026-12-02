import { AluminumCard, CARD_W, CARD_H, type PreviewStar } from '../components/AluminumCard';
import { REVEAL_THRESHOLD } from '../lib/config';
import { getArtwork, connections } from '../lib/data';
import { href } from '../lib/router';
import { completedCount, useActiveSession } from '../lib/session';
import { NoCard } from './NoCard';

export function RouteScreen() {
  const session = useActiveSession();
  if (!session) return <NoCard />;
  if (!session.route) {
    return (
      <>
        <h2>No route yet</h2>
        <a className="btn btn--primary" href={href('/calibrate')}>Start Tuning In</a>
      </>
    );
  }

  const route = session.route;
  // Placeholder layout: a loose zig-zag. Phase 4 replaces this with the real constellation.
  const stars: PreviewStar[] = route.map((r, i) => ({
    x: CARD_W * (0.25 + 0.5 * ((i * 0.618) % 1)),
    y: 18 + (i * (CARD_H - 36)) / Math.max(1, route.length - 1),
    state: r.status,
  }));
  const done = completedCount(session);

  return (
    <>
      <span className="eyebrow">Your constellation</span>
      <h2>{route.length} stops</h2>
      <div className="card-preview">
        <AluminumCard stars={stars} label={`Card with ${done} of ${route.length} stars engraved`} />
      </div>

      <h3>Your thread</h3>
      <ol className="stack" style={{ paddingLeft: '1.25rem' }}>
        {route.map((stop) => {
          const art = getArtwork(stop.artworkId);
          const conn = connections.find((c) => c.id === stop.connectionId);
          return (
            <li key={stop.artworkId}>
              <a href={href('/station/' + stop.artworkId)}>
                <strong>{art?.title ?? stop.artworkId}</strong>
              </a>{' '}
              <span className="muted">
                — {art?.artist}, floor {art?.floor} · {stop.status}
                {conn ? ` · documented link (${conn.type})` : ''}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="spacer" />
      {done >= REVEAL_THRESHOLD ? (
        <a className="btn btn--pink" href={href('/reveal')}>Open your blind box</a>
      ) : (
        <div className="lock">
          <span aria-hidden>🔒</span>
          <span>{REVEAL_THRESHOLD - done} more stops until your blind box opens.</span>
        </div>
      )}
    </>
  );
}
