import { artworks } from '../data';
import type { Session } from '../types';
import { buildCharm, charmBackSvg, charmSvg } from './charm';
import { charmKey, designCharm, pickCollage } from './claudeCharm';
import { collageSvg } from './collage';
import { constellationSvg } from './constellation';

const artworkMap = new Map(artworks.map((a) => [a.id, a]));

function collageStops(stops: Session['route'] & object, ids?: string[]) {
  const pick = ids?.length ? ids : pickCollage(stops);
  return pick.map((id) => stops.find((s) => s.artworkId === id)!).filter(Boolean);
}

/** Everything the gift-shop laser needs for one card. Deterministic per card. */
export function laserFilesFor(session: Session) {
  const stops = session.route ?? [];
  const wish = session.calibration.wish?.text ?? null;
  const opts = { seed: session.cardId, sharedStops: session.sharedStops };
  const themes = session.calibration.focus?.themes ?? [];
  // Use the saved (Claude) design if it still matches the completed stops.
  const saved = session.finalShape && session.finalShape.basedOn === charmKey(session) ? session.finalShape : null;
  const charm = saved
    ? { params: saved.params, caption: saved.caption, ...charmSvg(saved.params, saved.caption) }
    : buildCharm(stops, artworkMap, { ...opts, wish, themes });
  return {
    // The card-back collage shows three works (Claude's picks, else the strongest matches).
    collage: collageSvg({ stops: collageStops(stops, saved?.collageIds), artworks: artworkMap, sharedStops: session.sharedStops, seed: session.cardId, motifs: saved?.motifs }),
    constellation: constellationSvg(stops, session.sharedStops, session.cardId),
    charm,
    charmBack: charmBackSvg(charm.params, stops, session.sharedStops),
  };
}

/** For on-screen previews: make hairlines visible and give the metal a fill. */
export function previewSvg(svg: string, metal = true) {
  return svg
    .replace(/<\?xml[^>]*>\s*/, '')
    .replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="100%"')
    .replace('fill="none" stroke="#FF0000" stroke-width="0.01"', `fill="${metal ? '#d9dbdc' : 'none'}" stroke="#555" stroke-width="0.3"`)
    .replace(/<g id="emboss"[^>]*>[\s\S]*?<\/g>/, '');
}

/** Design the charm with Claude (falls back to rules) for the current state of the card. */
export function designCharmFor(session: Session) {
  return designCharm(session, artworkMap);
}
export { charmKey };
