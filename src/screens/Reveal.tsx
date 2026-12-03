import { useMemo, useState } from 'react';
import { REVEAL_THRESHOLD } from '../lib/config';
import { charmKey, designCharmFor, laserFilesFor, previewSvg } from '../lib/laser';
import { href } from '../lib/router';
import { completedCount, updateActive, useActiveSession } from '../lib/session';
import { NoCard } from './NoCard';

/**
 * FUNCTIONAL PLACEHOLDER for the blind box. Tapping the box asks Claude to
 * design the charm (falls back to rules), saves it on the card, and reveals it.
 */
export function Reveal() {
  const session = useActiveSession();
  const [opening, setOpening] = useState(false);
  const designed = !!session?.finalShape && session.finalShape.basedOn === charmKey(session);
  const files = useMemo(() => (session && designed ? laserFilesFor(session) : null), [session, designed]);
  if (!session) return <NoCard />;

  const done = completedCount(session);
  if (done < REVEAL_THRESHOLD) {
    return (
      <>
        <span className="eyebrow">Blind box</span>
        <h2>Still sealed.</h2>
        <p>
          Complete {REVEAL_THRESHOLD - done} more {REVEAL_THRESHOLD - done === 1 ? 'stop' : 'stops'} to open it.
        </p>
        <a className="btn btn--ghost" href={href('/route')}>Back to my route</a>
      </>
    );
  }

  const open = async () => {
    setOpening(true);
    const d = await designCharmFor(session);
    if (d.error) console.warn('Charm fell back:', d.error);
    updateActive((s) => {
      s.finalShape = { params: d.params, caption: d.caption, source: d.source, basedOn: d.basedOn, motifs: d.motifs, collageIds: d.collageIds };
      s.phase = 'revealed';
    });
    setOpening(false);
  };

  if (!designed || !files) {
    return (
      <>
        <p className="it-eyebrow">blind box</p>
        <h2 className="it-heading it-heading--sm it-chrome-text" style={{ marginBottom: 22 }}>Your shape is inside.</h2>
        <button
          className="it-option is-selected"
          style={{ width: '100%', height: 180, fontSize: 15 }}
          onClick={open}
          disabled={opening}
          aria-busy={opening}
        >
          {opening ? 'Shaping your charm…' : 'Tap to open'}
        </button>
      </>
    );
  }

  return (
    <>
      <span className="eyebrow">Blind box · {session.finalShape!.source}</span>
      <h2>Your shape.</h2>
      <div style={{ width: 240, margin: '0 auto' }} dangerouslySetInnerHTML={{ __html: previewSvg(files.charm.svg) }} />
      <p className="lede">{files.charm.caption}</p>
      <a className="btn btn--primary" href={href('/export')}>Send it to the laser</a>
    </>
  );
}
