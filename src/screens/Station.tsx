import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Sky';
import { floorLabel, getArtwork } from '../lib/data';
import { writeStory } from '../lib/route/story';
import { href, navigate } from '../lib/router';
import { updateActive, useActiveSession } from '../lib/session';
import type { StopStatus } from '../lib/types';
import { NoCard } from './NoCard';

const THEME_LABEL = { memory: 'Memory', place: 'Place', identity: 'Identity', movement: 'Movement' } as const;

export function Station({ stationId }: { stationId: string }) {
  const session = useActiveSession();
  const [imgOk, setImgOk] = useState(true);
  const asked = useRef('');
  const route = session?.route ?? [];
  const index = route.findIndex((r) => r.artworkId === stationId);
  const stop = index >= 0 ? route[index] : undefined;
  const nextStop = index >= 0 ? route.slice(index + 1).find((s) => s.status !== 'skipped') : undefined;
  const next = nextStop ? getArtwork(nextStop.artworkId) : undefined;
  const needsStory = !!stop && (!stop.story || (stop.story.nextArtworkId ?? '') !== (next?.id ?? ''));

  // Write the story (and the thread to the next stop) the first time the station opens.
  useEffect(() => {
    if (!session || !stop || !needsStory) return;
    const key = `${stationId}>${next?.id ?? ''}`;
    if (asked.current === key) return;
    asked.current = key;
    writeStory(session, stationId).then((story) =>
      updateActive((s) => {
        const st = s.route?.find((r) => r.artworkId === stationId);
        if (st) st.story = story;
      }),
    );
  }, [session, stop, needsStory, stationId, next?.id]);

  if (!session) return <NoCard />;
  const art = getArtwork(stationId);

  if (!art) {
    return (
      <>
        <h2>Unknown station</h2>
        <a className="btn btn--ghost" href={href('/route')}>Back to route</a>
      </>
    );
  }

  const mark = (status: StopStatus) => {
    updateActive((s) => {
      const st = s.route?.find((r) => r.artworkId === stationId);
      if (st) {
        st.status = status;
        if (status === 'completed') st.completedAt = Date.now();
      }
    });
    navigate(`/lit/${stationId}`); // light the star, then show the way to the next stop
  };

  const story = needsStory ? undefined : stop?.story;
  const label = (text: string) => (
    <p className="it-label" style={{ padding: '16px 0 10px', display: 'flex', alignItems: 'center', gap: 7, color: '#bccbff' }}>
      <Icon name="sparkle" size={9} fill="#fff" />{text}
    </p>
  );
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
        <span className="it-eyebrow">{index >= 0 ? `stop ${index + 1} of ${route.length}` : 'not on your route'}</span>
        <span className="it-pill-accent" style={{ height: 36, cursor: 'default' }}><Icon name="map" size={13} />{floorLabel(art).replace(/^Floor /, 'FL ').toUpperCase()}</span>
      </div>
      {art.image && imgOk && (
        <div className="it-chrome-frame" style={{ borderRadius: 20 }}>
          <img src={art.image} alt={`${art.title} by ${art.artist}`} loading="lazy" onError={() => setImgOk(false)}
            style={{ borderRadius: 19, maxHeight: '48vh' }} />
        </div>
      )}
      <h2 className="it-work-title it-chrome-text">{art.title}</h2>
      <p className="it-work-meta">{art.artist} · {art.date}</p>
      <p className="it-body it-body--muted" style={{ marginTop: 6, fontSize: 13 }}>{art.medium}</p>

      {stop?.personalReason && (
        <section className="it-card it-card--accent" style={{ marginTop: 22 }}>
          {label('WHY IT WAS CHOSEN')}
          <p className="it-body it-body--accent" style={{ paddingBottom: 16 }}>{stop.personalReason}</p>
        </section>
      )}

      {stop && (
        <section className="it-card" style={{ marginTop: 12 }}>
          {label('THE STORY BEHIND IT')}
          <p className="it-body" style={{ paddingBottom: 16 }}>{story ? story.story : <span className="muted">Finding the story…</span>}</p>
        </section>
      )}
      {!stop && art.factCard && (
        <section className="it-card" style={{ marginTop: 12 }}><p className="it-body" style={{ padding: '16px 0' }}>{art.factCard}</p></section>
      )}

      {stop && next && (
        <section className="it-card" style={{ marginTop: 12 }}>
          {label(`THREAD TO YOUR NEXT STOP${story?.thread ? ` · ${THEME_LABEL[story.thread.theme].toUpperCase()}` : ''}`)}
          <p className="it-body">{story?.thread ? story.thread.text : <span className="muted">…</span>}</p>
          <p className="it-body it-body--muted" style={{ padding: '10px 0 16px', fontSize: 13 }}>
            Next: <a href={href(`/station/${next.id}`)}>{next.title}</a>, {next.artist} · {floorLabel(next)}
          </p>
        </section>
      )}

      <p className="it-eyebrow" style={{ marginTop: 16, lineHeight: 1.6 }}>
        {story?.source === 'claude' ? 'Story and thread written by Claude from MoMA’s records; the reason and thread are interpretation. ' : ''}
        Image and data: The Museum of Modern Art (modified). <a href={art.momaUrl} target="_blank" rel="noreferrer">See it on moma.org</a>
      </p>
      <div className="spacer" />
      {!stop ? (
        <p className="muted">This work isn’t on your route.</p>
      ) : stop.status === 'upcoming' ? (
        <div className="stack">
          <button className="it-btn-chrome" onClick={() => mark('completed')}>
            I found it · light my star
          </button>
          <button className="it-btn-ghost it-btn-ghost--bare" onClick={() => mark('skipped')}>
            Skip this stop — leave a dark star
          </button>
        </div>
      ) : (
        <a className="it-btn-ghost it-btn-ghost--link" style={{ minHeight: 48 }} href={href('/route')}>
          {stop.status === 'completed' ? 'STAR LIT' : 'SKIPPED'} · BACK TO YOUR ROUTE <Icon name="arrow-right" size={14} />
        </a>
      )}
    </>
  );
}
