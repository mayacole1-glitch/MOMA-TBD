import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initDemoFlag } from './lib/config';
import './styles/global.css';

initDemoFlag();

/** Fit the 390 px wide design to the screen. Phones scale to their width, but never so large that
 *  the tallest screens (which need about 760 px of design height) get cut off: on a short browser
 *  window the stage is scaled down a little more and centred. Larger screens show 390 × 844. */
const MIN_DESIGN_HEIGHT = 760;
function fitStage() {
  const W = window.innerWidth, H = window.innerHeight, root = document.documentElement.style;
  if (W <= 520) {
    const s = Math.min(W / 390, H / MIN_DESIGN_HEIGHT);
    root.setProperty('--s', String(s));
    root.setProperty('--stage-h', `${Math.round(H / s)}px`);
    root.setProperty('--stage-top', '0px');
  } else {
    const s = Math.min(1, H / 844);
    root.setProperty('--s', String(s));
    root.setProperty('--stage-h', '844px');
    root.setProperty('--stage-top', `${Math.max(0, (H - 844 * s) / 2)}px`);
  }
}
fitStage();
window.addEventListener('resize', fitStage);
window.addEventListener('orientationchange', fitStage);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
