import { callClaudeJson, cleanText } from '../claude';
import { factsFor } from '../data';
import { THEME_OPTIONS } from '../route/questions';
import type { Artwork, Session } from '../types';
import { charmParamsFromRoute, charmCaption, type CharmFamily, type CharmParams } from './charm';
import { MOTIFS, motifFor, type Motif } from './motifs';

/**
 * Claude designs the charm: it chooses the family and a few numbers, and writes
 * the caption. Code validates/clamps everything and draws the SVG. Any failure
 * falls back to the deterministic design.
 */
export const FAMILIES: Record<CharmFamily, { looks: string; count: string }> = {
  blob: { looks: 'a smooth pebble or bean, no points', count: 'ignored' },
  flower: { looks: 'round petals meeting in soft dips, like a clover or daisy', count: '4–8 petals' },
  scallop: { looks: 'a round badge with many shallow scallops, like a sunflower or seal', count: '8–16 scallops' },
  sparkle: { looks: 'a twinkle star with curved, concave sides and soft tips', count: '4 or 8 points' },
  star: { looks: 'a chunky star with fat rounded points', count: '5 or 6 points' },
  wave: { looks: 'a tall slab with straight top and bottom and wavy sides', count: '2–4 waves per side' },
  tulip: { looks: 'a U-shaped cup with three soft tips on top, like a tulip', count: 'ignored' },
};
const COUNT_RANGE: Record<CharmFamily, [number, number]> = {
  blob: [5, 5], flower: [4, 8], scallop: [8, 16], sparkle: [4, 8], star: [5, 6], wave: [2, 4], tulip: [5, 5],
};

const SYSTEM = `You design a small metal keychain charm for a museum visitor, as the final reveal of their personal route through The Museum of Modern Art. A laser cuts the outline and engraves a texture on its face.

Choose ONE family:
${Object.entries(FAMILIES).map(([k, v]) => `- ${k}: ${v.looks} (count: ${v.count})`).join('\n')}

Make it feel like THEIR route: let the forms, materials and moods of the works they actually saw lead (sharp, structured works suit stars and sparkles; soft or organic works suit pebbles, waves and flowers; woven or repeated patterns suit scallops; figures and living things suit flowers and tulips), coloured by their answers. Avoid the obvious choice when the route is mixed.
- count: within the family's range.
- depth 0–1: how pronounced the petals/points/waves are (bolder for strong matches or bold answers).
- roundness 0–1: extra softness (all charms are already soft-edged).
- tilt −12 to 12 degrees: a small lean, e.g. from their wish word.
- motifs: for EVERY completed work, choose the engraving motif (for the card-back collage) that best echoes how that work was made or the visual language of its artist/movement. Use your knowledge of the artist and period, but pick only from:
${Object.entries(MOTIFS).map(([k, v]) => `  - ${k}: ${v}`).join('\n')}
- textureFrom: the id of one completed work whose motif is also engraved on the charm (usually the work that best sums up the route).
- caption: 1–2 sentences, at most 40 words, second person, warm, no exclamation marks. Say what the shape is and why, naming one or two of their works. Phrase connections as interpretation ("we see", "could feel like"). Only state facts given below; never invent history or artist intent; never mention gender.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['family', 'count', 'depth', 'roundness', 'tilt', 'motifs', 'textureFrom', 'caption'],
  properties: {
    family: { type: 'string', enum: Object.keys(FAMILIES) },
    count: { type: 'integer' },
    depth: { type: 'number' },
    roundness: { type: 'number' },
    tilt: { type: 'number' },
    motifs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['artworkId', 'motif'],
        properties: { artworkId: { type: 'string' }, motif: { type: 'string', enum: Object.keys(MOTIFS) } },
      },
    },
    textureFrom: { type: 'string' },
    caption: { type: 'string' },
  },
} as const;

interface ClaudeCharm {
  family: CharmFamily;
  count: number;
  depth: number;
  roundness: number;
  tilt: number;
  motifs: { artworkId: string; motif: Motif }[];
  textureFrom: string;
  caption: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

export interface CharmDesign {
  params: CharmParams;
  caption: string;
  source: 'claude' | 'fallback';
  basedOn: string; // which completed stops it was designed from
  motifs: Record<string, Motif>; // artworkId → collage motif
  error?: string;
}

function rulesMotifs(stops: Session['route'] & object, artworks: Map<string, Artwork>): Record<string, Motif> {
  const out: Record<string, Motif> = {};
  for (const s of stops) {
    const a = artworks.get(s.artworkId);
    if (a && s.status !== 'upcoming') out[s.artworkId] = motifFor(a);
  }
  return out;
}

export const charmKey = (s: Session) =>
  (s.route ?? []).map((r) => `${r.artworkId}:${r.status}`).join('|') + `|${s.sharedStops.length}`;

function request(session: Session, artworks: Map<string, Artwork>, baseline: CharmParams): string {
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
    `- mood as pose/face/sound: ${c.expression?.mode ?? 'skipped'}${c.expression?.text ? ` (${c.expression.text})` : ''}`,
    `- theme: ${focus || 'skipped'}`,
    `- skipped stops: ${stops.filter((s) => s.status === 'skipped').length}; shared stops with other visitors: ${session.sharedStops.length}`,
    '',
    `COMPLETED WORKS (${done.length})`,
    ...lines,
    '',
    `A rule-based design would be: ${baseline.family}, count ${baseline.count}. You may choose differently.`,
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
      content: [{ type: 'text', text: request(session, artworks, baseline) }],
      schema: SCHEMA,
      maxTokens: 600,
      timeoutMs: 15000,
    });
    if (!(r.family in FAMILIES)) throw new Error(`unknown family ${r.family}`);
    if (!r.caption?.trim()) throw new Error('empty caption');
    const [lo, hi] = COUNT_RANGE[r.family];
    let count = Math.round(clamp(r.count, lo, hi));
    if (r.family === 'sparkle') count = count >= 6 ? 8 : 4; // only 4- or 8-point sparkles look right
    const motifs = rulesMotifs(stops, artworks);
    for (const m of r.motifs ?? []) if (completedIds.has(m.artworkId) && m.motif in MOTIFS) motifs[m.artworkId] = m.motif;
    const from = completedIds.has(r.textureFrom) ? r.textureFrom : baseline.textureFrom;
    const params: CharmParams = {
      ...baseline,
      family: r.family,
      count,
      depth: clamp(r.depth, 0.3, 1),
      roundness: clamp(r.roundness, 0.2, 1),
      tilt: clamp(r.tilt, -12, 12),
      texture: from ? motifs[from] ?? 'none' : 'none',
      textureFrom: from,
    };
    return { params, caption: cleanText(r.caption), source: 'claude', basedOn, motifs };
  } catch (e) {
    return {
      params: baseline,
      caption: charmCaption(baseline, artworks, stops, wish),
      source: 'fallback',
      basedOn,
      motifs: rulesMotifs(stops, artworks),
      error: String(e),
    };
  }
}
