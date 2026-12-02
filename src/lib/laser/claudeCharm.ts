import { callClaudeJson, cleanText } from '../claude';
import { factsFor } from '../data';
import { THEME_OPTIONS } from '../route/questions';
import type { Artwork, Session } from '../types';
import { BACKGROUNDS, charmParamsFromRoute, charmCaption, PETAL_SHAPES, type CharmParams } from './charm';
import { MOTIFS, motifFor, type Motif } from './motifs';

/**
 * Claude designs the charm's halftone flower (engraved on a shooting-star
 * keychain) and picks the card-back collage motifs, and writes the caption.
 * Code validates/clamps everything and draws the SVG. Any failure falls back
 * to the rule-based design.
 */
const SYSTEM = `You design the engraving on a small shooting-star keychain for a museum visitor, as the final reveal of their personal route through The Museum of Modern Art. A laser cuts the star and engraves a HALFTONE FLOWER on its face (dots: big in dark areas, small in light ones). The star shape is fixed; you design the flower, so it feels like THEIR route.

Flower parameters:
- petals 4–10 (a natural choice is one per completed work, but follow the route's character)
- petalShape: round (soft, organic works), pointed (sharp, structured works), heart (figures, people, warmth), frilled (woven, layered, playful)
- layers: 1 or 2 (a second inner ring for rich, dense routes)
- center 0.1–0.35: size of the dark centre (bigger = more inward, quieter)
- background: leaves (nature, home), rays (light, city, structure), ripples (water, time, sound), speckle (night, play)
- rotation 0–359, contrast 0.7–1.2 (bolder for strong matches or bold answers), flowerSize 0.8–1.2
- tilt −6 to 6 degrees: a small lean of the whole star, e.g. from their wish word

Also choose, for EVERY completed work, the engraving motif for the card-back collage that best echoes how that work was made or the visual language of its artist/movement. Use your knowledge of the artist and period, but pick only from:
${Object.entries(MOTIFS).map(([k, v]) => `  - ${k}: ${v}`).join('\n')}

caption: 1–2 sentences, at most 40 words, second person, warm, no exclamation marks. Say what the flower is like and why, naming one or two of their works. Phrase connections as interpretation ("we see", "could feel like"). Only state facts given below; never invent history or artist intent; never mention gender.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['petals', 'petalShape', 'layers', 'center', 'background', 'rotation', 'contrast', 'flowerSize', 'tilt', 'motifs', 'caption'],
  properties: {
    petals: { type: 'integer' },
    petalShape: { type: 'string', enum: PETAL_SHAPES },
    layers: { type: 'integer', enum: [1, 2] },
    center: { type: 'number' },
    background: { type: 'string', enum: BACKGROUNDS },
    rotation: { type: 'number' },
    contrast: { type: 'number' },
    flowerSize: { type: 'number' },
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
    caption: { type: 'string' },
  },
} as const;

type ClaudeCharm = Pick<CharmParams, 'petals' | 'petalShape' | 'layers' | 'center' | 'background' | 'rotation' | 'contrast' | 'flowerSize' | 'tilt'> & {
  motifs: { artworkId: string; motif: Motif }[];
  caption: string;
};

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
    `A rule-based design would be: ${baseline.petals} ${baseline.petalShape} petals, ${baseline.layers} layer(s), ${baseline.background} background. You may choose differently.`,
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
      maxTokens: 900,
      timeoutMs: 15000,
    });
    if (!r.caption?.trim()) throw new Error('empty caption');
    const motifs = rulesMotifs(stops, artworks);
    for (const m of r.motifs ?? []) if (completedIds.has(m.artworkId) && m.motif in MOTIFS) motifs[m.artworkId] = m.motif;
    const params: CharmParams = {
      ...baseline,
      petals: Math.round(clamp(r.petals, 4, 10)),
      petalShape: PETAL_SHAPES.includes(r.petalShape) ? r.petalShape : baseline.petalShape,
      layers: r.layers === 2 ? 2 : 1,
      center: clamp(r.center, 0.1, 0.35),
      background: BACKGROUNDS.includes(r.background) ? r.background : baseline.background,
      rotation: ((Math.round(r.rotation) % 360) + 360) % 360,
      contrast: clamp(r.contrast, 0.7, 1.2),
      flowerSize: clamp(r.flowerSize, 0.8, 1.2),
      tilt: clamp(r.tilt, -6, 6),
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
