import { useMemo } from 'react';
import { href } from '../lib/router';
import { useActiveSession, resumePath } from '../lib/session';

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

export function Home() {
  const session = useActiveSession();
  const to = session ? href(resumePath(session)) : href('/card/demo-' + Math.random().toString(36).slice(2, 7));
  const star = `${import.meta.env.BASE_URL}art/chrome-star.webp`;
  return (
    <a className="splash" href={to} aria-label={session ? `Invisible Thread. Tap to continue with card ${session.cardId}` : 'Invisible Thread. Tap to begin'}>
      <Sky />
      <div className="splash__emblem">
        <div className="splash__halo" />
        <div className="splash__star">
          <img src={star} alt="" width={720} height={720} />
          <div className="splash__glint" style={{ WebkitMaskImage: `url(${star})`, maskImage: `url(${star})` }} />
        </div>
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
