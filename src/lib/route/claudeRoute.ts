import { callClaudeJson, imageBlock, type ContentBlock } from '../claude';
import { factsFor, findConnection, getArtwork } from '../data';
import type { Artwork, CalibrationAnswers } from '../types';
import { MAX_STOPS, MIN_STOPS } from './fallback';
import { isWalkingOrder, walkingOrder } from './order';
import { templateLink } from './fallback';
import type { Profile } from './profile';
import { QUESTIONS, answerText } from './questions';
import type { Scored } from './score';

export const ROUTE_SYSTEM = `You design a personal route ("constellation") through The Museum of Modern Art for one visitor, based on their answers to a short creative warm-up called Tuning In.

Rules:
- Choose ${MIN_STOPS}–${MAX_STOPS} works (aim for 8) only from the CANDIDATES list, by id.
- At most one work marked famous. Prefer a diverse range of artists (aim for a balance of genders and nationalities), eras, and kinds of work (painting, photography, design, sculpture…). Never mention an artist's gender in the text.
- All candidates are on one floor or two neighbouring floors; the app puts your picks in walking order (floor, then gallery), so write each personalLink assuming that order: highest floor first, then by gallery.
- Where you can, place works with a DOCUMENTED LINK next to each other.
- Never say two works were exhibited, shown, or installed together unless that exact pair appears in DOCUMENTED LINKS.
- personalReason (one sentence, at most 25 words, second person) links the work to what this visitor said, drew, or expressed. If they sent a photo of their face or pose, refer only to the mood or gesture ("your stretched-out pose"), never to their appearance, age, gender, ethnicity, or identity. Make it a real connection: name the specific answer (quote their word, their color, what they saw, the thread they chose) and tie it to something specific and true about this work from its facts (its title, date, material, or what its title says it shows). Never write vague filler such as "a stop for the part of you that…", "at least as we read it", "this could feel like…" or "resonates with".
- personalLink (at most 15 words) connects each work to the previous stop as interpretation. Empty string for the first stop.
- Never mention floors, galleries, rooms, or where works are in the building; the app shows locations itself.
- FACTS: you may only state facts given in a candidate's facts. Never invent artist intent, biography, dates, techniques, history, or what a work depicts beyond its title and description. If unsure, talk about the visitor's answer instead.
- Warm, curious, concise. No exclamation marks. No art-jargon.
- intro: one sentence (at most 25 words) introducing the thread you found in their answers.
- persona: a poetic title for this visitor in the form "The <Role> of <Things>" (3 to 5 words, e.g. "The Cartographer of Echoes"), drawn from their answers. Never about their appearance.`;

export const ROUTE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intro', 'persona', 'stops'],
  properties: {
    intro: { type: 'string' },
    persona: { type: 'string' },
    stops: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['artworkId', 'personalReason', 'personalLink'],
        properties: {
          artworkId: { type: 'string' },
          personalReason: { type: 'string' },
          personalLink: { type: 'string' },
        },
      },
    },
  },
} as const;

export interface ClaudeRoute {
  intro: string;
  persona?: string;
  stops: { artworkId: string; personalReason: string; personalLink: string }[];
}

export const CANDIDATE_COUNT = 30;

/** Route building is a one-time moment with a loading screen, so it gets longer than other calls. */
export const ROUTE_TIMEOUT_MS = 15000;

/**
 * Top matches plus a few wild cards, so Claude can surprise without scanning the
 * whole pool. The list is balanced so no gender or nationality dominates it and
 * every artist appears once.
 */
export function pickCandidates(scored: Scored[]): Scored[] {
  const out: Scored[] = [];
  const artists = new Set<number>();
  const perGender = new Map<string, number>();
  const perNation = new Map<string, number>();
  const main = CANDIDATE_COUNT - 6;
  for (const s of scored) {
    if (out.length >= main) break;
    const a = s.artwork, g = a.artists[0]?.gender, nat = a.artists[0]?.nationality;
    if (a.artists.some((p) => artists.has(p.id))) continue;
    if (g && (perGender.get(g) ?? 0) >= Math.ceil(main * 0.55)) continue;
    if (nat && (perNation.get(nat) ?? 0) >= Math.ceil(main * 0.35)) continue;
    out.push(s);
    a.artists.forEach((p) => artists.add(p.id));
    if (g) perGender.set(g, (perGender.get(g) ?? 0) + 1);
    if (nat) perNation.set(nat, (perNation.get(nat) ?? 0) + 1);
  }
  // Wild cards: spread through the rest of the ranking.
  const rest = scored.filter((s) => !out.includes(s) && !s.artwork.artists.some((p) => artists.has(p.id)));
  const step = Math.max(1, Math.floor(rest.length / 6));
  return [...out, ...rest.filter((_, i) => i % step === 0).slice(0, 6)];
}

