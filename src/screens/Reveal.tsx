import { useEffect, useRef, useState } from 'react';
import { DemoFaces, Flip, KeychainBack, KeychainFront } from '../components/StarKeychain';
import { isDemo } from '../lib/config';
import { getArtwork } from '../lib/data';
import { navigate } from '../lib/router';
import { resetCard, updateActive, useActiveSession } from '../lib/session';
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

  // Soft edges on all four sides, so the film melts into the night sky.
  const fade = 'linear-gradient(180deg,transparent 0,#000 9%,#000 91%,transparent 100%),linear-gradient(90deg,transparent 0,#000 8%,#000 92%,transparent 100%)';
  const starOut = own && (stage === 'rise' || stage === 'open');
  const base = import.meta.env.BASE_URL;
  return (
    <div className="scr" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 96, paddingLeft: 0, paddingRight: 0 }}>
      <h2 className="qq" style={{ padding: '0 26px', minHeight: 68 }}>{stage === 'open' ? 'Your star, made from the works you saw.' : 'A surprise, made from the works you saw.'}</h2>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', width: '100%' }}>
        <div style={{ position: 'relative', width: '100%' }}>
          <button type="button" aria-label={stage === 'closed' ? 'Open your blind box' : 'Your blind box opening'} onClick={open} tabIndex={stage === 'closed' ? 0 : -1}
            style={{ display: 'block', width: '100%', padding: 0, border: 0, background: 'none', cursor: stage === 'closed' ? 'pointer' : 'default', lineHeight: 0, animation: stage === 'closed' ? 'float 4s ease-in-out infinite' : undefined }}>
            <video ref={film} src={`${base}art/blind-box.mp4`} poster={`${base}art/blind-box-poster.webp`} muted playsInline preload="auto"
              onEnded={() => setStage('open')}
              onLoadedMetadata={(e) => { if (stage === 'open' && !own) e.currentTarget.currentTime = e.currentTarget.duration; }}
              style={{ display: 'block', width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', WebkitMaskImage: fade, maskImage: fade, WebkitMaskComposite: 'source-in', maskComposite: 'intersect', opacity: starOut ? (stage === 'open' ? 0 : 0.28) : 1, transition: 'opacity 1.8s ease' }} />
          </button>
          {starOut && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: session.phase === 'revealed' && stage === 'open' && side === 'front' ? undefined : 'starRise 2.2s cubic-bezier(.2,.8,.2,1) both' }}>
              <Flip front={faces.front} back={faces.back} side={side} onFlip={() => stage === 'open' && setSide(side === 'front' ? 'back' : 'front')} width={292} />
            </div>
          )}
        </div>
      </div>
      <div style={{ width: '100%', boxSizing: 'border-box', padding: '0 26px', minHeight: 84, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 10 }}>
        {stage === 'closed' && <p className="eye" style={{ margin: '0 0 22px' }}>tap the box to open it</p>}
        {stage === 'open' && own && <p className="eye" style={{ margin: 0, animation: 'enter .7s both' }}>tap the star to turn it over</p>}
        {stage === 'open' && <button className="cbtn" style={{ animation: 'enter .7s both' }} onClick={() => navigate('/keepsake')}>Keep my star</button>}
      </div>
    </div>
  );
}

/** 23-card.html, with the star keychain in place of the card. */
export function Keepsake() {
  const session = useActiveSession();
  const faces = useFaces(session);
  if (!session?.route || !faces) return <NoCard />;
  const own = !filmKeychain(session);
  const n = collageImages(session).length;
  const cardNo = session.cardId.replace(/^demo-/, '').slice(-5).toLowerCase();
  const save = async () => {
    const [{ laserFilesFor }, { downloadSvg }] = await Promise.all([import('../lib/laser'), import('../lib/laser/svgdoc')]);
    const files = laserFilesFor(session);
    downloadSvg(files.constellation, `zenith-${cardNo}-constellation.svg`);
    setTimeout(() => downloadSvg(files.collage, `zenith-${cardNo}-collage.svg`), 400);
  };
  const again = () => {
    if (!window.confirm('Start a new thread? This clears your answers, route and stars on this device.')) return;
    const id = session.cardId;
    resetCard(id);
    navigate(`/card/${id}`);
  };
  return (
    <div className="scr" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 96 }}>
      <h2 className="chr" style={{ margin: '10px 0 0', font: '700 28px/1.05 var(--font-display)', letterSpacing: '-.01em' }}>{session.persona ?? 'The Keeper of Echoes'}</h2>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ animation: 'rise 1.6s cubic-bezier(.2,.8,.2,1) both' }}>
          <div style={{ animation: 'swing 6s 1.6s ease-in-out infinite', transformOrigin: '54% 8%' }}>
            <Flip front={faces.front} back={faces.back} width={270} />
          </div>
        </div>
      </div>
      <p className="eye" style={{ margin: '0 0 10px' }}>{own ? `front: your constellation · back: ${n === 1 ? 'one work' : `${n} works`} you saw` : 'front: your constellation · back: a work you saw'} · tap to turn</p>
      <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.5, color: 'rgba(236,239,246,.62)' }}>Collect your engraved star on the way out.</p>
      <button className="cbtn" onClick={save}>Save my keepsakes</button>
      <button className="gbtn" style={{ marginTop: 10, border: 0, background: 'none' }} onClick={again}>Start a new thread</button>
    </div>
  );
}
