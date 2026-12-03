import { callClaudeJson, cleanText } from '../claude';
import { factsFor } from '../data';
import { THEME_OPTIONS } from '../route/questions';
import type { Artwork, Session } from '../types';
import { charmParamsFromRoute, charmCaption, type CharmParams } from './charm';
import { MOTIFS, motifFor, type Motif } from './motifs';

/**
 * At the blind-box reveal, Claude writes the keychain caption, picks the
 * card-back collage motif for each completed work, and sets the star's small
 * tilt. (The star's front is the team's flower image, the same for everyone.)
 * Code validates everything and draws the SVG; any failure falls back to rules.
 */
const SYSTEM = `A museum visitor has finished their personal route through The Museum of Modern Art and is opening a blind box. Inside is a metal shooting-star keychain: the front is engraved with a halftone flower (the same for every visitor), the back with the visitor's own constellation of the works they visited. They also get a card whose back is a collage engraving of three of their works.

1. collage: the card back is a collage of exactly THREE of their completed works. Choose the three that, together, best tell this visitor's story (their answers, and a variety of looks and media). For each, choose the collage engraving motif that best echoes how that work was made or the visual language of its artist/movement. Use your knowledge of the artist and period, but pick only from:
${Object.entries(MOTIFS).map(([k, v]) => `  - ${k}: ${v}`).join('\n')}

2. tilt: −6 to 6 degrees, a small lean of the star that suits their answers (e.g. their wish word).

3. caption: 1–2 sentences, at most 40 words, second person, warm, no exclamation marks. Tie the shooting star and its constellation to their route, naming one or two of their works. Phrase connections as interpretation ("we see", "could feel like"). Only state facts given below; never invent history or artist intent; never mention gender.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['tilt', 'collage', 'caption'],
  properties: {
    tilt: { type: 'number' },
    collage: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['artworkId', 'motif'],
        properties: { artworkId: { type: 'string' }, motif: { type: 'string', enum: Object.keys(MOTIFS) } },
      },
    },
    caption: { type: 'string' },
  },
} as const;

interface ClaudeCharm {
  tilt: number;
  collage: { artworkId: string; motif: Motif }[];
  caption: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

export interface CharmDesign {
  params: CharmParams;
  caption: string;
  source: 'claude' | 'fallback';
  basedOn: string; // which completed stops it was designed from
  motifs: Record<string, Motif>; // artworkId → collage motif (the three collage works)
  collageIds: string[]; // the three works on the card-back collage
  error?: string;
}

export const COLLAGE_SIZE = 3;

/** The collage works: Claude's picks if valid, topped up with the strongest matches. */
export function pickCollage(stops: Session['route'] & object, picks: string[] = []): string[] {
  const done = stops.filter((s) => s.status === 'completed');
  const ok = new Set(done.map((s) => s.artworkId));
  const out: string[] = [];
  for (const id of picks) if (ok.has(id) && !out.includes(id) && out.length < COLLAGE_SIZE) out.push(id);
  const byMatch = [...done].sort((a, b) => (b.matchStrength ?? 0.6) - (a.matchStrength ?? 0.6));
  for (const s of byMatch) if (out.length < COLLAGE_SIZE && !out.includes(s.artworkId)) out.push(s.artworkId);
  return out;
}

function rulesMotifs(stops: Session['route'] & object, artworks: Map<string, Artwork>): Record<string, Motif> {
  const out: Record<string, Motif> = {};
  for (const s of stops) {
    const a = artworks.get(s.artworkId);
    if (a && s.status !== 'upcoming') out[s.artworkId] = motifFor(a);
  }
  return out;
}

const onlyThese = (m: Record<string, Motif>, ids: string[]) => Object.fromEntries(ids.filter((id) => m[id]).map((id) => [id, m[id]]));

export const charmKey = (s: Session) =>
  (s.route ?? []).map((r) => `${r.artworkId}:${r.status}`).join('|') + `|${s.sharedStops.length}|v4`;

function request(session: Session, artworks: Map<string, Artwork>): string {
  const stops = session.route ?? [];
  const done = stops.filter((s) => s.status === 'completed');
  const lines = done.map((s) => {
    const a = artworks.get(s.artworkId)!;
    return `- id=${a.id} | style=${a.shapeStyle} | themes=${a.tags.themes.join(',') || '-'} | forms=${a.tags.forms.join(',') || '-'} | materials=${a.tags.materials.join(',') || '-'} | default motif=${motifFor(a)} | match=${s.matchStrength ?? '?'}\n  facts: ${factsFor(a).slice(0, 300)}`;
  });
  const c = session.calibration;
  const focus = c.focus?.choice === 'open' ? 'open to anything' : (c.focus?.themes ?? []).map((t) => THEME_OPTIONS.find((o) => o.id === t)?.label ?? t).join(', ');
  return [
    'VISITOR',
    `- color: ${c.color?.color ? `${c.color.color.name || 'unnamed'} ${c.color.color.hex}` : 'skipped'}`,
    `- "I wish everything were a little more ___": ${c.wish?.text || 'skipped'}`,
    `- drew: ${c.atmosphere?.text || (c.atmosphere?.image ? 'a drawing (no caption)' : 'skipped')}`,
    `- saw hiding in the abstract image: ${c.unexpected?.text || 'skipped'}`,
    `- mood selfie: ${c.expression?.skipped || !c.expression ? 'skipped' : c.expression.text || 'taken (photo not shared here)'}`,
    `- theme: ${focus || 'skipped'}`,
    `- skipped stops: ${stops.filter((s) => s.status === 'skipped').length}; shared stops with other visitors: ${session.sharedStops.length}`,
    '',
    `COMPLETED WORKS (${done.length})`,
    ...lines,
    '',
    '',
  ].join('\n');
}

export async function designCharm(session: Session, artworks: Map<string, Artwork>): Promise<CharmDesign> {
  const stops = session.route ?? [];
  const wish = session.calibration.wish?.text ?? null;
  const themes = session.calibration.focus?.themes ?? [];
  const baseline = charmParamsFromRoute(stops, artworks, { wish, seed: session.cardId, themes });
  const basedOn = charmKey(session);
  const completedIds = new Set(stops.filter((s) => s.status === 'completed').map((s) => s.artworkId));
  try {
    const r = await callClaudeJson<ClaudeCharm>({
      system: SYSTEM,
      content: [{ type: 'text', text: request(session, artworks) }],
      schema: SCHEMA,
      maxTokens: 900,
      timeoutMs: 15000,
    });
    if (!r.caption?.trim()) throw new Error('empty caption');
    const collageIds = pickCollage(stops, (r.collage ?? []).map((m) => m.artworkId));
    const motifs = onlyThese(rulesMotifs(stops, artworks), collageIds);
    for (const m of r.collage ?? []) if (completedIds.has(m.artworkId) && collageIds.includes(m.artworkId) && m.motif in MOTIFS) motifs[m.artworkId] = m.motif;
    const params: CharmParams = { ...baseline, tilt: clamp(r.tilt, -6, 6) };
    return { params, caption: cleanText(r.caption), source: 'claude', basedOn, motifs, collageIds };
  } catch (e) {
    return {
      params: baseline,
      caption: charmCaption(baseline, artworks, stops, wish),
      source: 'fallback',
      basedOn,
      motifs: onlyThese(rulesMotifs(stops, artworks), pickCollage(stops)),
      collageIds: pickCollage(stops),
      error: String(e),
    };
  }
}
