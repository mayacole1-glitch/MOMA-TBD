import { REVEAL_THRESHOLD } from '../lib/config';
import { href } from '../lib/router';
import { completedCount, useActiveSession } from '../lib/session';
import { NoCard } from './NoCard';

export function Reveal() {
  const session = useActiveSession();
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
  return (
    <>
      <span className="eyebrow">Blind box</span>
      <h2>Your shape is ready.</h2>
      <p className="muted">Box-opening animation and shape generation arrive in Phase 6.</p>
      <a className="btn btn--primary" href={href('/export')}>Go to export</a>
    </>
  );
}
