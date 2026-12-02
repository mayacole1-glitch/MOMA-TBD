import artworksJson from '../data/artworks.json';
import connectionsJson from '../data/connections.json';
import type { Artwork, Connection } from './types';

export const artworks = artworksJson as Artwork[];
export const connections = connectionsJson as Connection[];

const byId = new Map(artworks.map((a) => [a.id, a]));
export const getArtwork = (id: string) => byId.get(id);

/** Documented connection between two works, in either direction. */
export function findConnection(a: string, b: string): Connection | undefined {
  return connections.find((c) => (c.from === a && c.to === b) || (c.from === b && c.to === a));
}
