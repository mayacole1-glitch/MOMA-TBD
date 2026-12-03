import type { Answer } from '../types';

/**
 * The Tuning In questions (final wording from the team). The engine only reads
 * `signals`, so the designed UI can present these however it likes.
 *
 * signals:
 *  - 'themes'  free text / option labels are matched against artwork themes and text
 *  - 'style'   the answer biases the shape style (geometric / organic / textile / figurative)
 *  - 'color'   a color answer (matched to curated artwork colors, and mapped to moods)
 *  - 'image'   a drawing, tracing or photo sent to Claude as an image
 *  - 'wish'    the "a little more ___" word: also drives the charm's tilt and ornament
 *  - 'sound'   loudness/pitch features analyzed on the phone
 *  - 'focus'   explicit theme choice (or "open to anything")
 */
export type Signal = 'themes' | 'style' | 'color' | 'image' | 'wish' | 'sound' | 'focus';

export interface Question {
  id: string;
  title: string; // short interaction name
  prompt: string; // visitor-facing
  action: string; // what the visitor does
  kind: 'color' | 'text' | 'drawing' | 'trace' | 'express' | 'themes';
  signals: Signal[];
  options?: { id: string; label: string }[];
  /** Only "Express yourself" can be skipped; every other question needs an answer. */
  skippable?: boolean;
}

/**
 * The seven threads a visitor can follow (design: "let one star guide you").
 * `tags` are the artwork theme tags each thread pulls toward.
 */
export const THEME_OPTIONS = [
  { id: 'memory', label: 'Memory', tags: ['time', 'night'], x: 30, y: 38 },
  { id: 'material', label: 'Material', tags: ['everyday', 'color'], x: 120, y: 18 },
  { id: 'identity', label: 'Identity', tags: ['portrait', 'body'], x: 220, y: 48 },
  { id: 'ritual', label: 'Ritual', tags: ['home', 'music', 'play'], x: 300, y: 28 },
  { id: 'movement', label: 'Movement', tags: ['body', 'machine', 'water'], x: 60, y: 132 },
  { id: 'technology', label: 'Technology', tags: ['machine', 'geometry'], x: 170, y: 154 },
  { id: 'place', label: 'Place', tags: ['city', 'nature', 'home'], x: 280, y: 120 },
];

export const OPEN_TO_ANYTHING = 'open';

/** The fixed answers for "What do you see hiding in this image?" */
export const FIND_OPTIONS = [
  { id: 'face', label: 'a face' },
  { id: 'city', label: 'a city at night' },
  { id: 'animal', label: 'an animal, asleep' },
  { id: 'shapes', label: 'I just like the shapes' },
];

export const QUESTIONS: Question[] = [
  { id: 'color', title: 'Choose a color', prompt: 'Choose a color that feels like you right now.', action: 'Set the hue and brightness; optionally name the color.', kind: 'color', signals: ['color'] },
  { id: 'wish', title: 'Wish word', prompt: 'I wish everything were a little more…', action: 'Type one word, or pick a suggestion.', kind: 'text', signals: ['wish', 'style', 'themes'] },
  { id: 'atmosphere', title: 'Drawing', prompt: 'Draw the first thing that comes to mind.', action: 'Draw with a finger.', kind: 'drawing', signals: ['image', 'themes'] },
  { id: 'unexpected', title: 'What do you see', prompt: 'What do you see hiding in this image?', action: 'Turn the star field and pick what you see.', kind: 'trace', signals: ['themes', 'style'], options: FIND_OPTIONS },
  { id: 'expression', title: 'Face or sound', prompt: 'If your mood were a face or a sound…', action: 'Take a selfie, record a sound, or skip.', kind: 'express', signals: ['image', 'sound', 'themes', 'style'], skippable: true },
  { id: 'focus', title: 'Choose a thread', prompt: 'Open to anything, or follow one thread?', action: 'Stay open, or let one star guide you.', kind: 'themes', signals: ['focus'], options: [{ id: OPEN_TO_ANYTHING, label: 'Open to anything' }, ...THEME_OPTIONS] },
];

export const questionById = (id: string) => QUESTIONS.find((q) => q.id === id);

/** Human-readable answer, for prompts and fallbacks. */
export function answerText(a: Answer | undefined): string {
  if (!a || a.skipped) return '';
  const parts = [a.text, a.color?.name];
  if (a.themes?.length) parts.push(a.themes.map((t) => THEME_OPTIONS.find((o) => o.id === t)?.label ?? t).join(', '));
  if (a.choice === OPEN_TO_ANYTHING) parts.push('Open to anything');
  return parts.filter(Boolean).join(' ').trim();
}
