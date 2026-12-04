import { useEffect, useState } from 'react';
import { STAR_OUTLINE } from '../components/chromeStarShape';
import { MONO } from '../components/ui';
import { navigate } from '../lib/router';
import { sendTap, setReader } from '../lib/relay';

const STAR_PATH = `M${STAR_OUTLINE.map(([x, y]) => `${x} ${-y}`).join('L')}Z`;
const GAP_MS = 4000;

/**
 * Demo reader. This phone plays the NFC reader beside an artwork: it never opens the
 * visitor's journey. Reading a star (which opens #/card/:cardId here) sends one tap
 * to the visitor's phone.
 */
export function Reader({ cardId }: { cardId?: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>(cardId ? 'sending' : 'idle');

  useEffect(() => { setReader(true); }, []);
  useEffect(() => {
    if (!cardId) return;
    const key = `it:readerLast:${cardId}`, last = +(localStorage.getItem(key) ?? 0);
    if (Date.now() - last < GAP_MS) return setState('sent'); // the same touch, read twice
    localStorage.setItem(key, String(Date.now()));
    let gone = false;
    setState('sending');
    sendTap(cardId).then((ok) => {
      if (gone) return;
      setState(ok ? 'sent' : 'failed');
      if (!ok) localStorage.removeItem(key);
    });
    return () => { gone = true; };
  }, [cardId]);

  const sent = state === 'sent';
  return (
    <div className="scr" style={{ alignItems: 'center', textAlign: 'center' }} role="status">
      <p className="eye" style={{ marginTop: 30 }}>demo · this phone is the reader</p>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 30 }}>
        <div style={{ width: 190, height: 190, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${sent ? '#a9c2ff' : 'rgba(200,215,255,.28)'}`, boxShadow: sent ? '0 0 60px rgba(169,194,255,.6)' : 'none', transition: 'all .6s' }}>
          <svg key={`${cardId}-${state}`} width="110" height="110" viewBox="-1.08 -1.08 2.16 2.16" aria-hidden style={{ opacity: sent ? 1 : 0.35, animation: sent ? 'ignite 1.4s both' : state === 'sending' ? 'twinkle 1.2s infinite' : 'none' }}>
            <path d={STAR_PATH} fill="url(#cV)" />
          </svg>
        </div>
        <h2 className="qq" style={{ margin: 0 }}>
          {state === 'idle' && 'Touch a star to this phone.'}
          {state === 'sending' && 'Reading the star…'}
          {sent && 'Star read.'}
          {state === 'failed' && 'Couldn’t send the tap.'}
        </h2>
        <p style={{ margin: 0, font: `400 11px/1.6 ${MONO}`, letterSpacing: '.06em', color: 'rgba(200,222,255,.65)', maxWidth: 280 }}>
          {state === 'failed' ? 'CHECK THIS PHONE’S CONNECTION AND TOUCH THE STAR AGAIN'
            : sent ? `SENT TO THE VISITOR’S PHONE · CARD ${cardId?.toUpperCase()}`
            : 'EACH TOUCH LIGHTS THE NEXT STAR ON THE VISITOR’S PHONE'}
        </p>
      </div>
      <button className="gbtn" type="button" style={{ marginBottom: 6 }} onClick={() => { setReader(false); navigate('/'); }}>Stop being the reader</button>
    </div>
  );
}
