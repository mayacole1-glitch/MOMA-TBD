import type { Answer } from '../types';

/**
 * The five Tuning In questions. PLACEHOLDERS from the brief — replace the text
 * and options when the final questions arrive. The engine only reads `signals`,
 * so changing wording or adding options needs no engine changes.
 *
 * signals:
 *  - 'themes'  free text / option labels are matched against artwork themes and text
 *  - 'style'   the answer biases the shape style (geometric / organic / textile / figurative)
 *  - 'color'   a color answer (matched to curated artwork colors, and mapped to moods)
 *  - 'image'   a drawing or tracing sent to Claude as an image
 *  - 'wish'    the "a little more ___" word: also drives the charm's ornament/asymmetry
 */
export type Signal = 'themes' | 'style' | 'color' | 'image' | 'wish';

export interface Question {
  id: string;
  prompt: string;
  kind: 'color' | 'text' | 'drawing' | 'choice' | 'trace';
  signals: Signal[];
  options?: { id: string; label: string }[];
  placeholder?: boolean;
}

export const QUESTIONS: Question[] = [
  { id: 'color', prompt: 'Make a color that feels like you right now.', kind: 'color', signals: ['color'], placeholder: true },
  { id: 'wish', prompt: 'I wish everything were a little more ___.', kind: 'text', signals: ['wish', 'style', 'themes'], placeholder: true },
  { id: 'atmosphere', prompt: 'Draw a place where you could lose track of time. What would you call it?', kind: 'drawing', signals: ['image', 'themes'], placeholder: true },
  { id: 'unexpected', prompt: 'What do you see hiding in this image?', kind: 'trace', signals: ['image', 'themes'], placeholder: true },
  {
    id: 'expression',
    prompt: 'If your mood were a pose, a face, or a sound, what would it be?',
    kind: 'choice',
    signals: ['themes', 'style'],
    options: [
      { id: 'stretch', label: 'A big stretch' },
      { id: 'curl', label: 'Curled up' },
      { id: 'grin', label: 'A wide grin' },
      { id: 'hum', label: 'A low hum' },
      { id: 'whistle', label: 'A sharp whistle' },
    ],
    placeholder: true,
  },
];

export const questionById = (id: string) => QUESTIONS.find((q) => q.id === id);

/** Human-readable answer, for prompts and fallbacks. */
export function answerText(a: Answer | undefined): string {
  if (!a || a.skipped) return '';
  return [a.text, a.color?.name].filter(Boolean).join(' ').trim();
}
