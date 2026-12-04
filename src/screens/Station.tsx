import { useEffect, useRef, useState } from 'react';
import { BackButton, MONO, Progress, Scanlines, SPARKLE_24, swatch, TERMINAL } from '../components/ui';
import { getArtwork } from '../lib/data';
import { askAboutWork, writeStory } from '../lib/route/story';
import { STAR_OUTLINE } from '../components/chromeStarShape';
import { navigate } from '../lib/router';
import { updateActive, useActiveSession } from '../lib/session';
import { NoCard } from './NoCard';

const INPUT = { flex: 1, minWidth: 0, height: 44, background: 'none', border: 0, outline: 'none', padding: 0, font: `400 16px ${MONO}`, color: '#e4f1ff', caretColor: '#cfe6ff', textShadow: '0 0 12px rgba(150,195,255,.5)' } as const;

/** Artwork (15-artwork.html, 16-artwork-open.html). */
const STAR_PATH = `M${STAR_OUTLINE.map(([x, y]) => `${x} ${-y}`).join('L')}Z`;

export function Station({ stationId }: { stationId: string }) {
  const session = useActiveSession();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const asked = useRef('');
  const route = session?.route ?? [];
  const index = route.findIndex((r) => r.artworkId === stationId);
  const stop = index >= 0 ? route[index] : undefined;
  const nextStop = index >= 0 ? route.slice(index + 1).find((s) => s.status !== 'skipped') : undefined;
  const next = nextStop ? getArtwork(nextStop.artworkId) : undefined;
  const needsStory = !!stop && (!stop.story || (stop.story.nextArtworkId ?? '') !== (next?.id ?? ''));

  // Write the context (and the thread to the next work) the first time the artwork opens.
  useEffect(() => {
    if (!session || !stop || !needsStory) return;
    const key = `${stationId}>${next?.id ?? ''}`;
    if (asked.current === key) return;
    asked.current = key;
    writeStory(session, stationId).then((story) => updateActive((s) => { const st = s.route?.find((r) => r.artworkId === stationId); if (st) st.story = story; }));
  }, [session, stop, needsStory, stationId, next?.id]);

  const art = getArtwork(stationId);
  if (!session || !art || !stop) return <NoCard />;
  const story = needsStory ? undefined : stop.story;
  const done = route.filter((s) => s.status === 'completed').length;
  const lit = stop.status === 'completed';
  const upcoming = route.find((s) => s.status === 'upcoming' && s.artworkId !== stationId);

  const light = () => {
    updateActive((s) => { const st = s.route?.find((r) => r.artworkId === stationId); if (st) { st.status = 'completed'; st.completedAt = Date.now(); } });
    navigate(`/lit/${stationId}`);
  };
  const ask = async () => {
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    const r = await askAboutWork(stationId, q);
    updateActive((s) => { const st = s.route?.find((x) => x.artworkId === stationId); if (st) st.qa = { q, ...r }; });
    setAsking(false);
  };

  return (
    <>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '50px 26px 14px 18px', background: 'linear-gradient(180deg,rgba(5,6,12,.97) 78%,rgba(5,6,12,0))' }}>
        <BackButton onClick={() => navigate('/route')} />
        <Progress n={route.length} done={Math.max(done, lit ? done : done + 1)} width={206} pad={8} label={`Star ${index + 1} of ${route.length}`} style={{ flex: 1, minWidth: 0 }} />
        <button aria-label="Open the museum map" className="gl" onClick={() => navigate(`/map/${stationId}`)}
          style={{ height: 44, padding: '0 14px', borderRadius: 22, display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', color: '#070914', background: '#a9c2ff', border: '1px solid #a9c2ff', boxShadow: '0 0 18px rgba(169,194,255,.45)', flex: 'none', font: `500 10px ${MONO}`, letterSpacing: '.08em' }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#070914" strokeWidth="1.8" strokeLinejoin="round" aria-hidden><path d="M2 9L12 4L22 9L12 14ZM2 15L12 20L22 15" /></svg>MAP · FL {art.floor ?? '?'}
        </button>
      </div>
      <div className="scr" key={stationId} style={{ paddingTop: 112, overflowY: 'auto' }}>
        <div style={{ flex: 'none', marginTop: 12, height: 124, borderRadius: 26, padding: 1, background: 'linear-gradient(135deg,#ffffff,#8ea3cf 40%,#161c34 50%,#efe6d6 66%,#ffffff)', boxShadow: '0 20px 50px rgba(0,0,0,.55),0 0 50px rgba(140,160,255,.18)' }}>
          <div role="img" aria-label={`${art.title} by ${art.artist}`} style={{ height: '100%', borderRadius: 25, ...swatch(art), position: 'relative', overflow: 'hidden' }}>
          </div>
        </div>
        <h2 style={{ margin: '22px 0 0', font: '600 27px/1.08 var(--font-display)', letterSpacing: '-.01em', textWrap: 'balance' }}>{art.title}</h2>
        <p style={{ margin: '10px 0 0', font: `400 13px/1.4 ${MONO}`, color: 'rgba(214,228,255,.85)' }}>{art.artist} · {art.date}</p>

        <div className="gl" style={{ position: 'relative', overflow: 'hidden', flex: 'none', marginTop: 26, borderRadius: 14, padding: '0 16px' }}>
          <button aria-expanded={open} onClick={() => setOpen(!open)} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 7, width: '100%', minHeight: 50, padding: 0, background: 'none', border: 0, cursor: 'pointer', textAlign: 'left', font: `400 10px ${MONO}`, letterSpacing: 'inherit', color: 'rgba(200,222,255,.8)' }}>
            // CONTEXT
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a9c2ff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ marginLeft: 'auto', transform: `rotate(${open ? 180 : 0}deg)`, transition: 'transform .3s ease' }}><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {open && <p style={{ margin: 0, padding: '2px 0 16px', fontSize: 14, lineHeight: 1.55, color: 'rgba(236,239,246,.82)', animation: 'enter .45s both' }}>{story ? story.story : 'Finding the story…'}</p>}
        </div>

        <div className="gl" style={{ position: 'relative', overflow: 'hidden', flex: 'none', marginTop: 12, borderRadius: 14, padding: '0 16px', borderColor: 'rgba(169,194,255,.45)', background: 'linear-gradient(180deg,rgba(150,190,255,.1),rgba(150,190,255,.03))', boxShadow: '0 0 30px rgba(140,160,255,.12)' }}>
          <Scanlines opacity={0.04} />
          <p style={{ position: 'relative', margin: 0, padding: '16px 0 10px', display: 'flex', alignItems: 'center', gap: 7, font: `400 10px ${MONO}`, color: '#bccbff' }}>
            <svg width="9" height="9" viewBox="0 0 24 24" aria-hidden style={{ filter: 'drop-shadow(0 0 3px #a9c2ff)' }}><path d={SPARKLE_24} fill="#ffffff" /></svg>WHY IT WAS CHOSEN
          </p>
          <div style={{ position: 'relative', padding: '0 0 16px' }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#cfdaff' }}>{stop.personalReason}</p>
            {story?.thread && <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: 'rgba(236,239,246,.8)' }}>{story.thread.text}</p>}
          </div>
        </div>

        <div className="gl" style={{ ...TERMINAL, flex: 'none', marginTop: 24, borderRadius: 14, padding: '14px 16px 6px' }}>
          <Scanlines />
          <p style={{ position: 'relative', margin: 0, display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(200,222,255,.7)' }}><span>LEAVE A THOUGHT</span></p>
          <label style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, font: `500 16px/1 ${MONO}`, color: 'rgba(200,222,255,.5)' }}>&gt;
            <input aria-label="Your thought about this work" autoComplete="off" style={INPUT} value={stop.thought ?? ''} maxLength={140}
              onChange={(e) => { const v = e.target.value; updateActive((s) => { const st = s.route?.find((r) => r.artworkId === stationId); if (st) st.thought = v; }); }} />
          </label>
        </div>

        <p style={{ margin: '24px 0 0', font: `400 10px ${MONO}`, color: 'rgba(200,222,255,.7)' }}>// ASK A QUESTION</p>
        <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="gl" style={{ ...TERMINAL, flex: 'none', marginTop: 10, borderRadius: 14, padding: '4px 6px 4px 16px', display: 'flex', alignItems: 'center', gap: 10, font: `500 16px/1 ${MONO}`, color: 'rgba(200,222,255,.5)' }}>
          ?<input aria-label="Ask a question about this work" autoComplete="off" enterKeyHint="send" style={INPUT} value={question} onChange={(e) => setQuestion(e.target.value)} />
          <button aria-label="Send question" type="submit" disabled={asking} style={{ flex: 'none', width: 44, height: 44, borderRadius: '50%', border: 0, background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: asking ? 0.4 : 1 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a9c2ff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12H19M13 6l6 6-6 6" /></svg>
          </button>
        </form>
        {asking && <p className="eye" style={{ marginTop: 12 }}>asking Claude…</p>}
        {!asking && stop.qa && (
          <>
            <p style={{ margin: '12px 0 0', paddingLeft: 12, borderLeft: '1px solid rgba(169,194,255,.6)', fontSize: 14, lineHeight: 1.55, color: '#dfe7ff', animation: 'enter .6s both' }}>{stop.qa.a}</p>
            <p className="eye" style={{ marginTop: 8 }}>{stop.qa.source === 'claude' ? `“${stop.qa.q}” · answered by Claude from MoMA’s records` : 'no connection'}</p>
          </>
        )}
        <div style={{ flex: 1, minHeight: 20 }} />
        {lit
          ? <button className="cbtn" onClick={() => navigate(upcoming ? `/station/${upcoming.artworkId}` : '/constellation')}>{upcoming ? 'Star lit · next work' : 'Star lit · see your constellation'}</button>
          : <div style={{ height: 64 }} />}
      </div>
      {/* Demo stand-in for the NFC tap at the artwork: the Zenith star lights this stop. */}
      {!lit && (
        <button type="button" aria-label="I found it, light my star" onClick={light}
          style={{ position: 'absolute', right: 20, bottom: 26, zIndex: 6, width: 64, height: 64, padding: 0, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(200,215,255,.45)', background: 'radial-gradient(circle at 35% 28%,rgba(60,70,110,.95),rgba(8,10,22,.96))', boxShadow: '0 0 26px rgba(169,194,255,.55), inset 0 1px 0 rgba(255,255,255,.25)' }}>
          <svg width="38" height="38" viewBox="-1.08 -1.08 2.16 2.16" aria-hidden style={{ filter: 'drop-shadow(0 0 5px rgba(190,210,255,.8))' }}>
            <path d={STAR_PATH} fill="url(#cV)" />
          </svg>
        </button>
      )}
    </>
  );
}
