import { useState } from 'react';
import { SUN_RAYS, SUN_SPIRAL } from '../components/sunPaths';
import { constellationPoints, pathThrough, squarePath, swatch } from '../components/ui';
import { getArtwork } from '../lib/data';
import { navigate } from '../lib/router';
import { resetCard, updateActive, useActiveSession } from '../lib/session';
import type { RouteStop } from '../lib/types';
import { NoCard } from './NoCard';

/* The ending: 21-blind-box.html, 22-collage.html and 23-card.html. */

// Collage pieces from the design: [left, top, width, height, rotation, round].
const BIG: [number, number, number, number, number, boolean][] = [[183, 182, 117, 94, -8, true], [115, 182, 151, 153, -8, false], [164, 240, 125, 82, 3, false], [12, 57, 172, 76, -2, false], [20, 138, 167, 70, -5, true], [71, 240, 138, 69, 6, false], [114, 107, 132, 139, 10, false], [108, 44, 123, 126, -8, false], [28, 168, 117, 102, -5, true], [108, 189, 129, 107, -8, false]];
const SMALL: [number, number, number, number, number, boolean][] = [[23, 132, 90, 81, -6, true], [0, 101, 97, 53, -11, false], [37, 151, 82, 68, 1, false], [76, 51, 65, 74, 0, false], [77, 123, 97, 80, -7, true], [-9, 106, 51, 50, 1, false], [76, 135, 90, 55, 6, false], [-11, 19, 72, 72, -3, false], [97, 71, 66, 63, -10, true], [-1, 118, 74, 85, -9, false]];
const works = (route: RouteStop[]) => { const done = route.filter((s) => s.status === 'completed'); return done.length ? done : route; };

export function Reveal() {
  const session = useActiveSession();
  const [taps, setTaps] = useState(session?.phase === 'revealed' ? 3 : 0);
  if (!session?.route) return <NoCard />;
  const list = works(session.route);

  const tap = () => {
    const n = taps + 1;
    setTaps(n);
    if (n >= 3) {
      updateActive((s) => { s.phase = 'revealed'; });
      // The engraving design (used for the laser files) is prepared in the background.
      import('../lib/laser').then(async ({ designCharmFor }) => {
        const d = await designCharmFor(session);
        updateActive((s) => { s.finalShape = { params: d.params, caption: d.caption, source: d.source, basedOn: d.basedOn, motifs: d.motifs, collageIds: d.collageIds }; });
      }).catch(() => undefined);
    }
  };

  if (taps < 3) {
    return (
      <div className="scr" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 110 }}>
        <h2 className="qq">A surprise, made from the works you saw.</h2>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
          <button aria-label="Tap the chrome sun to open your blind box" onClick={tap} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', animation: 'float 4s ease-in-out infinite' }}>
            <svg key={taps} width="260" height="260" viewBox="0 0 250 250" aria-hidden style={{ overflow: 'visible', animation: taps ? `${taps % 2 ? 'shakeA' : 'shakeB'} .6s ease both` : undefined }}>
              <ellipse cx="125" cy="125" rx="125" ry="125" fill="url(#halo)" />
              <path d={SUN_RAYS} fill="url(#liq)" stroke="#ffffff" strokeOpacity=".75" strokeWidth=".8" />
              <circle cx="125" cy="125" r="50" fill="url(#liq)" stroke="#ffffff" strokeOpacity=".85" />
              <circle cx="125" cy="125" r="50" fill="url(#tint)" opacity=".3" />
              <path d={SUN_SPIRAL} fill="none" stroke="#0b0e18" strokeWidth="6" strokeLinecap="round" opacity=".75" />
              <path d={SUN_SPIRAL} fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" transform="translate(-1.5 -1.5)" />
              <ellipse cx="104" cy="98" rx="16" ry="7" fill="#ffffff" opacity=".85" style={{ filter: 'blur(2.4px)' }} transform="rotate(-30 104 98)" />
              <circle cx="140" cy="40" r="4" fill="#ffffff" style={{ filter: 'drop-shadow(0 0 4px #ffffff)' }} />
              <circle cx="52" cy="150" r="3" fill="#ffffff" style={{ filter: 'drop-shadow(0 0 4px #ffffff)' }} />
            </svg>
          </button>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
          {[0, 1, 2].map((k) => <span key={k} style={{ width: 6, height: 6, borderRadius: '50%', background: '#ECEFF6', opacity: k < taps ? 1 : 0.25, transition: 'opacity .4s' }} />)}
        </div>
        <p className="eye" style={{ margin: '0 0 10px' }}>tap the sun three times</p>
      </div>
    );
  }

  const pts = constellationPoints(list.length);
  return (
    <div className="scr" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 104 }}>
      <p className="eye">your blind box</p>
      <h2 className="qq">{list.length} works, cut and recombined.</h2>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ padding: 1, borderRadius: 22, background: 'linear-gradient(135deg,#ffffff,#8ea3cf 40%,#161c34 50%,#efe6d6 66%,#ffffff)', boxShadow: '0 0 70px rgba(140,160,255,.3)' }}>
          <div style={{ position: 'relative', width: 298, height: 298, borderRadius: 21, overflow: 'hidden', background: '#070914' }}>
            {list.map((s, k) => { const [l, t, w, h, r, round] = BIG[k % 10]; return (
              <div key={s.artworkId} style={{ position: 'absolute', left: l, top: t, width: w, height: h, ...swatch(getArtwork(s.artworkId)), transform: `rotate(${r}deg)`, borderRadius: round ? '50%' : 2, mixBlendMode: 'screen', animation: `rise 1.1s ${(0.25 + k * 0.12).toFixed(2)}s cubic-bezier(.2,.8,.2,1) both` }} />
            ); })}
            <svg aria-hidden width="298" height="298" viewBox="0 0 342 370" style={{ position: 'absolute', inset: 0 }}>
              <path d={pathThrough(pts)} fill="none" stroke="#ffffff" strokeOpacity=".85" strokeWidth="1.6" pathLength={1} style={{ strokeDasharray: 1, animation: 'draw 2.4s 1.6s ease both' }} />
            </svg>
          </div>
        </div>
      </div>
      <div style={{ height: 18 }} />
      <button className="cbtn" onClick={() => navigate('/keepsake')}>Engrave it on my card</button>
    </div>
  );
}

