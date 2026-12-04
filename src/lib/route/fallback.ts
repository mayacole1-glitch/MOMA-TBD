import { DEMO_WORK, findConnection } from '../data';
import type { Artwork, RouteStop } from '../types';
import type { Profile } from './profile';
import type { Scored } from './score';
import { walkingOrder } from './order';

export const DEFAULT_STOPS = 8;
export const MIN_STOPS = 8;
export const MAX_STOPS = 12;

/**
 * Pick a diverse set from the scored pool: at most one famous work, one work per
 * artist, no more than two of any classification, no more than ~60% of stops by
 * artists of one gender, and no more than three from one nationality.
 */
export function selectDiverse(scored: Scored[], n = DEFAULT_STOPS): Scored[] {
  const picked: Scored[] = [];
  const artists = new Set<number>();
  const perClass = new Map<string, number>();
  const perGender = new Map<string, number>();
  const perNation = new Map<string, number>();
  const maxGender = Math.ceil(n * 0.6);
  let famous = 0;
  for (const s of scored) {
    if (picked.length >= n) break;
    const a = s.artwork;
    const g = a.artists[0]?.gender, nat = a.artists[0]?.nationality;
    if (a.famous && famous >= 1) continue;
    if (a.artists.some((p) => artists.has(p.id))) continue;
    if ((perClass.get(a.classification) ?? 0) >= 2) continue;
    if (g && (perGender.get(g) ?? 0) >= maxGender) continue;
    if (nat && (perNation.get(nat) ?? 0) >= 3) continue;
    if (g) perGender.set(g, (perGender.get(g) ?? 0) + 1);
    if (nat) perNation.set(nat, (perNation.get(nat) ?? 0) + 1);
    picked.push(s);
    a.artists.forEach((p) => artists.add(p.id));
    perClass.set(a.classification, (perClass.get(a.classification) ?? 0) + 1);
    if (a.famous) famous++;
  }
  // Never come back short: if the variety rules ran out of works, fill up with the next best (one per artist).
  for (const s of scored) {
    if (picked.length >= n) break;
    if (picked.includes(s) || s.artwork.artists.some((p) => artists.has(p.id))) continue;
    picked.push(s);
    s.artwork.artists.forEach((p) => artists.add(p.id));
  }
  return picked;
}

const THEME_PHRASE: Record<string, string> = {
  water: 'water', night: 'night and darkness', city: 'the city', body: 'the body', portrait: 'people and faces',
  nature: 'the natural world', light: 'light', home: 'home and interiors', machine: 'machines', music: 'sound and rhythm',
  play: 'play', time: 'time', geometry: 'shape and structure', color: 'color', language: 'words and signs', everyday: 'everyday things',
};
const STYLE_PHRASE: Record<string, string> = {
  geometric: 'sharp, structured forms', organic: 'soft, organic forms', textile: 'woven, layered textures', figurative: 'the human figure',
};

/** What we went looking for, per theme: "…so we went looking for {this}". */
const SEEK: Record<string, string> = {
  water: 'water', night: 'the dark', city: 'the city', body: 'the body in motion', portrait: 'a face', nature: 'something growing',
  light: 'light', home: 'a room to be in', machine: 'machines', music: 'rhythm', play: 'play', time: 'time passing',
  geometry: 'clean shapes', color: 'color', language: 'words', everyday: 'ordinary things',
};
const short = (t: string, n = 48) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);

/**
 * Why this work, when Claude isn't writing: one of the visitor's actual answers, tied to
 * something checkable about the work (its artist, date, kind, title). Varies by stop.
 */
