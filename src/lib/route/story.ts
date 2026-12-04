import { callClaudeJson, cleanText } from '../claude';
import { exhibitions, getArtwork } from '../data';
import type { Artwork, Session, StopStory, ThreadTheme } from '../types';
import { answerText, QUESTIONS } from './questions';

/**
 * The station story: what the work is and how it came to be ("the story behind it"),
 * and a thread to the next stop through one of four themes. Written by Claude when
 * the visitor opens the station (so building the route stays fast), saved on the card,
 * and replaced by a facts-only fallback when Claude isn't available.
 */
export const THREAD_THEMES: ThreadTheme[] = ['memory', 'place', 'identity', 'movement'];

const exById = new Map(exhibitions.map((e) => [e.id, e]));

/** Everything we know about a work from MoMA's records (and our fact card). */
export function storyFacts(a: Artwork): string {
  const ex = a.exhibitionIds.map((id) => exById.get(id)).filter(Boolean)
    .filter((e) => !/\bchanges\b|rotation|rehang|collection galleries/i.test(e!.title))
    .slice(0, 6).map((e) => `${e!.title} (${e!.dates})`);
  const lines = [
    `Title: ${a.title}`,
    `Artist: ${a.artist}${a.artists[0]?.bio ? ` (${a.artists[0].bio})` : ''}`,
    `Date: ${a.date}`,
    `Medium: ${a.medium}`,
    `Classification: ${a.classification}`,
  ];
  if (a.acquired) lines.push(`Acquired by MoMA: ${a.acquired}`);
  if (ex.length) lines.push(`Shown in MoMA exhibitions: ${ex.join('; ')}`);
  if (a.description && a.description.length > 60) lines.push(`MoMA catalog note: ${a.description}`);
  if (a.factCard) lines.push(`Fact card (verified by the team): ${a.factCard}`);
  return lines.join('\n');
}

const SYSTEM = `You write short museum station texts for one visitor at MoMA. Return JSON only.

story: "The story behind it", 2–3 sentences, at most 60 words. How and when the work was made, what the artist was doing or after, and what makes it matter. Plain, warm language for a general visitor.
- Specific facts (dates, places, people, materials, exhibitions, acquisition) must come from FACTS. You may add general, well-established context about the artist or the movement, but leave out anything you are not certain of. Never invent quotes, owners, prices or anecdotes.
- Do not mention the visitor here.

thread: how this work connects to the NEXT work on their route, through exactly one theme: memory, place, identity or movement. Pick the theme that genuinely links the two works.
- text: one sentence, at most 28 words. Name the next work by title and say what actually links the two, using FACTS: a shared material, decade, place, subject named in the titles, or a clear contrast between them. No vague filler ("hold on to what this makes you remember", "see what it brings back").
- Never claim the two works were exhibited together or made in response to each other unless FACTS say so.
If there is no next work, return thread with theme "memory" and an empty text.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['story', 'thread'],
  properties: {
    story: { type: 'string' },
    thread: {
      type: 'object', additionalProperties: false, required: ['theme', 'text'],
      properties: { theme: { type: 'string', enum: THREAD_THEMES }, text: { type: 'string' } },
    },
  },
};

// ---------------------------------------------------------------- fallback (facts only)

const THEME_WORDS: Record<ThreadTheme, RegExp> = {
  identity: /portrait|self|face|head|woman|man|girl|boy|mother|figure|identity|mask/i,
  place: /city|street|landscape|house|building|room|garden|harbor|paris|new york|map|architecture|view/i,
  movement: /dance|motion|machine|car|train|airplane|wave|run|speed|body|bather|swirl|film|video/i,
  memory: /memory|time|history|souvenir|photograph|archive|childhood|box|still life|night|dream/i,
};

export function fallbackTheme(a: Artwork, b: Artwork): ThreadTheme {
  const text = (w: Artwork) => `${w.title} ${w.medium} ${w.classification} ${w.tags.themes.join(' ')} ${w.shapeStyle}`;
  let best: ThreadTheme = 'memory', bestScore = -1;
  for (const t of THREAD_THEMES) {
    const score = (THEME_WORDS[t].test(text(a)) ? 1 : 0) + (THEME_WORDS[t].test(text(b)) ? 1 : 0);
    if (score > bestScore) { best = t; bestScore = score; }
  }
  return best;
}

const short = (t: string, n = 56) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const year = (a: Artwork) => a.dateBegin || +(a.date.match(/\d{4}/)?.[0] ?? 0);

/** How this work leads to the next one: a fact the two share (or a plain contrast), never a mood. */
export function fallbackThreadLine(a: Artwork, n: Artwork): string {
  const next = `“${short(n.title)}”`;
  const ya = year(a), yn = year(n);
  const mat = n.tags.materials.find((m) => a.tags.materials.includes(m));
  if (a.artists[0] && n.artists[0] && a.artists[0].id === n.artists[0].id) return `Your next work, ${next}, is by the same artist. See what stayed and what changed.`;
  if (mat) return `Your next work, ${next}, is also made with ${mat}. Compare what each artist does with it.`;
  if (ya && yn && Math.floor(ya / 10) === Math.floor(yn / 10)) return `Your next work, ${next}, comes from the same decade, the ${Math.floor(yn / 10) * 10}s. Look for what the two share.`;
  if (a.classification && a.classification === n.classification) return `Next is another ${a.classification.toLowerCase()}, ${next}, made ${ya && yn ? `${Math.abs(yn - ya)} years ${yn > ya ? 'later' : 'earlier'}` : 'at another time'}.`;
  if (ya && yn && ya !== yn) return `From ${a.classification.toLowerCase() || 'this work'} to ${n.classification.toLowerCase() || 'another kind of work'}: your next stop, ${next}, was made ${Math.abs(yn - ya)} years ${yn > ya ? 'later' : 'earlier'}.`;
  return `Your next work is ${next}, a ${n.classification.toLowerCase() || 'work'} by ${n.artist.split(',')[0]}.`;
}

export function fallbackStory(a: Artwork, next?: Artwork): StopStory {
  const bio = a.artists[0]?.bio ? ` (${a.artists[0].bio})` : '';
  const what = a.classification ? a.classification.toLowerCase() : 'work';
  const parts = [`${a.artist}${bio} made this ${what} in ${a.date}, using ${a.medium.charAt(0).toLowerCase()}${a.medium.slice(1).replace(/\.$/, '')}.`];
  if (a.acquired) parts.push(`It has been part of MoMA's collection since ${a.acquired}.`);
  const shows = a.exhibitionIds.map((id) => exById.get(id)).filter((e) => e && !/\bchanges\b|rotation|rehang|collection galleries/i.test(e.title));
  if (shows.length) parts.push(`MoMA has shown it in ${shows.length === 1 ? 'the exhibition' : `${shows.length} exhibitions, including`} ${shows[0]!.title}.`);
  const theme = next ? fallbackTheme(a, next) : null;
  return {
    story: parts.join(' '),
    thread: next && theme ? { theme, text: fallbackThreadLine(a, next) } : null,
    source: 'fallback',
  };
}