/** 23-card.html */
export function Keepsake() {
  const session = useActiveSession();
  if (!session?.route) return <NoCard />;
  const list = works(session.route);
  const pts = constellationPoints(list.length);
  const cardNo = session.cardId.replace(/^demo-/, '').slice(-5).toLowerCase();
  const save = async () => {
    const [{ laserFilesFor }, { downloadSvg }] = await Promise.all([import('../lib/laser'), import('../lib/laser/svgdoc')]);
    const files = laserFilesFor(session);
    downloadSvg(files.constellation, `invisible-thread-${cardNo}-constellation.svg`);
    setTimeout(() => downloadSvg(files.collage, `invisible-thread-${cardNo}-collage.svg`), 400);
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
          <div style={{ position: 'relative', width: 240, height: 396, animation: 'swing 6s 1.6s ease-in-out infinite', transformOrigin: '120px 0' }}>
            <svg aria-hidden width="80" height="70" viewBox="0 0 80 70" style={{ position: 'absolute', left: 80, top: 0 }}>
              <circle cx="40" cy="32" r="26" fill="none" stroke="url(#cD)" strokeWidth="7" />
              <circle cx="40" cy="32" r="29.5" fill="none" stroke="url(#iri)" strokeWidth=".8" />
            </svg>
            <div role="img" aria-label="Metal card engraved with your constellation and blind-box collage" style={{ position: 'absolute', left: 20, top: 46, width: 200, height: 330, borderRadius: 22, border: '1px solid transparent', background: 'linear-gradient(160deg,#ffffff 0%,#e3ebff 18%,#8ea3cf 36%,#141a31 46%,#3a3f53 52%,#efe6d6 64%,#ffffff 78%,#a9b6d2 100%) padding-box,linear-gradient(#a9c2ff,#a9c2ff) border-box', boxShadow: '0 30px 60px rgba(0,0,0,.65),0 0 60px rgba(140,160,255,.3)', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', left: 84, top: 14, width: 32, height: 32, borderRadius: '50%', background: '#030306', boxShadow: 'inset 0 2px 4px #000,0 1px 0 #fff' }} />
              <div style={{ position: 'absolute', left: 18, top: 62, width: 164, height: 226, borderRadius: 14, overflow: 'hidden', filter: 'grayscale(1) contrast(1.5)', opacity: 0.32, mixBlendMode: 'multiply' }}>
                {list.map((s, k) => { const [l, t, w, h, r, round] = SMALL[k % 10]; return (
                  <div key={s.artworkId} style={{ position: 'absolute', left: l, top: t, width: w, height: h, ...swatch(getArtwork(s.artworkId)), transform: `rotate(${r}deg)`, borderRadius: round ? '50%' : 2 }} />
                ); })}
              </div>
              <svg aria-hidden width="164" height="226" viewBox="0 0 342 370" preserveAspectRatio="none" style={{ position: 'absolute', left: 18, top: 62 }}>
                <path d={pathThrough(pts)} fill="none" stroke="#0c1020" strokeOpacity=".6" strokeWidth="5" transform="translate(3 3)" />
                <path d={pathThrough(pts)} fill="none" stroke="#ffffff" strokeWidth="3.5" />
                <path d={pts.map(([x, y], k) => squarePath(x, y, k === 0 || k === pts.length - 1 ? 11 : 8)).join('')} fill="#ffffff" />
              </svg>
              <p style={{ position: 'absolute', left: 0, right: 0, bottom: 14, margin: 0, font: '500 9px var(--font-mono)', color: 'rgba(12,16,32,.65)' }}>no. {cardNo} · moma</p>
            </div>
          </div>
        </div>
      </div>
      <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.5, color: 'rgba(236,239,246,.62)' }}>Collect your engraved card on the way out.</p>
      <button className="cbtn" onClick={save}>Save my keepsakes</button>
      <button className="gbtn" style={{ marginTop: 10, border: 0, background: 'none' }} onClick={again}>Start a new thread</button>
    </div>
  );
}
