import { useEffect, useState, type CSSProperties } from 'react';
import { STAR_OUTLINE } from '../components/chromeStarShape';
import { drawShareCard, saveBlob, shareBlob } from '../lib/shareImage';
import { BackButton, FloorStack, MONO, constellationPoints, pathThrough, routePoints, sparkle, swatch, Scanlines, TERMINAL } from '../components/ui';
import { getArtwork } from '../lib/data';
import { FLOOR_CAPTION } from '../lib/floorplan';
import { navigate } from '../lib/router';
import { useActiveSession } from '../lib/session';
import type { Artwork, Session } from '../lib/types';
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
      <p className="eye">The stars say you are</p>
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

const STAR_PATH = `M${STAR_OUTLINE.map(([x, y]) => `${x} ${-y}`).join('L')}Z`;

/** How it works in the galleries: a pop-up over the route map, shown before the first artwork. */
function TapPopup({ onBegin, onClose }: { onBegin: () => void; onClose: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="How to unlock each work" onClick={onClose}
      style={{ position: 'absolute', inset: 0, zIndex: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22, background: 'rgba(3,4,10,.72)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', animation: 'enter .35s both' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', boxSizing: 'border-box', padding: '24px 22px 22px', borderRadius: 24, border: '1px solid rgba(169,194,255,.4)', background: 'linear-gradient(180deg,rgba(22,27,52,.97),rgba(9,11,24,.98))', boxShadow: '0 30px 80px rgba(0,0,0,.7), 0 0 50px rgba(140,160,255,.18)', animation: 'rise .6s cubic-bezier(.2,.8,.2,1) both' }}>
        <p style={{ margin: 0, font: `500 17px ${MONO}`, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a9c2ff' }}>At each work</p>
        <h2 className="qq" style={{ fontSize: 24, marginTop: 10 }}>Tap your card against the Zenith logo on the placard.</h2>
        <svg role="img" aria-label="A star card touching the Zenith logo on an artwork's placard" width="100%" height="190" viewBox="20 50 300 250" style={{ display: 'block', margin: '10px 0 6px', overflow: 'visible' }}>
          {/* the placard */}
          <rect x="40" y="70" width="190" height="150" rx="10" fill="rgba(255,255,255,.05)" stroke="rgba(236,239,246,.3)" />
          <path d="M58 98H150M58 116H120" stroke="#ECEFF6" strokeOpacity=".75" strokeWidth="3" strokeLinecap="round" />
          <path d="M58 142H196M58 156H184M58 170H170" stroke="#ECEFF6" strokeOpacity=".28" strokeWidth="2" strokeLinecap="round" />
          {/* the Zenith logo on it, sending out a signal */}
          <g transform="translate(186 188)">
            {[0, 1, 2].map((k) => <circle key={k} r="22" fill="none" stroke="#a9c2ff" strokeWidth="1.2" style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `ping 2.4s ${k * 0.8}s ease-out infinite` }} />)}
            <circle r="22" fill="#0b0e1c" stroke="#a9c2ff" />
            <path d={STAR_PATH} fill="url(#cV)" transform="scale(13)" />
          </g>
          {/* the visitor's star card, coming in to touch it */}
          <g style={{ animation: 'tapIn 2.4s ease-in-out infinite' }}>
            <g transform="translate(262 232) rotate(14)">
              <path d={STAR_PATH} transform="scale(44)" fill="url(#cD)" stroke="#ffffff" strokeOpacity=".7" strokeWidth=".02" />
              <circle cx="3.8" cy="-38" r="2.4" fill="#05060c" />
            </g>
          </g>
        </svg>
        <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.5, color: 'rgba(236,239,246,.72)' }}>Each tap unlocks why the piece was chosen for you and lights a star in your constellation.</p>
        <button className="cbtn" onClick={onBegin}>Begin</button>
      </div>
    </div>
  );
}