export function templateReason(s: Scored, p: Profile, index = 0, used?: Map<string, number>): string {
  const a = s.artwork;
  const kind = a.classification.toLowerCase() || 'work';
  const who = a.artist.split(',')[0];
  const yr = a.date.match(/\d{4}/)?.[0] ?? (a.dateBegin ? String(a.dateBegin) : '');
  const when = !yr ? `(${a.date})` : /^c\./.test(a.date) ? `around ${yr}` : `in ${yr}`;
  if (a.id === DEMO_WORK.id) return `A fixed star on this route: ${who}’s “${a.title}”, an ${a.medium.toLowerCase()} from ${a.date}. Remember it. You will see it again.`;
  const themes = s.why.filter((w) => w.startsWith('theme:')).map((w) => w.slice(6));
  // Prefer a theme we can trace to one of their answers, and the answer we have leaned on least so far.
  const traced = themes.filter((t) => p.because[t]).sort((x, y) => (used?.get(p.because[x]) ?? 0) - (used?.get(p.because[y]) ?? 0));
  const theme = traced[0] ?? themes[0];
  const word = s.why.find((w) => w.startsWith('word:'))?.slice(5);
  const style = s.why.find((w) => w.startsWith('style:'))?.slice(6);
  const options: string[] = [];
  if (theme) {
    const from = p.because[theme];
    const seek = SEEK[theme] ?? THEME_PHRASE[theme] ?? theme;
    const chosen = from?.match(/^You chose to follow (.+)$/)?.[1];
    if (from) used?.set(from, (used.get(from) ?? 0) + 1);
    if (chosen) {
      options.push(`You chose to follow ${chosen}. ${who}’s “${short(a.title)}”, made ${when}, is on your route for that thread.`);
      options.push(`This ${kind} is here because you chose to follow ${chosen}. ${who} made it ${when}.`);
    } else if (from) {
      options.push(`${from}, so we went looking for ${seek}. ${who} got there ${when} with this ${kind}.`);
      options.push(`${from}. That led us to ${seek}, and to ${who}’s “${short(a.title)}”.`);
      options.push(`This ${kind} is here because of one answer: ${from.charAt(0).toLowerCase()}${from.slice(1)}. ${who} made it ${when}.`);
    } else {
      options.push(`Your answers pointed toward ${seek}. ${who}’s “${short(a.title)}”, made ${when}, is our match for it.`);
    }
  }
  if (word) options.push(`You wrote “${word}”. The same word appears in this work’s title or in MoMA’s notes on it.`);
  if (style && !options.length) options.push(`Your answers leaned toward ${STYLE_PHRASE[style]}. ${who} built this ${kind} out of them ${when}.`);
  if (!options.length) options.push(`Nothing in your answers asked for this one. It is a ${kind} by ${who}, made ${when}, picked to take you somewhere you didn’t choose.`);
  return options[index % options.length];
}

/** Dotted-line link between consecutive stops (interpretation). */
export function templateLink(prev: Artwork, next: Artwork): string {
  const theme = next.tags.themes.find((t) => prev.tags.themes.includes(t));
  if (theme) return `Both can be read as being about ${THEME_PHRASE[theme] ?? theme}.`;
  const mat = next.tags.materials.find((m) => prev.tags.materials.includes(m));
  if (mat) return `Both are made with ${mat}.`;
  if (prev.shapeStyle === next.shapeStyle) return `Both lean toward ${STYLE_PHRASE[next.shapeStyle]}.`;
  return `A jump from ${prev.classification.toLowerCase()} to ${next.classification.toLowerCase()}.`;
}

export function toStops(works: Artwork[], reasons: Map<string, string>, links: Map<string, string>, match: Map<string, number>): RouteStop[] {
  return works.map((a, i) => {
    const prev = works[i - 1];
    return {
      artworkId: a.id,
      personalReason: reasons.get(a.id) ?? '',
      personalLink: prev ? links.get(a.id) ?? templateLink(prev, a) : undefined,
      connectionId: prev ? findConnection(prev.id, a.id)?.id ?? null : null,
      status: 'upcoming',
      matchStrength: match.get(a.id) ?? 0.5,
    };
  });
}

function floorsText(works: Artwork[]) {
  const floors = [...new Set(works.map((w) => w.floor).filter((f) => f != null))];
  return floors.length === 1 ? ` on floor ${floors[0]}` : floors.length === 2 ? ` on floors ${floors[0]} and ${floors[1]}` : '';
}

export function fallbackRoute(scored: Scored[], p: Profile, n = DEFAULT_STOPS): { stops: RouteStop[]; intro: string } {
  const picked = selectDiverse(scored, n);
  const works = walkingOrder(picked.map((s) => s.artwork));
  const order = new Map(works.map((a, i) => [a.id, i]));
  const used = new Map<string, number>();
  const reasons = new Map([...picked].sort((x, y) => (order.get(x.artwork.id) ?? 0) - (order.get(y.artwork.id) ?? 0)).map((s) => [s.artwork.id, templateReason(s, p, order.get(s.artwork.id) ?? 0, used)]));
  const match = new Map(picked.map((s) => [s.artwork.id, s.match]));
  return {
    stops: toStops(works, reasons, new Map(), match),
    intro: `${works.length} works${floorsText(works)}, in gallery order. Solid lines are documented links; dotted lines are our reading of your answers.`,
  };
}
