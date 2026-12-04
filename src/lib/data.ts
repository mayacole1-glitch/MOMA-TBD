import pool from '../data/pool.json';
import reviewedJson from '../data/connections.json';
import type { Artwork, Connection, Exhibition } from './types';

/**
 * Route pool: on-view works from the MoMA API (CC0 metadata, normalized and
 * filtered by us) plus team-curated overrides. Built by scripts/moma/build-pool.mjs.
 */
type CompactArtwork = Omit<Artwork, 'id' | 'momaUrl' | 'department' | 'artist' | 'curated' | 'famous' | 'factCard' | 'description' | 'tags' | 'artists'> &
  Partial<Pick<Artwork, 'artist' | 'curated' | 'famous' | 'factCard' | 'description'>> & {
    tags: Omit<Artwork['tags'], 'colors'> & { colors?: string[] };
    artists: (Omit<Artwork['artists'][number], 'role' | 'bio'> & { bio?: string })[];
  };
/** The pool ships in a compact form (see build-pool.mjs); restore the full shape once on load. */
export const artworks: Artwork[] = (pool.artworks as unknown as CompactArtwork[]).map((c) => ({
  ...c,
  id: `moma-${c.objectID}`,
  momaUrl: `https://www.moma.org/collection/works/${c.objectID}`,
  department: '',
  artist: c.artist ?? (c.artists.map((x) => x.name).join(', ') || 'Unknown'),
  artists: c.artists.map((x) => ({ role: 'Artist', bio: '', ...x })),
  curated: !!c.curated,
  famous: !!c.famous,
  factCard: c.factCard ?? null,
  description: c.description ?? '',
  image: c.image ? (c.image.startsWith('http') ? c.image : `https://www.moma.org/media/${c.image}`) : null,
  acquired: c.acquired ?? null,
  tags: { ...c.tags, colors: c.tags.colors ?? [] },
}));
export const exhibitions = pool.exhibitions as Exhibition[];
export const poolMeta = pool.meta;

/** Human-reviewed connections (src/data/connections.json). These win over derived ones. */
const reviewed = (reviewedJson as Omit<Connection, 'source'>[]).map((c) => ({ ...c, source: 'reviewed' as const }));

/**
 * Demo only: Andy Warhol's Flowers (1964), the work engraved on the keychain in the reveal
 * film, so demo routes can end on it. MoMA's open data does not list it as on view, so it
 * is not in the normal pool; for the demo it is placed with the other Warhols (floor 4,
 * gallery 412). Record from MoMA's open collection dataset (CC0), object 71491.
 */
export const DEMO_WORK: Artwork = {
  ...artworks[0],
  objectID: 71491,
  id: 'moma-71491',
  momaUrl: 'https://www.moma.org/collection/works/71491',
  title: 'Flowers',
  artist: 'Andy Warhol',
  artists: [{ id: 6246, name: 'Andy Warhol', role: 'Artist', bio: 'American, 1928–1987', nationality: 'American', gender: 'male', born: 1928 }],
  date: '1964',
  dateBegin: 1964,
  medium: 'Offset lithograph',
  classification: 'Print',
  floor: 4,
  gallery: '412',
  floorSource: 'curated',
  image: 'https://www.moma.org/media/W1siZiIsIjEyMjcxMiJdLFsicCIsImNvbnZlcnQiLCItcmVzaXplIDEwMjR4MTAyNFx1MDAzZSJdXQ.jpg?sha=221ffcffebb4be16',
  acquired: 1994,
  tags: { themes: ['nature', 'color'], materials: ['ink'], forms: ['flat'], colors: [] },
  shapeStyle: 'organic',
  exhibitionIds: [],
  curated: true,
  famous: false,
  factCard: null,
  description: '',
};

const byId = new Map([...artworks, DEMO_WORK].map((a) => [a.id, a]));
const exById = new Map(exhibitions.map((e) => [e.id, e]));
export const getArtwork = (id: string) => byId.get(id);

/** Collection rehang records ("Painting and Sculpture Changes 2015") are not meaningful links. */
function isMeaningfulExhibition(e: Exhibition) {
  if (/\bchanges\b|rotation|rehang|collection galleries|permanent collection/i.test(e.title)) return false;
  return (e.objectCount ?? 0) <= 400;
}

/**
 * The documented connection between two works, if any, in either direction.
 * 1. a human-reviewed connection, else
 * 2. a shared MoMA exhibition (smallest exhibition first: the most specific link).
 * Both are facts; nothing here is generated.
 */
export function findConnection(a: string, b: string): Connection | undefined {
  const r = reviewed.find((c) => (c.from === a && c.to === b) || (c.from === b && c.to === a));
  if (r) return r;
  const A = byId.get(a), B = byId.get(b);
  if (!A || !B) return undefined;
  const shared = A.exhibitionIds
    .filter((id) => B.exhibitionIds.includes(id))
    .map((id) => exById.get(id))
    .filter((e): e is Exhibition => !!e && isMeaningfulExhibition(e))
    .sort((x, y) => (x.objectCount ?? 1e9) - (y.objectCount ?? 1e9));
  const ex = shared[0];
  if (!ex) return undefined;
  return {
    id: `ex-${ex.id}-${[a, b].sort().join('-')}`,
    from: a,
    to: b,
    type: 'exhibited-together',
    text: `Both works were shown in the MoMA exhibition “${ex.title}”${ex.dates ? ` (${ex.dates})` : ''}.`,
    source: 'moma-data',
  };
}

export function getConnectionById(id: string | null, from: string, to: string): Connection | undefined {
  if (!id) return undefined;
  const c = findConnection(from, to);
  return c && c.id === id ? c : undefined;
}

/** The facts Claude is allowed to use about a work: MoMA metadata + our fact card. */
export function factsFor(a: Artwork): string {
  const parts = [
    `${a.title} by ${a.artist}${a.artists[0]?.bio ? ` (${a.artists[0].bio})` : ''}, ${a.date}.`,
    `${a.classification}; ${a.medium}.`,
  ];
  if (a.description) parts.push(`MoMA description: ${a.description}`);
  if (a.factCard) parts.push(`Fact card: ${a.factCard}`);
  return parts.join(' ');
}

/** Visitor-facing floor text. Only verified floors are stated as fact. */
export function floorLabel(a: Artwork): string {
  if (a.floor == null) return 'Ask a guard where to find it';
  if (a.floorSource === 'verified' || a.floorSource === 'moma-open' || a.floorSource === 'moma-current') return `Floor ${a.floor}${a.gallery ? (/^\d/.test(a.gallery) ? `, gallery ${a.gallery}` : `, ${a.gallery}`) : ''}`;
  return `Likely on floor ${a.floor} (check the gallery map)`;
}