/** Where the next work is: floor and gallery. Tap anywhere (or the button) to close it and open that work. */
function HeadToPopup({ art, onGo, label = 'Next star' }: { art: Artwork; onGo: () => void; label?: string }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Where your next work is" onClick={onGo}
      style={{ position: 'absolute', inset: 0, zIndex: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22, background: 'rgba(3,4,10,.72)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', animation: 'enter .35s both', cursor: 'pointer' }}>
      <div style={{ width: '100%', boxSizing: 'border-box', padding: '24px 22px 22px', borderRadius: 24, border: '1px solid rgba(169,194,255,.4)', background: 'linear-gradient(180deg,rgba(22,27,52,.97),rgba(9,11,24,.98))', boxShadow: '0 30px 80px rgba(0,0,0,.7), 0 0 50px rgba(140,160,255,.18)', animation: 'rise .6s cubic-bezier(.2,.8,.2,1) both' }}>
        <p style={{ margin: 0, font: `500 17px ${MONO}`, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a9c2ff' }}>{label}</p>
        <h2 className="qq" style={{ fontSize: 30, marginTop: 10 }}>
          {art.floor == null ? 'Ask a guard where to find your next work.'
            : art.gallery ? <>Head to floor {art.floor},<br />{/^\d/.test(art.gallery) ? `gallery ${art.gallery}` : art.gallery}.</>
            : <>Head to floor {art.floor}.</>}
        </h2>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', margin: '20px 0 22px' }}>
          <div style={{ flex: 'none', width: 64, height: 64, borderRadius: 12, ...swatch(art), border: '1px solid rgba(255,255,255,.18)' }} />
          <p style={{ margin: 0, minWidth: 0, fontSize: 14, lineHeight: 1.45, color: 'rgba(236,239,246,.8)' }}>
            <span style={{ color: '#ECEFF6', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' } as CSSProperties}>{art.title}</span>
            {art.artist.split(',')[0]}
          </p>
        </div>
        <button className="cbtn" onClick={onGo}>I’m on my way</button>
      </div>
    </div>
  );
}

/** 14-route.html */
export function RouteMap() {
  const session = useActiveSession();
  const [tip, setTip] = useState<'tap' | 'where' | null>(null);
  if (!session?.route) return <NoCard />;
  const route = session.route;
  const pts = routePoints(route, getArtwork);
  const floors = [...new Set(route.map((s) => getArtwork(s.artworkId)?.floor).filter((f) => f != null))];
  const next = firstOpen(session);
  const started = route.some((s) => s.status !== 'upcoming');
  const nextArt = next ? getArtwork(next.artworkId) : undefined;
  return (
    <>
    {tip === 'tap' && next && <TapPopup onClose={() => setTip(null)} onBegin={() => setTip('where')} />}
    {tip === 'where' && nextArt && <HeadToPopup art={nextArt} label={started ? 'Next star' : 'First star'} onGo={() => navigate(`/station/${nextArt.id}`)} />}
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
      <button className="cbtn" onClick={() => (next ? setTip(started ? 'where' : 'tap') : navigate('/constellation'))}>{!started ? 'Next' : next ? 'Continue' : 'See your constellation'}</button>
    </div>
    </>
  );
}

/** 17-map.html */
export function MapScreen({ stationId }: { stationId: string }) {
  const session = useActiveSession();
  const art = getArtwork(stationId);
  if (!session?.route || !art) return <NoCard />;
  const i = session.route.findIndex((r) => r.artworkId === stationId);
  const star = i >= 0 ? `Star ${i + 1}` : 'This star';
  const floor = art.floor ?? 0;
  const back = () => navigate(`/station/${stationId}`);
  const where = art.gallery ? (/^\d/.test(art.gallery) ? `GALLERY ${art.gallery}` : art.gallery.toUpperCase()) : '';
  return (
    <div className="scr" style={{ paddingTop: 62, overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, marginLeft: -8 }}>
        <BackButton onClick={back} label="Back to the artwork" />
        <span className="eye">MoMA · floor plan</span>
      </div>
      <h2 className="qq" style={{ marginTop: 14 }}>{floor ? `${star} is on floor ${floor}.` : `Ask a guard where to find ${star.toLowerCase()}.`}</h2>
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

/** 18-star-lit.html. After the star lights, a pop-up points to the next work; after the last star it moves on to the constellation. */
export function StarLit({ stationId }: { stationId: string }) {
  const session = useActiveSession();
  const route = session?.route ?? [];
  const i = route.findIndex((r) => r.artworkId === stationId);
  const next = route.slice(i + 1).find((s) => s.status === 'upcoming') ?? route.find((s) => s.status === 'upcoming');
  const to = next ? `/station/${next.artworkId}` : '/constellation';
  // After the star lights: a pop-up says where the next work is (tap anywhere to close it and
  // open that work). After the last star there is nothing to point to, so it moves on by itself.
  const [where, setWhere] = useState(false);
  useEffect(() => {
    if (i < 0) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => (next ? setWhere(true) : navigate(to, { replace: true })), next ? (reduce ? 900 : 2300) : reduce ? 2200 : 3600);
    return () => clearTimeout(t);
  }, [i, to, next]);
  if (!session?.route || i < 0) return <NoCard />;

  const nextArt = next ? getArtwork(next.artworkId) : undefined;
  const go = () => navigate(to, { replace: true });
  const pts = routePoints(route, getArtwork);
  const done = route.filter((s) => s.status === 'completed').length;
  const lit = route.map((s, k) => s.status === 'completed' && k !== i);
  const litPath = pts.filter((_, k) => route[k].status === 'completed');
  return (
    <>
    {where && nextArt && <HeadToPopup art={nextArt} onGo={go} />}
    <div className="scr" style={{ paddingTop: 100 }} onClick={go}>
      <p className="eye">star {done} of {route.length}</p>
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
    </>
  );
}

/** 19-constellation.html */
export function Constellation() {
  const session = useActiveSession();
  const [note, setNote] = useState('');
  if (!session?.route) return <NoCard />;
  const route = session.route;
  const pts = constellationPoints(route.length);
  const titles = route.map((s) => getArtwork(s.artworkId)?.title ?? '');
  const lit = route.map((s) => s.status === 'completed');
  const visited = Math.max(0, ...route.map((s) => s.completedAt ?? 0)) || session.createdAt;
  const date = new Date(visited).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const file = `my-constellation-${new Date(visited).toISOString().slice(0, 10)}.png`;
  const picture = () => drawShareCard({ persona: session.persona, date, points: pts, titles, lit });
  const save = async () => { saveBlob(await picture(), file); setNote('SAVED TO YOUR DOWNLOADS'); };
  const share = async () => {
    const blob = await picture();
    if (!(await shareBlob(blob, file, `My constellation at MoMA, ${date}`))) { saveBlob(blob, file); setNote('SHARING ISN’T AVAILABLE IN THIS BROWSER · SAVED INSTEAD'); }
  };
  const W = 216, H = Math.round((W * 370) / 342);
  return (
    <div className="scr" style={{ paddingTop: 96 }}>
      <h2 className="chr" style={{ margin: '10px 0 0', font: '700 34px/1.02 var(--font-display)', letterSpacing: '-.02em' }}>My Constellation</h2>
      <p className="eye" style={{ marginTop: 10 }}>MoMA · {date}</p>
      <div style={{ flex: 1, minHeight: H + 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg role="img" aria-label={`Constellation of the ${route.length} works`} width={W} height={H} viewBox="-8 -4 358 378" style={{ overflow: 'visible' }}>
          <path d={pathThrough(pts)} pathLength={1} fill="none" stroke="#ffffff" strokeOpacity=".8" strokeWidth="1.4" style={{ strokeDasharray: 1, animation: 'draw 3.2s .2s ease both' }} />
          {pts.map(([x, y], k) => {
            const r = k === 0 || k === pts.length - 1 ? 17 : 13;
            return (
              <g key={k} style={{ animation: `enter .8s ${(0.4 + k * 0.18).toFixed(2)}s both` }}>
                <circle cx={x} cy={y} r={r * 1.1} fill="#a9c2ff" fillOpacity=".2" />
                <path d={sparkle(x, y, r)} fill="#ffffff" fillOpacity={lit[k] ? 1 : 0.4} />
                <text x={x + r * 0.8} y={y - r * 0.6} fill="rgba(200,222,255,.85)" style={{ font: `500 15px ${MONO}` }}>{k + 1}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 7 }}>
        {titles.map((t, k) => (
          <li key={k} style={{ display: 'flex', gap: 10, alignItems: 'baseline', animation: `enter .8s ${(1 + k * 0.12).toFixed(2)}s both` }}>
            <span style={{ flex: 'none', font: `500 10px ${MONO}`, color: '#a9c2ff' }}>{String(k + 1).padStart(2, '0')}</span>
            <span style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', font: '400 13px/1.3 var(--font-body)', color: lit[k] ? 'rgba(236,239,246,.88)' : 'rgba(236,239,246,.45)' }}>{t}</span>
          </li>
        ))}
      </ol>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 18 }}>
        <button className="gbtn" type="button" onClick={save} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></svg>Save
        </button>
        <button className="gbtn" type="button" onClick={share} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 15V4M8 8l4-4 4 4M6 12v7h12v-7" /></svg>Share
        </button>
      </div>
      <p className="eye" role="status" style={{ minHeight: 12, margin: '8px 0', textAlign: 'center', fontSize: 9 }}>{note}</p>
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
            <p style={{ margin: 0, fontSize: 10, color: 'rgba(200,222,255,.6)' }}>{String(k + 1).padStart(2, '0')} · {(getArtwork(s.artworkId)?.title ?? '').toUpperCase()}</p>
            <p style={{ margin: '5px 0 0', fontSize: 14, lineHeight: 1.5, color: '#e4f1ff', textShadow: '0 0 12px rgba(150,195,255,.5)' }}>&gt; {s.thought}</p>
          </div>
        ))}
      </div>
      <div style={{ flex: 1, minHeight: 22 }} />
      <button className="cbtn" onClick={() => navigate('/reveal')}>Open your blind box</button>
    </div>
  );
}
