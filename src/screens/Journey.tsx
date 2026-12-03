import { useEffect } from 'react';
import { BackButton, FloorStack, GREEK, MONO, constellationPoints, pathThrough, routePoints, sparkle, squarePath, swatch, Scanlines, TERMINAL } from '../components/ui';
import { getArtwork } from '../lib/data';
import { FLOOR_CAPTION } from '../lib/floorplan';
import { navigate } from '../lib/router';
import { useActiveSession } from '../lib/session';
import type { Session } from '../lib/types';
import { NoCard } from './NoCard';

/* Screens between the questions and the blind box: 13-thread, 14-route, 17-map, 18-star-lit,
   19-constellation and 20-log. Markup and inline styles follow those design files. */

const firstOpen = (s: Session) => s.route?.find((r) => r.status === 'upcoming');
const about = (n: number) => { const m = Math.round((n * 6) / 5) * 5; return m >= 55 ? 'about an hour' : `about ${m} minutes`; };

/** 13-thread.html */
export function Thread() {
  const session = useActiveSession();
  if (!session?.route) return <NoCard />;
  const route = session.route;
  return (
    <div className="scr">
      <p className="eye">your thread says you are</p>
      <h2 className="chr" style={{ margin: '14px 0 0', font: '700 36px/1.02 var(--font-display)', letterSpacing: '-.02em' }}>{session.persona ?? 'The Keeper of Echoes'}</h2>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,minmax(0,1fr))', gap: 10, width: '100%' }}>
          {route.map((s, i) => (
            <div key={s.artworkId} style={{ aspectRatio: '1', borderRadius: 10, ...swatch(getArtwork(s.artworkId)), border: '1px solid rgba(255,255,255,.16)', boxShadow: '0 8px 20px rgba(0,0,0,.45)', animation: `enter .9s ${(i * 0.07).toFixed(2)}s both` }} />
          ))}
        </div>
        <p className="eye" style={{ margin: 0 }}>{route.length} works · {about(route.length)}</p>
      </div>
      <button className="cbtn" style={{ marginTop: 18 }} onClick={() => navigate('/route')}>See your route</button>
    </div>
  );
}

/** 14-route.html */
export function RouteMap() {
  const session = useActiveSession();
  if (!session?.route) return <NoCard />;
  const route = session.route;
  const pts = routePoints(route, getArtwork);
  const floors = [...new Set(route.map((s) => getArtwork(s.artworkId)?.floor).filter((f) => f != null))];
  const next = firstOpen(session);
  const started = route.some((s) => s.status !== 'upcoming');
  return (
    <div className="scr" style={{ paddingTop: 100 }}>
      <h2 className="qq">Your course through MoMA is set.</h2>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <FloorStack label={`Route across floor${floors.length === 1 ? '' : 's'} ${floors.join(', ')}`}>
          <path d={pathThrough(pts)} pathLength={1} fill="none" stroke="#8ea3ff" strokeOpacity=".35" strokeWidth="7" strokeLinejoin="round" style={{ strokeDasharray: 1, animation: 'draw 2.8s .3s cubic-bezier(.4,0,.2,1) both' }} />
          <path d={pathThrough(pts)} pathLength={1} fill="none" stroke="url(#iri)" strokeWidth="1.6" strokeLinejoin="round" style={{ strokeDasharray: 1, animation: 'draw 2.8s .3s cubic-bezier(.4,0,.2,1) both' }} />
          <path d={pts.map(([x, y], i) => sparkle(x, y, i === 0 ? 10 : 7)).join('')} fill="#ffffff" style={{ filter: 'drop-shadow(0 0 4px #ffffff)' }} />
        </FloorStack>
      </div>
      <div style={{ height: 18 }} />
      <button className="cbtn" onClick={() => navigate(next ? `/station/${next.artworkId}` : '/constellation')}>{!started ? 'Begin' : next ? 'Continue' : 'See your constellation'}</button>
    </div>
  );
}