export function buildRouteRequest(answers: CalibrationAnswers, profile: Profile, candidates: Scored[]): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const lines = ['VISITOR ANSWERS'];
  for (const q of QUESTIONS) {
    const a = answers[q.id];
    const t = !a || a.skipped ? '(skipped)' : answerText(a) || (a.image ? (a.mode === 'selfie' ? '(selfie attached)' : '(drawing attached)') : '(no text)');
    const shown = q.id === 'unexpected' && a?.artworkId ? getArtwork(a.artworkId) : undefined;
    const art = q.id === 'unexpected' && a && !a.skipped
      ? ` [they were shown ${shown ? `“${shown.title}” by ${shown.artist}, without being told what it was` : 'an abstract field of stars'}${a.rotation ? `, turned ${a.rotation % 360}°` : ''}; this is what they saw in it. Do not put that work on their route]`
      : '';
    lines.push(`- ${q.prompt} → ${t}${a?.color ? ` [${a.color.hex}]` : ''}${art}`);
  }
  blocks.push({ type: 'text', text: lines.join('\n') });
  for (const img of profile.images) {
    const b = imageBlock(img.dataUrl);
    if (!b) continue;
    const q = QUESTIONS.find((x) => x.id === img.questionId);
    const mode = answers[img.questionId]?.mode;
    const what = mode === 'selfie' || mode === 'face'
      ? 'a selfie showing their mood. Read only the mood and energy (calm, playful, tired, excited…). Never describe, identify or guess anything about the person themselves (age, gender, ethnicity, appearance), and never mention the photo in your text'
      : mode ? `their ${mode}` : 'their drawing';
    blocks.push({ type: 'text', text: `Image for “${q?.title ?? img.questionId}”: ${what}.` }, b);
  }
  const sound = Object.values(answers).find((a) => a.sound)?.sound;
  if (sound) blocks.push({ type: 'text', text: `Their mood as a sound (analyzed on the phone): ${sound.duration.toFixed(1)} s, loudness ${sound.loudness.toFixed(2)}, pitch ${sound.pitch}, variation ${sound.variation.toFixed(2)}.` });
  if (profile.open) blocks.push({ type: 'text', text: 'They said they are open to anything: be adventurous and include at least two surprising picks.' });
  if (profile.focus.length) blocks.push({ type: 'text', text: `They chose to follow these themes: ${profile.focus.join(', ')}. Most stops should connect to them.` });

  const cand = candidates.map(({ artwork: a, match }) =>
    `- id=${a.id} | floor=${a.floor ?? '?'}${a.gallery ? ` gallery=${a.gallery}` : ''}${a.famous ? ' | famous' : ''} | style=${a.shapeStyle} | themes=${a.tags.themes.join(',') || '-'} | artist=${a.artists[0]?.nationality ?? '?'}, ${a.artists[0]?.gender ?? '?'} | match=${match}\n  facts: ${factsFor(a).slice(0, 420)}`,
  );
  const links: string[] = [];
  for (let i = 0; i < candidates.length; i++)
    for (let j = i + 1; j < candidates.length; j++) {
      const c = findConnection(candidates[i].artwork.id, candidates[j].artwork.id);
      if (c) links.push(`- ${candidates[i].artwork.id} ~ ${candidates[j].artwork.id}: ${c.text}`);
    }
  blocks.push({
    type: 'text',
    text: `CANDIDATES (${candidates.length})\n${cand.join('\n')}\n\nDOCUMENTED LINKS between candidates\n${links.join('\n') || '(none)'}`,
  });
  return blocks;
}

