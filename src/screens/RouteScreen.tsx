import { AluminumCard } from '../components/AluminumCard';
import { buildConstellation } from '../lib/laser/constellation';
import { REVEAL_THRESHOLD } from '../lib/config';
import { floorLabel, getArtwork, getConnectionById } from '../lib/data';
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
  const constellation = buildConstellation(route, session.sharedStops, session.cardId);
  const done = completedCount(session);

  return (
    <>
      <span className="eyebrow">Your constellation · {session.routeSource}</span>
      <h2>{route.length} stops</h2>
      {session.routeIntro && <p className="lede">{session.routeIntro}</p>}
      <div className="card-preview">
        <AluminumCard engraving={constellation.engrave.join('')} overlay={constellation.preview.join('')} label={`Your card: ${done} of ${route.length} stars engraved`} />
      </div>

      <h3>Your thread</h3>
      <ol className="stack" style={{ paddingLeft: '1.25rem' }}>
        {route.map((stop, i) => {
          const art = getArtwork(stop.artworkId);
          const prev = route[i - 1];
          const conn = prev ? getConnectionById(stop.connectionId, prev.artworkId, stop.artworkId) : undefined;
          return (
            <li key={stop.artworkId}>
              <a href={href('/station/' + stop.artworkId)}>
                <strong>{art?.title ?? stop.artworkId}</strong>
              </a>{' '}
              <span className="muted">
                — {art?.artist} · {art ? floorLabel(art) : ''} · {stop.status}
              </span>
              {conn && <div style={{ fontSize: 'var(--fs-sm)' }}>━ {conn.text}</div>}
              {!conn && stop.personalLink && <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>┅ {stop.personalLink}</div>}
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
