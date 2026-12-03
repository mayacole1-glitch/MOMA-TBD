import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { href } from '../lib/router';
import { useActiveSession, resumePath } from '../lib/session';

// The real 3D star (three.js) loads after the screen is up; the PNG shows until then.
const ChromeStar3D = lazy(() => import('../components/ChromeStar3D'));

/** Small deterministic random, so the sky is the same on every visit. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Starfield with a few faint constellation lines, drawn once as SVG. */
function Sky() {
  const { stars, lines } = useMemo(() => {
    const r = rng(7);
    const stars = Array.from({ length: 110 }, () => ({ x: r() * 100, y: r() * 100, s: 0.08 + r() * 0.22, o: 0.25 + r() * 0.6, d: r() * 6 }));
    const anchors = stars.filter((s) => s.s > 0.2).slice(0, 14);
    const lines = anchors.slice(1).filter((_, i) => i % 2 === 0).map((b, i) => ({ a: anchors[i * 2], b }));
    return { stars, lines };
  }, []);
  return (
    <svg className="splash__sky" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {lines.map((l, i) => <line key={i} x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} stroke="#fff" strokeOpacity="0.07" strokeWidth="0.08" />)}
      {stars.map((s, i) => <circle key={i} className={i % 5 === 0 ? 'splash__twinkle' : undefined} style={{ animationDelay: `${s.d}s` }} cx={s.x} cy={s.y} r={s.s} fill="#fff" opacity={s.o} />)}
    </svg>
  );
}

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
  const to = session ? href(resumePath(session)) : href('/card/demo-' + Math.random().toString(36).slice(2, 7));
  const star = `${import.meta.env.BASE_URL}art/chrome-star.webp`;
  const [mode, setMode] = useState<'png' | 'loading' | '3d'>('png');
  useEffect(() => { const t = setTimeout(() => setMode((m) => (m === 'png' ? 'loading' : m)), 300); return () => clearTimeout(t); }, []);
  const onReady = useCallback(() => setMode('3d'), []);
  const onFail = useCallback(() => setMode('png'), []);
  return (
    <a className="splash" href={to} aria-label={session ? `Invisible Thread. Tap to continue with card ${session.cardId}` : 'Invisible Thread. Tap to begin'}>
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
      <h1 className="splash__title">Invisible<br />Thread</h1>
      <span className="splash__cta">{session ? `tap to continue · card ${session.cardId}` : 'tap to begin'}</span>
    </a>
  );
}