// ---------------------------------------------------------------- Claude

export async function writeStory(session: Session, artworkId: string): Promise<StopStory> {
  const route = session.route ?? [];
  const i = route.findIndex((s) => s.artworkId === artworkId);
  const art = getArtwork(artworkId)!;
  const nextStop = route.slice(i + 1).find((s) => s.status !== 'skipped');
  const next = nextStop ? getArtwork(nextStop.artworkId) : undefined;
  try {
    const visitor = QUESTIONS.map((q) => answerText(session.calibration[q.id])).filter(Boolean).join(' · ');
    const r = await callClaudeJson<{ story: string; thread: { theme: ThreadTheme; text: string } }>({
      system: SYSTEM,
      content: [{
        type: 'text',
        text: `FACTS — THIS WORK\n${storyFacts(art)}\n\n${next ? `FACTS — NEXT WORK ON THEIR ROUTE\n${storyFacts(next)}` : 'NEXT WORK: none (this is their last stop)'}\n\nVISITOR'S ANSWERS (for tone only): ${visitor || '—'}`,
      }],
      schema: SCHEMA,
      maxTokens: 500,
      timeoutMs: 12000,
    });
    const story = cleanText(r.story ?? '');
    if (!story) throw new Error('empty story');
    const thread = next && r.thread && THREAD_THEMES.includes(r.thread.theme) && r.thread.text?.trim()
      ? { theme: r.thread.theme, text: cleanText(r.thread.text) }
      : next ? fallbackStory(art, next).thread : null;
    return { story, thread, source: 'claude', nextArtworkId: next?.id };
  } catch {
    return { ...fallbackStory(art, next), nextArtworkId: next?.id };
  }
}

// ---------------------------------------------------------------- "Ask a question"

const ASK_SYSTEM = `A museum visitor at MoMA is standing in front of a work and asks a question about it. Return JSON only.
answer: 1–2 sentences, at most 40 words, plain and warm. Specific facts must come from FACTS; you may add general, well-established knowledge about the artist or the work, but if you are not sure, say so briefly rather than guess. Never invent quotes, owners or anecdotes. If the question is not about the work or art, gently steer back to the work.`;

/** Claude answers a visitor's question about a work, grounded in MoMA's records. */
export async function askAboutWork(artworkId: string, question: string): Promise<{ a: string; source: 'claude' | 'offline' }> {
  const art = getArtwork(artworkId)!;
  try {
    const r = await callClaudeJson<{ answer: string }>({
      system: ASK_SYSTEM,
      content: [{ type: 'text', text: `FACTS\n${storyFacts(art)}\n\nQUESTION: ${question.slice(0, 300)}` }],
      schema: { type: 'object', additionalProperties: false, required: ['answer'], properties: { answer: { type: 'string' } } },
      maxTokens: 300,
      timeoutMs: 20000,
      evenInDemo: true, // the demo's routes are canned, but a visitor's question needs a real answer
    });
    const a = cleanText(r.answer ?? '');
    if (!a) throw new Error('empty');
    return { a, source: 'claude' };
  } catch {
    return { a: 'Claude can’t be reached right now. Ask a gallery educator nearby, or try again in a moment.', source: 'offline' };
  }
}
