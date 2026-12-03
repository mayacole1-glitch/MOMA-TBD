import { useEffect, useRef, useState } from 'react';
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
  return (
    <>
      <span className="eyebrow">
        {index >= 0 ? `Stop ${index + 1} of ${route.length} · ` : ''}{floorLabel(art)}
      </span>
      {art.image && imgOk && (
        <img src={art.image} alt={`${art.title} by ${art.artist}`} loading="lazy" onError={() => setImgOk(false)}
          style={{ width: '100%', maxHeight: '52vh', objectFit: 'contain', background: '#111', borderRadius: 12, margin: 'var(--space-3) 0' }} />
      )}
      <h2>{art.title}</h2>
      <p className="muted">
        {art.artist}, {art.date}. {art.medium}.
      </p>

      {stop?.personalReason && (
        <section className="panel" style={{ marginTop: 'var(--space-4)' }}>
          <span className="eyebrow">Why it was chosen for you</span>
          <p style={{ margin: 0 }}>{stop.personalReason}</p>
        </section>
      )}

      {stop && (
        <section className="panel" style={{ marginTop: 'var(--space-3)' }}>
          <span className="eyebrow">The story behind it</span>
          <p style={{ margin: 0 }}>{story ? story.story : <span className="muted">Finding the story…</span>}</p>
        </section>
      )}
      {!stop && art.factCard && (
        <section className="panel" style={{ marginTop: 'var(--space-3)' }}><p style={{ margin: 0 }}>{art.factCard}</p></section>
      )}

      {stop && next && (
        <section className="panel" style={{ marginTop: 'var(--space-3)' }}>
          <span className="eyebrow">
            Thread to your next stop{story?.thread ? ` · ${THEME_LABEL[story.thread.theme]}` : ''}
          </span>
          <p style={{ margin: 0 }}>{story?.thread ? story.thread.text : <span className="muted">…</span>}</p>
          <p className="muted" style={{ margin: 'var(--space-2) 0 0', fontSize: 'var(--fs-sm)' }}>
            Next: <a href={href(`/station/${next.id}`)}>{next.title}</a>, {next.artist} · {floorLabel(next)}
          </p>
        </section>
      )}

      <p className="muted" style={{ fontSize: 'var(--fs-xs)', marginTop: 'var(--space-3)' }}>
        {story?.source === 'claude' ? 'Story and thread written by Claude from MoMA’s records; the reason and thread are interpretation. ' : ''}
        Image and data: The Museum of Modern Art (modified). <a href={art.momaUrl} target="_blank" rel="noreferrer">See it on moma.org</a>
      </p>
      <div className="spacer" />
      {!stop ? (
        <p className="muted">This work isn’t on your route.</p>
      ) : stop.status === 'upcoming' ? (
        <div className="stack">
          <button className="btn btn--primary" onClick={() => mark('completed')}>
            Place card in the machine (stub)
          </button>
          <button className="btn btn--ghost" onClick={() => mark('skipped')}>
            Skip this stop — leave a dark star
          </button>
        </div>
      ) : (
        <p>
          Status: <strong>{stop.status}</strong>
        </p>
      )}
    </>
  );
}
