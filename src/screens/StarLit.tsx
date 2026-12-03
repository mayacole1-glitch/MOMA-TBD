import { AluminumCard } from '../components/AluminumCard';
import { REVEAL_THRESHOLD } from '../lib/config';
import { getArtwork } from '../lib/data';
import { buildConstellation } from '../lib/laser/constellation';
import { directionsTo } from '../lib/route/directions';
import { href } from '../lib/router';
import { completedCount, useActiveSession } from '../lib/session';
import { NoCard } from './NoCard';

/**
 * The moment between two artworks: the visitor's new star lights up on their card
 * (the line from the previous star draws in), then the next stop and how to get there
 * slide up. Motion is skipped for visitors who prefer reduced motion.
 */
export function StarLit({ stationId }: { stationId: string }) {
  const session = useActiveSession();
  if (!session?.route) return <NoCard />;
  const route = session.route;
  const i = route.findIndex((r) => r.artworkId === stationId);
  if (i < 0) return <NoCard />;

  const here = getArtwork(stationId);
  const nextStop = route.slice(i + 1).find((s) => s.status === 'upcoming') ?? route.find((s) => s.status === 'upcoming');
  const next = nextStop ? getArtwork(nextStop.artworkId) : undefined;
  const done = completedCount(session);
  const c = buildConstellation(route, session.sharedStops, session.cardId);
  const star = c.stars[i];
  const prev = c.stars.slice(0, i).reverse().find((s) => s.status !== 'upcoming');
  const way = next ? directionsTo(here, next) : null;
  const justUnlocked = done === REVEAL_THRESHOLD;
  const skipped = route[i].status === 'skipped';

  // Animated extras drawn over the engraved card: the line in, a flash, a glow ring.
  const overlay = skipped ? c.preview.join('') : [
    prev ? `<line class="lit-line" x1="${prev.at[0]}" y1="${prev.at[1]}" x2="${star.at[0]}" y2="${star.at[1]}" pathLength="1" stroke="#a9c2ff" stroke-width="0.5" stroke-linecap="round"/>` : '',
    `<circle class="lit-glow" cx="${star.at[0]}" cy="${star.at[1]}" r="${star.r * 1.6}" fill="#a9c2ff"/>`,
    `<circle class="lit-ring" cx="${star.at[0]}" cy="${star.at[1]}" r="${star.r * 1.2}" fill="none" stroke="#a9c2ff" stroke-width="0.35"/>`,
    c.preview.join(''),
  ].join('');

  return (
    <div className="lit">
      <span className="it-eyebrow lit-fade" style={{ animationDelay: '0.2s', display: 'block' }}>
        {skipped ? 'Skipped · a dark star stays on your card' : `Star ${done} of ${route.length} lit`}
      </span>
      <div className="card-preview lit-card">
        <AluminumCard engraving={c.engrave.join('')} overlay={overlay} label={`Your card: star ${done} of ${route.length} is now lit, for ${here?.title ?? 'this work'}`} />
      </div>

      {next && way ? (
        <section className="panel lit-fade" style={{ animationDelay: '1.1s' }} aria-live="polite">
          <p className="it-label" style={{ color: '#bccbff' }}>NEXT STOP</p>
          <h2 className="it-chrome-text" style={{ margin: '0.35em 0', fontSize: 'clamp(1.25rem, 5.8vw, 1.6rem)' }}>{way.headline}</h2>
          <p className="it-body">{way.detail}</p>
          <p className="muted" style={{ margin: 'var(--space-2) 0 0' }}>
            <strong>{next.title}</strong> · {next.artist}
          </p>
        </section>
      ) : (
        <section className="panel lit-fade" style={{ animationDelay: '1.1s' }} aria-live="polite">
          <h2 style={{ margin: '0.2em 0' }}>Your constellation is complete</h2>
          <p style={{ margin: 0 }}>Every star on your thread is lit.</p>
        </section>
      )}
      {justUnlocked && next && (
        <p className="lit-fade" style={{ animationDelay: '1.4s' }}>Your blind box is now unlocked. Open it any time, or keep going.</p>
      )}

      <div className="stack lit-fade" style={{ animationDelay: '1.3s', marginTop: 'var(--space-4)' }}>
        {next && <a className="it-btn-chrome" href={href(`/station/${next.id}`)}>I’m there · show me the work</a>}
        {done >= REVEAL_THRESHOLD && <a className={next ? 'btn btn--ghost' : 'it-btn-chrome'} href={href('/reveal')}>Open your blind box</a>}
        <a className="btn btn--ghost" href={href('/route')}>See my whole route</a>
      </div>
    </div>
  );
}
