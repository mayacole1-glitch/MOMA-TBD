import type { CalibrationAnswers, ShapeStyle } from '../types';
import { STYLE_WORDS, THEME_WORDS, colorThemes, stem, words } from './lexicon';
import { QUESTIONS, answerText } from './questions';

/** What the deterministic engine knows about a visitor. */
export interface Profile {
  themes: Record<string, number>;
  styles: Record<ShapeStyle, number>;
  keywords: string[]; // stems of the visitor's own words, matched against artwork text
  color: string | null;
  wish: string | null;
  images: string[]; // PNG data URLs
  answered: number;
}

export function buildProfile(answers: CalibrationAnswers): Profile {
  const p: Profile = {
    themes: {},
    styles: { geometric: 0, organic: 0, textile: 0, figurative: 0 },
    keywords: [],
    color: null,
    wish: null,
    images: [],
    answered: 0,
  };
  const bump = (theme: string, w: number) => (p.themes[theme] = (p.themes[theme] ?? 0) + w);

  for (const q of QUESTIONS) {
    const a = answers[q.id];
    if (!a || a.skipped) continue;
    p.answered++;
    const text = answerText(a);
    const ws = words(text);
    const stems = new Set(ws.map(stem));
    const has = (list: string[]) => list.some((w) => (w.includes(' ') ? text.toLowerCase().includes(w) : stems.has(stem(w))));

    if (q.signals.includes('themes') || q.signals.includes('wish')) {
      for (const [theme, list] of Object.entries(THEME_WORDS)) if (has(list)) bump(theme, q.signals.includes('wish') ? 2 : 1);
      p.keywords.push(...stems);
    }
    if (q.signals.includes('style')) {
      for (const [style, list] of Object.entries(STYLE_WORDS) as [ShapeStyle, string[]][]) {
        if (has(list) || (a.choice && list.includes(a.choice))) p.styles[style] += 1;
      }
    }
    if (q.signals.includes('wish') && text) p.wish = text.slice(0, 40);
    if (q.signals.includes('color') && a.color) {
      p.color = a.color.hex;
      colorThemes(a.color.hex).forEach((t) => bump(t, 1));
      words(a.color.name).forEach((w) => p.keywords.push(stem(w)));
    }
    if (q.signals.includes('image') && a.image) p.images.push(a.image);
  }
  p.keywords = [...new Set(p.keywords)];
  return p;
}