/** 17-map.html */
export function MapScreen({ stationId }: { stationId: string }) {
  const session = useActiveSession();
  const art = getArtwork(stationId);
  if (!session?.route || !art) return <NoCard />;
  const i = session.route.findIndex((r) => r.artworkId === stationId);
  const letter = i >= 0 ? GREEK[i] : '★';
  const floor = art.floor ?? 0;
  const back = () => navigate(`/station/${stationId}`);
  const where = art.gallery ? (/^\d/.test(art.gallery) ? `GALLERY ${art.gallery}` : art.gallery.toUpperCase()) : '';
  return (
    <div className="scr" style={{ paddingTop: 62, overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, marginLeft: -8 }}>
        <BackButton onClick={back} label="Back to the artwork" />
        <span className="eye">MoMA · floor plan</span>
      </div>
      <h2 className="qq" style={{ marginTop: 14 }}>{floor ? `${letter} is on floor ${floor}.` : `Ask a guard where to find ${letter}.`}</h2>
      {floor >= 1 && floor <= 6 && (
        <>
          <div style={{ flex: 'none', marginTop: 16, borderRadius: 12, overflowX: 'auto', overflowY: 'hidden', border: '1px solid rgba(169,194,255,.28)', background: '#0b0c12', WebkitOverflowScrolling: 'touch' }}>
            <img src={`${import.meta.env.BASE_URL}floors/floor-${floor}.webp`} alt={`MoMA floor ${floor} plan`} style={{ display: 'block', height: 400, width: 'auto', maxWidth: 'none', filter: 'invert(1) hue-rotate(180deg)' }} />
          </div>
          <p style={{ margin: '8px 0 0', display: 'flex', justifyContent: 'space-between', gap: 12, font: `400 10px/1.4 ${MONO}`, color: 'rgba(200,222,255,.7)' }}>
            <span>{where ? `${where} · ` : ''}{FLOOR_CAPTION[floor]}</span>
            <span style={{ flex: 'none' }}>DRAG TO PAN →</span>
          </p>
        </>
      )}
      <div style={{ flex: 1, minHeight: 16 }} />
      <a className="gbtn" href="https://www.moma.org/visit/guide/map" target="_blank" rel="noopener" style={{ flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, marginBottom: 10, borderRadius: 14, textDecoration: 'none', color: '#dfe7ff', font: `400 11px ${MONO}`, letterSpacing: '.08em' }}>
        OPEN MoMA’S OFFICIAL MAP <span aria-hidden>↗</span>
      </a>
      <button className="cbtn" onClick={back}>Back to the artwork</button>
    </div>
  );
}

/** 18-star-lit.html. Moves on by itself: to the next work, or to the constellation after the last star. */
export function StarLit({ stationId }: { stationId: string }) {
  const session = useActiveSession();
  const route = session?.route ?? [];
  const i = route.findIndex((r) => r.artworkId === stationId);
  const next = route.slice(i + 1).find((s) => s.status === 'upcoming') ?? route.find((s) => s.status === 'upcoming');
  const to = next ? `/station/${next.artworkId}` : '/constellation';
  useEffect(() => {
    if (i < 0) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => navigate(to, { replace: true }), reduce ? 2200 : 3600);
    return () => clearTimeout(t);
  }, [i, to]);
  if (!session?.route || i < 0) return <NoCard />;

  const pts = routePoints(route, getArtwork);
  const done = route.filter((s) => s.status === 'completed').length;
  const lit = route.map((s, k) => s.status === 'completed' && k !== i);
  const litPath = pts.filter((_, k) => route[k].status === 'completed');
  return (
    <div className="scr" style={{ paddingTop: 100 }} onClick={() => navigate(to, { replace: true })}>
      <p className="eye">{GREEK[i]} · star {done} of {route.length}</p>
      <h2 className="qq">Star lit.</h2>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <FloorStack label="Map of your route with the stars you have found lit">
          <path d={pathThrough(pts)} fill="none" stroke="#ECEFF6" strokeOpacity=".1" strokeWidth="1" />
          <path d={pathThrough(litPath)} fill="none" stroke="#a9c2ff" strokeOpacity=".8" strokeWidth="1.4" />
          <path d={pts.filter((_, k) => route[k].status !== 'completed').map(([x, y]) => sparkle(x, y, 6)).join('') || 'M0 0'} fill="#ECEFF6" fillOpacity=".16" />
          <path d={pts.filter((_, k) => lit[k]).map(([x, y]) => sparkle(x, y, 6)).join('') || 'M0 0'} fill="#cfdcff" fillOpacity=".7" />
          <path d={sparkle(pts[i][0], pts[i][1], 11)} fill="#ffffff" style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: 'ignite 2s .35s cubic-bezier(.4,0,.2,1) both' }} />
        </FloorStack>
      </div>
      <div style={{ height: 56 }} />
    </div>
  );
}

