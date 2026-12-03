import type { CalibrationAnswers } from '../types';

/** Example visitors for testing, demo mode and #/admin. Clearly different on purpose. */
export const SAMPLE_VISITORS: Record<string, { label: string; answers: CalibrationAnswers }> = {
  dreamer: {
    label: 'The dreamer',
    answers: {
      color: { questionId: 'color', color: { hex: '#1F3BFF', name: 'midnight pool' } },
      wish: { questionId: 'wish', text: 'slower' },
      atmosphere: { questionId: 'atmosphere', text: 'the lake at night with the stars on the water' },
      unexpected: { questionId: 'unexpected', choice: 'animal', text: 'an animal, asleep', rotation: 90 },
      expression: { questionId: 'expression', mode: 'face', text: 'sleepy and calm' },
      focus: { questionId: 'focus', choice: 'theme', themes: ['memory'] },
    },
  },
  builder: {
    label: 'The builder',
    answers: {
      color: { questionId: 'color', color: { hex: '#E4FF3A', name: 'acid lemon' } },
      wish: { questionId: 'wish', text: 'organized' },
      atmosphere: { questionId: 'atmosphere', text: 'a workshop full of machines and clean lines' },
      unexpected: { questionId: 'unexpected', choice: 'shapes', text: 'I just like the shapes' },
      expression: { questionId: 'expression', mode: 'face', text: 'focused, a bit buzzing' },
      focus: { questionId: 'focus', choice: 'open' },
    },
  },
  host: {
    label: 'The host',
    answers: {
      color: { questionId: 'color', color: { hex: '#FF3EA5', name: 'bubblegum' } },
      wish: { questionId: 'wish', text: 'connected' },
      atmosphere: { questionId: 'atmosphere', text: "my grandmother's kitchen with everyone talking" },
      unexpected: { questionId: 'unexpected', choice: 'face', text: 'a face' },
      expression: { questionId: 'expression', mode: 'face', text: 'a huge grin' },
      focus: { questionId: 'focus', choice: 'theme', themes: ['identity'] },
    },
  },
};
