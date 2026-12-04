import { useEffect, useRef, useState } from 'react';
import { DemoFaces, Flip, KeychainBack, KeychainFront } from '../components/StarKeychain';
import { isDemo } from '../lib/config';
import { getArtwork } from '../lib/data';
import { updateActive, useActiveSession } from '../lib/session';
import { drawStarCard, saveBlob, shareBlob } from '../lib/shareImage';
import type { RouteStop, Session } from '../lib/types';
import { NoCard } from './NoCard';

/* The ending: the blind-box film, then the star keychain (the keepsake). */

const works = (route: RouteStop[]) => { const done = route.filter((s) => s.status === 'completed'); return done.length ? done : route; };

/** Demo mode shows the film exactly as made, with the film's own keychain. */
const filmKeychain = (session: Session) => isDemo() || session.routeSource === 'demo';

/** The one to three works engraved on the back: Claude's picks when ready, else spread along the visit. */
function collageImages(session: Session): string[] {
  const list = works(session.route ?? []).map((s) => getArtwork(s.artworkId)).filter((a) => a?.image);
  const picked = (session.finalShape?.collageIds ?? []).map((id) => getArtwork(id)).filter((a) => a?.image);
  const chosen = picked.length ? picked : [list[0], list[Math.floor(list.length / 2)], list[list.length - 1]];
  return [...new Set(chosen.filter(Boolean).map((a) => a!.image!))].slice(0, 3);
}

function useFaces(session: Session | null) {
  if (!session?.route) return null;
  if (filmKeychain(session)) return DemoFaces();
  return { front: <KeychainFront stars={works(session.route).length} />, back: <KeychainBack images={collageImages(session)} /> };
}

const CUT_AT = 1.98; // seconds: the box is open and the film's own keychain has not appeared yet

