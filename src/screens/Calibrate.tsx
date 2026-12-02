import { navigate } from '../lib/router';
import { updateActive, useActiveSession } from '../lib/session';
import { stubRoute } from '../lib/stubRoute';
import { NoCard } from './NoCard';

const STEPS = ['Mix a color', 'Complete a thought', 'Draw an atmosphere', 'Find something unexpected', 'Express yourself'];

export function Calibrate() {
  const session = useActiveSession();
  if (!session) return <NoCard />;

  const finish = () => {
    updateActive((s) => {
      s.phase = 'routed';
      s.route = stubRoute();
      s.routeSource = 'fallback';
    });
    navigate('/route');
  };

  return (
    <>
      <span className="eyebrow">Tuning In</span>
      <h2>Let’s find your frequency.</h2>
      <p className="muted">Five short steps. Skip any of them. (Built in Phase 2.)</p>
      <ol className="stack" style={{ paddingLeft: '1.25rem' }}>
        {STEPS.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <div className="spacer" />
      <button className="btn btn--primary" onClick={finish}>
        Build my route (stub)
      </button>
    </>
  );
}
