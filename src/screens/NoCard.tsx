import { href } from '../lib/router';

export function NoCard() {
  return (
    <div className="scr" style={{ justifyContent: 'center' }}>
      <p className="eye">no card yet</p>
      <h2 className="qq">Tap your card on your phone to begin.</h2>
      <div style={{ height: 26 }} />
      <a className="cbtn" href={href('/')}>Back to start</a>
    </div>
  );
}