export function Reveal() {
  const session = useActiveSession();
  // closed: the box waits · film: the team's reveal film plays · rise: the visitor's own star comes out · open: done
  const [stage, setStage] = useState<'closed' | 'film' | 'rise' | 'open'>(session?.phase === 'revealed' ? 'open' : 'closed');
  const [side, setSide] = useState<'front' | 'back'>('front');
  const film = useRef<HTMLVideoElement>(null);
  const star = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const faces = useFaces(session);
  const own = !!session && !filmKeychain(session);

  // The visitor's own star: stop the film once the box is open, then lift the star out and turn it.
  useEffect(() => {
    if (stage !== 'film' || !own) return;
    let raf = 0;
    const watch = () => {
      const v = film.current;
      if (v && v.currentTime >= CUT_AT) { v.pause(); return setStage('rise'); }
      raf = requestAnimationFrame(watch);
    };
    raf = requestAnimationFrame(watch);
    return () => cancelAnimationFrame(raf);
  }, [stage, own]);
  useEffect(() => {
    if (stage !== 'rise') return;
    const t = [setTimeout(() => setSide('back'), 2400), setTimeout(() => setSide('front'), 5000), setTimeout(() => setStage('open'), 6200)];
    return () => t.forEach(clearTimeout);
  }, [stage]);
  useEffect(() => { if (stage === 'open') updateActive((s) => { s.phase = 'revealed'; }); }, [stage]);

  if (!session?.route || !faces) return <NoCard />;

  const open = () => {
    if (stage !== 'closed') return;
    setStage('film');
    const v = film.current;
    if (v) { v.currentTime = 0; v.play().catch(() => setStage(own ? 'rise' : 'open')); } else setStage(own ? 'rise' : 'open');
    // The engraving design (used for the laser files) is prepared in the background.
    import('../lib/laser').then(async ({ designCharmFor }) => {
      const d = await designCharmFor(session);
      updateActive((s) => { s.finalShape = { params: d.params, caption: d.caption, source: d.source, basedOn: d.basedOn, motifs: d.motifs, collageIds: d.collageIds }; });
    }).catch(() => undefined);
  };

  // The digital file of the engraving: both sides of the keychain as one picture.
  const visited = Math.max(0, ...session.route.map((s) => s.completedAt ?? 0)) || session.createdAt;
  const date = new Date(visited).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const fileName = `my-zenith-star-${new Date(visited).toISOString().slice(0, 10)}.png`;
  const picture = () => {
    const svgs = star.current?.querySelectorAll('svg');
    return drawStarCard({
      front: own && svgs?.[0] ? svgs[0] : `${import.meta.env.BASE_URL}art/demo-keychain-front.webp`,
      back: own && svgs?.[1] ? svgs[1] : `${import.meta.env.BASE_URL}art/demo-keychain-back.webp`,
      persona: session.persona, date,
    });
  };
  const save = async () => {
    setNote('MAKING YOUR PICTURE…');
    try { saveBlob(await picture(), fileName); setNote('SAVED TO YOUR DOWNLOADS'); }
    catch { setNote('COULDN’T MAKE THE PICTURE · TRY AGAIN'); }
  };
  const share = async () => {
    setNote('MAKING YOUR PICTURE…');
    try {
      const blob = await picture();
      if (await shareBlob(blob, fileName, `My star from MoMA, ${date}`)) setNote('');
      else { saveBlob(blob, fileName); setNote('SHARING ISN’T AVAILABLE IN THIS BROWSER · SAVED INSTEAD'); }
    } catch { setNote('COULDN’T MAKE THE PICTURE · TRY AGAIN'); }
  };
  // Engrave: note that this visitor wants their star made, then close the visit with a keepsake message.
  const engrave = () => { updateActive((s) => { s.engraveRequestedAt = Date.now(); }); setDone(true); };
  const found = session.route.filter((s) => s.status === 'completed');
  const floors = [...new Set(found.map((s) => getArtwork(s.artworkId)?.floor).filter((f): f is number => f != null))].sort((x, y) => x - y);

  // Soft edges on all four sides, so the film melts into the night sky.
  const fade = 'linear-gradient(180deg,transparent 0,#000 9%,#000 91%,transparent 100%),linear-gradient(90deg,transparent 0,#000 8%,#000 92%,transparent 100%)';
  const starOut = own && (stage === 'rise' || stage === 'open');
  const base = import.meta.env.BASE_URL;
  return (
    <>
    {done && (
      <div role="dialog" aria-modal="true" aria-label="Your visit, complete" onClick={() => setDone(false)}
        style={{ position: 'absolute', inset: 0, zIndex: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22, background: 'rgba(3,4,10,.78)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', animation: 'enter .35s both' }}>
        <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', boxSizing: 'border-box', padding: '28px 22px 22px', borderRadius: 24, textAlign: 'center', border: '1px solid rgba(169,194,255,.4)', background: 'linear-gradient(180deg,rgba(22,27,52,.97),rgba(9,11,24,.98))', boxShadow: '0 30px 80px rgba(0,0,0,.7), 0 0 60px rgba(140,160,255,.22)', animation: 'rise .7s cubic-bezier(.2,.8,.2,1) both' }}>
          <svg width="150" height="34" viewBox="0 0 150 34" aria-hidden style={{ display: 'block', margin: '0 auto 14px' }}>
            <path d="M8 22L40 10L75 20L110 8L142 18" fill="none" stroke="#a9c2ff" strokeOpacity=".7" pathLength={1} style={{ strokeDasharray: 1, animation: 'draw 1.6s .3s ease both' }} />
            {[[8, 22, 5], [40, 10, 6], [75, 20, 8], [110, 8, 6], [142, 18, 5]].map(([x, y, r], k) => (
              <path key={k} d={`M${x} ${y - r}Q${x + r * 0.2} ${y - r * 0.2} ${x + r} ${y}Q${x + r * 0.2} ${y + r * 0.2} ${x} ${y + r}Q${x - r * 0.2} ${y + r * 0.2} ${x - r} ${y}Q${x - r * 0.2} ${y - r * 0.2} ${x} ${y - r}Z`} fill="#ffffff" style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `pop .7s ${(0.3 + k * 0.18).toFixed(2)}s both` }} />
            ))}
          </svg>
          <p className="eye" style={{ margin: 0 }}>MoMA · {date}</p>
          <h2 className="chr" style={{ margin: '12px 0 0', font: '700 30px/1.05 var(--font-display)', letterSpacing: '-.02em' }}>Your constellation is complete.</h2>
          <p style={{ margin: '14px 0 0', font: '500 17px/1.3 var(--font-display)', color: '#a9c2ff' }}>{session.persona ?? 'The Keeper of Echoes'}</p>
          <p style={{ margin: '14px 0 0', fontSize: 14, lineHeight: 1.55, color: 'rgba(236,239,246,.78)' }}>
            You found {found.length} {found.length === 1 ? 'work' : 'works'}{floors.length ? ` across ${floors.length === 1 ? `floor ${floors[0]}` : `floors ${floors.slice(0, -1).join(', ')} and ${floors[floors.length - 1]}`}` : ''} and lit a star for each one. Your star is on its way to the engraver. Collect it at the Zenith desk on your way out, and carry this sky with you.
          </p>
          <button className="cbtn" style={{ marginTop: 22 }} onClick={() => setDone(false)}>Done</button>
        </div>
      </div>
    )}
    <div className="scr" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 96, paddingLeft: 0, paddingRight: 0 }}>
      <h2 className="qq" style={{ padding: '0 26px', minHeight: 68 }}>{stage === 'open' ? 'Your star, made from the works you saw.' : 'A surprise, made from the works you saw.'}</h2>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', width: '100%' }}>
        <div style={{ position: 'relative', width: '100%' }}>
          <button type="button" aria-label={stage === 'closed' ? 'Open your blind box' : 'Your blind box opening'} onClick={open} tabIndex={stage === 'closed' ? 0 : -1}
            style={{ display: 'block', width: '100%', padding: 0, border: 0, background: 'none', cursor: stage === 'closed' ? 'pointer' : 'default', lineHeight: 0, mixBlendMode: 'screen', animation: stage === 'closed' ? 'float 4s ease-in-out infinite' : undefined }}>
            <video ref={film} src={`${base}art/blind-box.mp4`} poster={`${base}art/blind-box-poster.webp`} muted playsInline preload="auto"
              onEnded={() => setStage('open')}
              onLoadedMetadata={(e) => { if (stage === 'open' && !own) e.currentTarget.currentTime = e.currentTarget.duration; }}
              style={{ display: 'block', width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', WebkitMaskImage: fade, maskImage: fade, WebkitMaskComposite: 'source-in', maskComposite: 'intersect', opacity: starOut ? (stage === 'open' ? 0 : 0.28) : 1, transition: 'opacity 1.8s ease' }} />
          </button>
          {starOut && (
            <div ref={star} style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: session.phase === 'revealed' && stage === 'open' && side === 'front' ? undefined : 'starRise 2.2s cubic-bezier(.2,.8,.2,1) both' }}>
              <Flip front={faces.front} back={faces.back} side={side} onFlip={() => stage === 'open' && setSide(side === 'front' ? 'back' : 'front')} width={292} />
            </div>
          )}
        </div>
      </div>
      <div style={{ width: '100%', boxSizing: 'border-box', padding: '0 26px', minHeight: 84, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 10 }}>
        {stage === 'closed' && <p className="eye" style={{ margin: '0 0 22px' }}>tap the box to open it</p>}
        {stage === 'open' && <p className="eye" role="status" style={{ margin: 0, animation: 'enter .7s both' }}>{note || (own ? 'tap the star to turn it over' : '\u00a0')}</p>}
        {stage === 'open' && <button className="cbtn" style={{ animation: 'enter .7s both' }} onClick={save}>Save my star</button>}
        {stage === 'open' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, animation: 'enter .7s .1s both' }}>
            <button className="gbtn" type="button" onClick={share} style={{ minHeight: 40, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 15V4M8 8l4-4 4 4M6 12v7h12v-7" /></svg>Share
            </button>
            <button className="gbtn" type="button" onClick={engrave} style={{ minHeight: 40, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v8M9 8l3 3 3-3M4 15h3M10.5 15h3M17 15h3M5 20h14" /></svg>Engrave
            </button>
          </div>
        )}
      </div>
    </div>
    </>
  );
}
