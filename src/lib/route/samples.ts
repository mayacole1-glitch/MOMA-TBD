import type { CalibrationAnswers } from '../types';

/** Example visitors for testing, demo mode and #/admin. Clearly different on purpose. */
export const SAMPLE_VISITORS: Record<string, { label: string; answers: CalibrationAnswers }> = {
  dreamer: {
    label: 'The dreamer',
    answers: {
      color: { questionId: 'color', color: { hex: '#1F3BFF', name: 'midnight pool' } },
      wish: { questionId: 'wish', text: 'slower' },
      atmosphere: { questionId: 'atmosphere', text: 'the lake at night with the stars on the water' },
      unexpected: { questionId: 'unexpected', text: 'a sleeping bird' },
      expression: { questionId: 'expression', choice: 'hum', text: 'A low hum' },
    },
  },
  builder: {
    label: 'The builder',
    answers: {
      color: { questionId: 'color', color: { hex: '#E4FF3A', name: 'acid lemon' } },
      wish: { questionId: 'wish', text: 'organized' },
      atmosphere: { questionId: 'atmosphere', text: 'a workshop full of machines and clean lines' },
      unexpected: { questionId: 'unexpected', text: 'I just like the shapes' },
      expression: { questionId: 'expression', choice: 'whistle', text: 'A sharp whistle' },
    },
  },
  host: {
    label: 'The host',
    answers: {
      color: { questionId: 'color', color: { hex: '#FF3EA5', name: 'bubblegum' } },
      wish: { questionId: 'wish', text: 'connected' },
      atmosphere: { questionId: 'atmosphere', text: "my grandmother's kitchen with everyone talking" },
      unexpected: { questionId: 'unexpected', text: 'two faces kissing' },
      expression: { questionId: 'expression', choice: 'grin', text: 'A wide grin' },
    },
  },
};
