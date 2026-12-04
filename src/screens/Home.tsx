import { lazy, Suspense, useCallback, useState } from 'react';
import { SPARKLE_24 } from '../components/ui';
import { href } from '../lib/router';
import { resetCard, useActiveSession, resumePath } from '../lib/session';

// The live 3D star (three.js) is a separate file, so the rest of the app doesn't wait for it.
const ChromeStar3D = lazy(() => import('../components/ChromeStar3D'));

/** Opening (01-opening.html), with the team's 3D chrome star where the design's flare was. */
export function Home() {
  const session = useActiveSession();
  // After a reset the same card starts over (so an NFC card keeps its id); with no card yet, a demo card is made.
  const [lastCard, setLastCard] = useState<string | null>(null);
  const [fresh] = useState(() => 'demo-' + Math.random().toString(36).slice(2, 7));
  const to = session ? href(resumePath(session)) : href('/card/' + (lastCard ?? fresh));
  const reset = () => {
    if (!session) return;
    if (!window.confirm('Start over? This clears your answers, route and stars on this device.')) return;
    setLastCard(session.cardId);
    resetCard(session.cardId);
  };
  // What shows first is a still of the 3D star in its starting pose; the live 3D star loads
  // straight away and takes over from that same pose, so the swap is invisible. If 3D can't
  // run on this phone, the still stays.
  const poster = `${import.meta.env.BASE_URL}art/chrome-star-poster.webp`;
  const [mode, setMode] = useState<'loading' | '3d' | 'still'>('loading');
  const onReady = useCallback(() => setMode('3d'), []);
  const onFail = useCallback(() => setMode('still'), []);
  const sp = (x: number, y: number, s: number, delay: number) => (
    <svg className="hero__sparkle" width={s} height={s} viewBox="0 0 24 24" aria-hidden style={{ left: x - s / 2, top: y - s / 2, animationDelay: `${delay}s` }}>
      <path d={SPARKLE_24} fill="url(#liq)" stroke="#ffffff" strokeOpacity=".95" strokeWidth=".7" />
    </svg>
  );
  return (
    <div className="scr" style={{ padding: '0 30px', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      {/* The whole screen is the "begin" link; the reset button sits above it. */}
      <a href={to} aria-label={session ? `Tap to continue with card ${session.cardId}` : 'Tap your card to begin'} style={{ position: 'absolute', inset: 0, zIndex: 2 }} />
      {session && (
        <button type="button" className="gl" onClick={reset} aria-label="Start over: clear my answers and route" title="Start over"
          style={{ position: 'absolute', zIndex: 3, top: 50, right: 26, width: 44, height: 44, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#ECEFF6' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="currentColor"><path d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z" /></svg>
        </button>
      )}
      <div className="hero">
        <div className="hero__halo" />
        <div className="hero__gl">
          {mode !== '3d' && <img className="hero__poster" src={poster} alt="" width={720} height={720} fetchPriority="high" />}
          {mode !== 'still' && (
            <div className="hero__canvas" style={{ opacity: mode === '3d' ? 1 : 0 }}>
              <Suspense fallback={null}><ChromeStar3D onReady={onReady} onFail={onFail} /></Suspense>
            </div>
          )}
        </div>
        {sp(74, 44, 34, 0)}{sp(104, 70, 16, 1.1)}{sp(292, 236, 26, 0.6)}{sp(268, 262, 14, 1.9)}
      </div>
      <h1 className="chr" style={{ margin: '26px 0 0', font: '400 32px/1.12 var(--font-title)', letterSpacing: '.02em' }}>Invisible<br />Thread</h1>
      <p className="eye" style={{ position: 'absolute', bottom: 46, left: 0, right: 0 }}>{session ? `tap to continue · card ${session.cardId}` : 'tap to begin'}</p>
    </div>
  );
}