/** 19-constellation.html */
export function Constellation() {
  const session = useActiveSession();
  if (!session?.route) return <NoCard />;
  const route = session.route;
  const pts = constellationPoints(route.length);
  return (
    <div className="scr" style={{ paddingTop: 96 }}>
      <h2 className="chr" style={{ margin: '10px 0 0', font: '700 34px/1.02 var(--font-display)', letterSpacing: '-.02em' }}>Your constellation</h2>
      <div style={{ flex: 1, position: 'relative', marginTop: 10 }}>
        <svg role="img" aria-label={`Constellation of the ${route.length} works`} width="334" height="362" viewBox="0 0 342 370" style={{ position: 'absolute', left: 0, top: 10 }}>
          <path d={pathThrough(pts)} pathLength={1} fill="none" stroke="#ffffff" strokeOpacity=".8" strokeWidth="1" style={{ strokeDasharray: 1, animation: 'draw 3.2s .2s ease both' }} />
          <path d={pts.map(([x, y], k) => squarePath(x, y, k === 0 || k === pts.length - 1 ? 11 : 8)).join('')} fill="#ffffff" style={{ filter: 'drop-shadow(0 0 4px #ffffff)' }} />
        </svg>
        {route.map((s, k) => {
          const [x, y] = pts[k], right = x > 200;
          const full = (getArtwork(s.artworkId)?.title ?? '').toLowerCase(), title = full.length > 30 ? full.slice(0, 29).trimEnd() + '…' : full;
          const sx = (x * 334) / 342, sy = (y * 362) / 370 + 10;
          return (
            // The outer span holds the position; the inner one fades in (the animation would cancel the transform).
            <span key={s.artworkId} style={{ position: 'absolute', left: right ? sx - 18 : sx + 14, top: sy - 7, transform: right ? 'translate(-100%,0)' : 'none', whiteSpace: 'nowrap' }}>
              <span style={{ display: 'block', font: `400 11px ${MONO}`, color: s.status === 'completed' ? 'rgba(236,239,246,.66)' : 'rgba(236,239,246,.34)', animation: `enter 1s ${(1 + k * 0.18).toFixed(2)}s both` }}>{GREEK[k]} {title}</span>
            </span>
          );
        })}
      </div>
      <div style={{ height: 18 }} />
      <button className="cbtn" onClick={() => navigate('/log')}>Read your log</button>
    </div>
  );
}

/** 20-log.html */
export function Log() {
  const session = useActiveSession();
  if (!session?.route) return <NoCard />;
  const entries = session.route.map((s, k) => ({ s, k })).filter(({ s }) => s.thought?.trim());
  return (
    <div className="scr" style={{ paddingTop: 96, overflowY: 'auto' }}>
      <p className="eye">mission log</p>
      <h2 className="chr" style={{ margin: '10px 0 0', font: '700 34px/1.02 var(--font-display)', letterSpacing: '-.02em' }}>Your transmissions</h2>
      <div className="gl" style={{ ...TERMINAL, flex: 'none', marginTop: 22, borderRadius: 18, padding: '16px 16px 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Scanlines />
        {entries.length === 0 && (
          <div style={{ position: 'relative' }}>
            <p style={{ margin: 0, fontSize: 10, color: 'rgba(200,222,255,.6)' }}>NO TRANSMISSIONS YET</p>
            <p style={{ margin: '5px 0 0', fontSize: 14, lineHeight: 1.5, color: '#e4f1ff', textShadow: '0 0 12px rgba(150,195,255,.5)' }}>&gt; Leave a thought at any work and it will appear here.</p>
          </div>
        )}
        {entries.map(({ s, k }) => (
          <div key={s.artworkId} style={{ position: 'relative' }}>
            <p style={{ margin: 0, fontSize: 10, color: 'rgba(200,222,255,.6)' }}>{GREEK[k]} · {(getArtwork(s.artworkId)?.title ?? '').toUpperCase()}</p>
            <p style={{ margin: '5px 0 0', fontSize: 14, lineHeight: 1.5, color: '#e4f1ff', textShadow: '0 0 12px rgba(150,195,255,.5)' }}>&gt; {s.thought}</p>
          </div>
        ))}
      </div>
      <div style={{ flex: 1, minHeight: 22 }} />
      <button className="cbtn" onClick={() => navigate('/reveal')}>Open your blind box</button>
    </div>
  );
}
