import { lazy, Suspense, useEffect } from 'react';
import { Layout } from './components/Layout';
import { Stage } from './components/ui';
import { isReader, listenTaps } from './lib/relay';
import { navigate, useRoute } from './lib/router';
import { useActiveSession } from './lib/session';
import { lightNextStar } from './lib/tap';
import { Calibrate } from './screens/Calibrate';
import { Card } from './screens/Card';
import { Home } from './screens/Home';
import { NotFound } from './screens/NotFound';
import { Reader } from './screens/Reader';
import { Keepsake, Reveal } from './screens/Reveal';
import { Constellation, Log, MapScreen, RouteMap, StarLit, Thread } from './screens/Journey';
import { Station } from './screens/Station';

// Laser/keychain screens (and their image data) load only when opened.
const Admin = lazy(() => import('./screens/Admin').then((m) => ({ default: m.Admin })));
const Export = lazy(() => import('./screens/Export').then((m) => ({ default: m.Export })));

const TITLES: Record<string, string> = {
  home: 'Zenith',
  card: 'Reading card',
  calibrate: 'Tuning In',
  route: 'Your route',
  thread: 'Your thread',
  map: 'Museum map',
  constellation: 'Your constellation',
  log: 'Mission log',
  keepsake: 'Keepsake card',
  station: 'Station',
  lit: 'Next stop',
  reveal: 'Blind box',
  export: 'Export',
  admin: 'Admin',
  reader: 'Reader',
  notFound: 'Not found',
};

export function App() {
  const route = useRoute();

  useEffect(() => {
    document.title = `${TITLES[route.name]} · Zenith`;
    window.scrollTo(0, 0);
  }, [route.name, route.path]);

  // Two-phone demo: when the reader phone reads this card's star, light the next stop here.
  const session = useActiveSession();
  const listenFor = session?.route && !isReader() ? session.cardId : null;
  useEffect(() => {
    if (!listenFor) return;
    return listenTaps(listenFor, () => { const to = lightNextStar(false); if (to) navigate(to); });
  }, [listenFor]);

  // Staff and notice screens use the plain layout; everything else is a full design screen.
  let plain = false, screen;
  switch (route.name) {
    case 'home': screen = <Home />; break;
    case 'card':
      if (isReader()) screen = <Reader cardId={route.params.cardId} />;
      else { screen = <Card cardId={route.params.cardId} />; plain = true; }
      break;
    case 'reader': screen = <Reader />; break;
    case 'calibrate': screen = <Calibrate />; break;
    case 'thread': screen = <Thread />; break;
    case 'route': screen = <RouteMap />; break;
    case 'station': screen = <Station stationId={route.params.stationId} />; break;
    case 'map': screen = <MapScreen stationId={route.params.stationId} />; break;
    case 'lit': screen = <StarLit stationId={route.params.stationId} />; break;
    case 'constellation': screen = <Constellation />; break;
    case 'log': screen = <Log />; break;
    case 'reveal': screen = <Reveal />; break;
    case 'keepsake': screen = <Keepsake />; break;
    case 'export': screen = <Export />; plain = true; break;
    case 'admin': screen = <Admin />; plain = true; break;
    default: screen = <NotFound />; plain = true;
  }
  return (
    <Stage>
      <Suspense fallback={null}>
        {plain ? <Layout>{screen}</Layout> : <div key={route.path}>{screen}</div>}
      </Suspense>
    </Stage>
  );
}