const EXHIBIT_CLAIM = /\b(exhibit|exhibition|shown|show|installation|installed|displayed|hung|gallery)\b/i;

/**
 * Check Claude's route against the rules, repairing what code can fix:
 *  - extra famous works are dropped (if at least MIN_STOPS remain)
 *  - stops are put back into walking order (their dotted links are redrawn)
 *  - dotted links that claim an undocumented exhibition are replaced
 * Returns the repaired route, or a problem string (the caller falls back).
 */
export function repairRoute(r: ClaudeRoute, candidates: Scored[]): ClaudeRoute | string {
  const ids = new Map(candidates.map((c) => [c.artwork.id, c.artwork]));
  if (!r || !Array.isArray(r.stops)) return 'no stops';
  const seen = new Set<string>();
  let stops = r.stops.filter((s) => {
    if (!ids.has(s.artworkId) || seen.has(s.artworkId) || !s.personalReason?.trim()) return false;
    seen.add(s.artworkId);
    return true;
  });
  // At most one famous work: keep the first.
  let famous = 0;
  stops = stops.filter((s) => !ids.get(s.artworkId)!.famous || famous++ === 0);
  // One work per artist.
  const artists = new Set<number>();
  stops = stops.filter((s) => {
    const a = ids.get(s.artworkId)!;
    if (a.artists.some((p) => artists.has(p.id))) return false;
    a.artists.forEach((p) => artists.add(p.id));
    return true;
  });
  if (stops.length < MIN_STOPS) return `only ${stops.length} valid stops`;
  if (stops.length > MAX_STOPS) stops = stops.slice(0, MAX_STOPS);

  // Walking order; links written for a different neighbour are redrawn.
  const works = stops.map((s) => ids.get(s.artworkId)!);
  let ordered = stops;
  if (!isWalkingOrder(works)) {
    const order = walkingOrder(works).map((a) => a.id);
    ordered = order.map((id) => stops.find((s) => s.artworkId === id)!);
  }
  const fixed = ordered.map((s, i) => {
    const prev = ordered[i - 1];
    if (!prev) return { ...s, personalLink: '' };
    const prevWork = ids.get(prev.artworkId)!, work = ids.get(s.artworkId)!;
    const wasNeighbour = stops.indexOf(s) - stops.indexOf(prev) === 1;
    const claimsExhibit = EXHIBIT_CLAIM.test(s.personalLink ?? '') && !findConnection(prev.artworkId, s.artworkId);
    return { ...s, personalLink: !wasNeighbour || claimsExhibit || !s.personalLink ? templateLink(prevWork, work) : s.personalLink };
  });
  return { intro: r.intro, persona: r.persona, stops: fixed };
}

/** Strict check (used in tests): null if the route already follows every rule. */
export function validateRoute(r: ClaudeRoute, candidates: Scored[]): string | null {
  const ids = new Map(candidates.map((c) => [c.artwork.id, c.artwork]));
  if (!r || !Array.isArray(r.stops)) return 'no stops';
  if (r.stops.length < MIN_STOPS || r.stops.length > MAX_STOPS) return `bad length ${r.stops.length}`;
  const works = r.stops.map((s) => ids.get(s.artworkId));
  if (works.some((a) => !a)) return 'unknown id';
  if (new Set(r.stops.map((s) => s.artworkId)).size !== r.stops.length) return 'duplicate';
  if (works.filter((a) => a!.famous).length > 1) return 'more than one famous work';
  if (!isWalkingOrder(works as Artwork[])) return 'not in floor order';
  return null;
}

export async function claudeRoute(answers: CalibrationAnswers, profile: Profile, candidates: Scored[]): Promise<ClaudeRoute> {
  const result = await callClaudeJson<ClaudeRoute>({
    system: ROUTE_SYSTEM,
    content: buildRouteRequest(answers, profile, candidates),
    schema: ROUTE_SCHEMA,
    timeoutMs: ROUTE_TIMEOUT_MS,
  });
  const repaired = repairRoute(result, candidates);
  if (typeof repaired === 'string') throw new Error(`Invalid route from Claude: ${repaired}`);
  return repaired;
}
