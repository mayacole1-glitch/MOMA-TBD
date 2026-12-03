import { lazy, Suspense, useEffect } from 'react';
import { Layout } from './components/Layout';
import { useRoute } from './lib/router';
import { Calibrate } from './screens/Calibrate';
import { Card } from './screens/Card';
import { Home } from './screens/Home';
import { NotFound } from './screens/NotFound';
import { RouteScreen } from './screens/RouteScreen';
import { StarLit } from './screens/StarLit';
import { Station } from './screens/Station';

// Laser/keychain screens (and their image data) load only when opened.
const Admin = lazy(() => import('./screens/Admin').then((m) => ({ default: m.Admin })));
const Export = lazy(() => import('./screens/Export').then((m) => ({ default: m.Export })));
const Reveal = lazy(() => import('./screens/Reveal').then((m) => ({ default: m.Reveal })));

const TITLES: Record<string, string> = {
  home: 'Invisible Thread',
  card: 'Reading card',
  calibrate: 'Tuning In',
  route: 'Your constellation',
  station: 'Station',
  lit: 'Next stop',
  reveal: 'Blind box',
  export: 'Export',
  admin: 'Admin',
  notFound: 'Not found',
};

export function App() {
  const route = useRoute();

  useEffect(() => {
    document.title = `${TITLES[route.name]} · Invisible Thread`;
    window.scrollTo(0, 0);
  }, [route.name, route.path]);

  let screen;
  switch (route.name) {
    case 'home': screen = <Home />; break;
    case 'card': screen = <Card cardId={route.params.cardId} />; break;
    case 'calibrate': screen = <Calibrate />; break;
    case 'route': screen = <RouteScreen />; break;
    case 'station': screen = <Station stationId={route.params.stationId} />; break;
    case 'lit': screen = <StarLit stationId={route.params.stationId} />; break;
    case 'reveal': screen = <Reveal />; break;
    case 'export': screen = <Export />; break;
    case 'admin': screen = <Admin />; break;
    default: screen = <NotFound />;
  }

  // The start screen is a full-bleed splash, without the top bar.
  if (route.name === 'home') return <Home />;

  // key forces the enter animation on each screen change
  return <Layout><div key={route.path} className="screen-enter"><Suspense fallback={<p className="muted">Loading…</p>}>{screen}</Suspense></div></Layout>;
}
