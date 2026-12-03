import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Sky } from '../components/Sky';
import { href } from '../lib/router';
import { resetCard, useActiveSession, resumePath } from '../lib/session';

// The real 3D star (three.js) loads after the screen is up; the PNG shows until then.
const ChromeStar3D = lazy(() => import('../components/ChromeStar3D'));

const Sparkle = ({ className }: { className: string }) => (
  <svg className={`splash__sparkle ${className}`} viewBox="0 0 24 24" aria-hidden>
    <path d="M12 0C12.6 7.5 16.5 11.4 24 12C16.5 12.6 12.6 16.5 12 24C11.4 16.5 7.5 12.6 0 12C7.5 11.4 11.4 7.5 12 0Z" fill="#fff" />
  </svg>
);

// Brightest points of the chrome star image (x %, y %), flare size (% of the star) and timing (s).
const GLINTS: [number, number, number, number][] = [
  [53.6, 22, 46, 0.2], [97, 23.5, 34, 0.9], [16.6, 38, 40, 1.7], [68.5, 60.5, 50, 2.5],
  [20.9, 68.4, 40, 3.2], [3, 91, 36, 3.9], [77, 29.2, 34, 4.6], [54, 9, 30, 5.2],
];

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
  const star = `${import.meta.env.BASE_URL}art/chrome-star.webp`;
  const [mode, setMode] = useState<'png' | 'loading' | '3d'>('png');
  useEffect(() => { const t = setTimeout(() => setMode((m) => (m === 'png' ? 'loading' : m)), 300); return () => clearTimeout(t); }, []);
  const onReady = useCallback(() => setMode('3d'), []);
  const onFail = useCallback(() => setMode('png'), []);
  return (
    <div className="splash">
      {/* The whole screen is the "begin" link; the reset button sits above it. */}
      <a className="splash__tap" href={to} aria-label={session ? `Invisible Thread. Tap to continue with card ${session.cardId}` : 'Invisible Thread. Tap to begin'} />
      {session && (
        <button type="button" className="it-icon-btn splash__reset" onClick={reset} aria-label="Start over: clear my answers and route" title="Start over">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="currentColor"><path d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z" /></svg>
        </button>
      )}
      <Sky />
      <div className="splash__emblem">
        <div className="splash__halo" />
        {mode !== '3d' && (
        <div className="splash__star">
          <img src={star} alt="" width={800} height={800} />
          {/* A small light that travels over the star and brightens only its own highlights. */}
          <img className="splash__spec" src={star} alt="" width={800} height={800} />
          {/* Hot glints that flare where the chrome catches the light, timed with the tilt. */}
          {GLINTS.map(([x, y, size, delay], i) => (
            <span key={i} className="splash__flare" style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, animationDelay: `${delay}s` }} />
          ))}
        </div>
        )}
        {mode !== 'png' && (
          <div className="splash__gl-wrap" style={{ opacity: mode === '3d' ? 1 : 0 }}>
            <Suspense fallback={null}><ChromeStar3D onReady={onReady} onFail={onFail} /></Suspense>
          </div>
        )}
        <Sparkle className="splash__sparkle--a" />
        <Sparkle className="splash__sparkle--b" />
        <Sparkle className="splash__sparkle--c" />
        <Sparkle className="splash__sparkle--d" />
      </div>
      <h1 className="splash__title it-chrome-text">Invisible<br />Thread</h1>
      <span className="splash__cta">{session ? `tap to continue · card ${session.cardId}` : 'tap to begin'}</span>
    </div>
  );
}
