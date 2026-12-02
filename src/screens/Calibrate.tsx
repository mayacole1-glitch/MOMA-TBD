import { useState } from 'react';
import { navigate } from '../lib/router';
import { generateRoute } from '../lib/route';
import { QUESTIONS } from '../lib/route/questions';
import { updateActive, useActiveSession } from '../lib/session';
import type { Answer, CalibrationAnswers } from '../lib/types';
import { NoCard } from './NoCard';

/**
 * FUNCTIONAL PLACEHOLDER for Tuning In: plain inputs so the route engine can be
 * tested end to end. The designed UI replaces this; it only needs to produce
 * CalibrationAnswers (see src/lib/types.ts) and call generateRoute().
 */
export function Calibrate() {
  const session = useActiveSession();
  const [answers, setAnswers] = useState<CalibrationAnswers>(session?.calibration ?? {});
  const [busy, setBusy] = useState(false);
  if (!session) return <NoCard />;

  const set = (id: string, patch: Partial<Answer>) =>
    setAnswers((a) => ({ ...a, [id]: { ...a[id], ...patch, questionId: id, skipped: false } }));

  const finish = async () => {
    setBusy(true);
    const result = await generateRoute(answers, session.cardId);
    if (result.error) console.warn('Route fell back:', result.error);
    updateActive((s) => {
      s.calibration = answers;
      s.phase = 'routed';
      s.route = result.stops;
      s.routeSource = result.source;
      s.routeIntro = result.intro;
    });
    navigate('/route');
  };

  return (
    <>
      <span className="eyebrow">Tuning In · placeholder UI</span>
      <h2>Let’s find your frequency.</h2>
      <div className="stack">
        {QUESTIONS.map((q, i) => {
          const a = answers[q.id];
          return (
            <fieldset key={q.id} className="panel stack" style={{ margin: 0 }}>
              <legend className="muted" style={{ fontSize: 'var(--fs-xs)' }}>
                {i + 1} / {QUESTIONS.length}
              </legend>
              <label htmlFor={`q-${q.id}`}>{q.prompt}</label>
              {q.kind === 'color' && (
                <input
                  type="color"
                  aria-label="Color"
                  value={a?.color?.hex ?? '#1f3bff'}
                  onChange={(e) => set(q.id, { color: { hex: e.target.value, name: a?.color?.name ?? '' } })}
                  style={{ width: '100%', height: 'var(--tap)' }}
                />
              )}
              {q.options ? (
                <select
                  id={`q-${q.id}`}
                  value={a?.choice ?? ''}
                  onChange={(e) => set(q.id, { choice: e.target.value, text: q.options!.find((o) => o.id === e.target.value)?.label })}
                  style={{ minHeight: 'var(--tap)', fontSize: 'var(--fs-md)' }}
                >
                  <option value="">Choose…</option>
                  {q.options.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              ) : (
                <input
                  id={`q-${q.id}`}
                  type="text"
                  placeholder={q.kind === 'color' ? 'Name your color (optional)' : 'Type your answer'}
                  value={q.kind === 'color' ? a?.color?.name ?? '' : a?.text ?? ''}
                  onChange={(e) =>
                    q.kind === 'color'
                      ? set(q.id, { color: { hex: a?.color?.hex ?? '#1f3bff', name: e.target.value } })
                      : set(q.id, { text: e.target.value })
                  }
                  style={{ minHeight: 'var(--tap)', fontSize: 'var(--fs-md)', padding: '0 12px' }}
                />
              )}
            </fieldset>
          );
        })}
      </div>
      <div className="spacer" />
      <button className="btn btn--primary" onClick={finish} disabled={busy}>
        {busy ? 'Finding your thread…' : 'Build my route'}
      </button>
    </>
  );
}
