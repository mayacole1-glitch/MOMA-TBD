import { AluminumCard } from '../components/AluminumCard';
import { Icon } from '../components/Sky';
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
      <p className="it-eyebrow">your constellation · {done} of {route.length} stars lit</p>
      <h2 className="it-heading it-heading--sm it-chrome-text" style={{ fontSize: 'clamp(1.5rem, 7vw, 1.9rem)' }}>Your thread</h2>
      {session.routeIntro && <p className="it-body it-body--muted" style={{ marginTop: 10 }}>{session.routeIntro}</p>}
      <div className="card-preview" style={{ width: 'min(52vw, 210px)', margin: 'var(--space-4) auto' }}>
        <AluminumCard engraving={constellation.engrave.join('')} overlay={constellation.preview.join('')} label={`Your card: ${done} of ${route.length} stars engraved`} />
      </div>

      <div>
        {route.map((stop, i) => {
          const art = getArtwork(stop.artworkId);
          const prev = route[i - 1];
          const conn = prev ? getConnectionById(stop.connectionId, prev.artworkId, stop.artworkId) : undefined;
          const lit = stop.status === 'completed';
          return (
            <a key={stop.artworkId} className={`it-row ${stop.status === 'skipped' ? 'is-dimmed' : ''}`} href={href('/station/' + stop.artworkId)}
              style={{ textDecoration: 'none', alignItems: 'flex-start', padding: '14px 2px', gap: 12, minHeight: 0 }}>
              <Icon name="sparkle" size={14} fill={lit ? '#fff' : 'rgba(207,224,255,.28)'} className={lit ? 'it-glow-accent' : undefined} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 16, lineHeight: 1.25 }}>{art?.title ?? stop.artworkId}</span>
                <span className="it-work-meta" style={{ display: 'block', marginTop: 4, fontSize: 11 }}>{art?.artist} · {art ? floorLabel(art) : ''}{stop.status === 'skipped' ? ' · skipped' : ''}</span>
                {conn && <span className="it-body it-body--accent" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>━ {conn.text}</span>}
                {!conn && stop.personalLink && <span className="it-body it-body--muted" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>┅ {stop.personalLink}</span>}
              </span>
              <Icon name="arrow-right" size={14} />
            </a>
          );
        })}
      </div>
      <div className="spacer" />
      {done >= REVEAL_THRESHOLD ? (
        <a className="it-btn-chrome" href={href('/reveal')}>Open your blind box</a>
      ) : (
        <div className="lock">
          <Icon name="sparkle" size={14} fill="rgba(207,224,255,.5)" />
          <span>{REVEAL_THRESHOLD - done} more stops until your blind box opens.</span>
        </div>
      )}
    </>
  );
}
