import { useState, type CSSProperties } from 'react';
import { DrawPad } from '../components/DrawPad';
import { SelfieCamera } from '../components/SelfieCamera';
import { navigate } from '../lib/router';
import { generateRoute } from '../lib/route';
import { OPEN_TO_ANYTHING, QUESTIONS, THEME_OPTIONS, type Question } from '../lib/route/questions';
import { updateActive, useActiveSession } from '../lib/session';
import type { Answer, CalibrationAnswers } from '../lib/types';
import { NoCard } from './NoCard';

/**
 * FUNCTIONAL PLACEHOLDER for Tuning In, so the engine can be tested end to end.
 * The designed UI replaces this. Contract: build CalibrationAnswers
 * (src/lib/types.ts) and call generateRoute(answers, cardId).
 */
const input: CSSProperties = { minHeight: 'var(--tap)', fontSize: 'var(--fs-md)', padding: '0 12px', width: '100%' };

/** Has this question been answered? (Only skippable questions may be left out.) */
function isAnswered(q: Question, a: Answer | undefined): boolean {
  if (!a) return false;
  if (a.skipped) return !!q.skippable;
  switch (q.kind) {
    case 'color': return !!a.color?.hex;
    case 'text': return !!a.text?.trim();
    case 'drawing': return !!a.image;
    case 'trace': return a.choice === 'shapes' || !!a.text?.trim();
    case 'express': return !!a.image || !!a.text?.trim();
    case 'themes': return a.choice === OPEN_TO_ANYTHING || !!a.themes?.length;
  }
}

export function Calibrate() {
  const session = useActiveSession();
  const [answers, setAnswers] = useState<CalibrationAnswers>(session?.calibration ?? {});
  const [busy, setBusy] = useState(false);
  if (!session) return <NoCard />;

  const set = (id: string, patch: Partial<Answer>) =>
    setAnswers((a) => ({ ...a, [id]: { ...a[id], ...patch, questionId: id, skipped: false } }));

  const missing = QUESTIONS.map((q, i) => (q.skippable || isAnswered(q, answers[q.id]) ? null : i + 1)).filter((x): x is number => x != null);

  const finish = async () => {
    if (missing.length) return;
    setBusy(true);
    const result = await generateRoute(answers, session.cardId);
    if (result.error) console.warn('Route fell back:', result.error);
    // Privacy: selfies are used once for the route, never stored.
    const stored = structuredClone(answers);
    for (const a of Object.values(stored)) if (a.mode === 'selfie' || a.mode === 'face' || a.mode === 'pose') delete a.image;
    updateActive((s) => {
      s.calibration = stored;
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
                {i + 1} / {QUESTIONS.length} · {q.title}
              </legend>
              <strong>{q.prompt}</strong>

              {q.kind === 'color' && (
                <>
                  <input type="color" aria-label="Color" value={a?.color?.hex ?? '#1f3bff'} style={{ width: '100%', height: 'var(--tap)' }}
                    onChange={(e) => set(q.id, { color: { ...a?.color, name: a?.color?.name ?? '', hex: e.target.value } })} />
                  <label>Brightness
                    <input type="range" min={0} max={1} step={0.05} value={a?.color?.brightness ?? 0.5} style={{ width: '100%' }}
                      onChange={(e) => set(q.id, { color: { hex: a?.color?.hex ?? '#1f3bff', name: a?.color?.name ?? '', brightness: +e.target.value } })} />
                  </label>
                  <input style={input} placeholder="Name your color (optional)" value={a?.color?.name ?? ''}
                    onChange={(e) => set(q.id, { color: { hex: a?.color?.hex ?? '#1f3bff', brightness: a?.color?.brightness, name: e.target.value } })} />
                </>
              )}

              {q.kind === 'text' && (
                <input style={input} placeholder="a word, or invent one" value={a?.text ?? ''} onChange={(e) => set(q.id, { text: e.target.value })} />
              )}

              {q.kind === 'drawing' && (
                <>
                  <DrawPad label="Drawing canvas" onChange={(img) => set(q.id, { image: img })} />
                  <input style={input} placeholder="What is it? (optional)" value={a?.text ?? ''} onChange={(e) => set(q.id, { text: e.target.value })} />
                </>
              )}

              {q.kind === 'trace' && (
                <>
                  {q.artwork && (
                    <div style={{ overflow: 'hidden', borderRadius: 12, background: '#111', aspectRatio: '1 / 1', display: 'grid', placeItems: 'center' }}>
                      <img src={`${import.meta.env.BASE_URL}${q.artwork.src}`} alt="An abstract painting from MoMA's collection"
                        style={{ maxWidth: '100%', maxHeight: '100%', transform: `rotate(${a?.rotation ?? 0}deg)`, transition: 'transform 0.4s ease' }} />
                    </div>
                  )}
                  <button type="button" className="btn btn--ghost"
                    onClick={() => setAnswers((x) => ({ ...x, [q.id]: { ...x[q.id], questionId: q.id, rotation: ((x[q.id]?.rotation ?? 0) + 90) % 360 } }))}>
                    Turn the image ↻
                  </button>
                  <input style={input} placeholder="I see…" value={a?.choice === 'shapes' ? '' : a?.text ?? ''}
                    onChange={(e) => set(q.id, { text: e.target.value, choice: undefined })} />
                  <button type="button" className={`btn ${a?.choice === 'shapes' ? 'btn--primary' : 'btn--ghost'}`}
                    onClick={() => set(q.id, { choice: 'shapes', text: 'I just like the shapes' })}>I just like the shapes</button>
                  {q.artwork && isAnswered(q, a) && (
                    <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: 0 }}>
                      You were looking at {q.artwork.artist}, <em>{q.artwork.title}</em> ({q.artwork.date}).
                    </p>
                  )}
                </>
              )}

              {q.kind === 'express' && (
                <>
                  {!a?.skipped && (
                    <SelfieCamera value={a?.image} onChange={(img) => set(q.id, { mode: 'selfie', image: img })} />
                  )}
                  <input style={input} placeholder="Your mood in a word (optional)" value={a?.text ?? ''} onChange={(e) => set(q.id, { mode: 'selfie', text: e.target.value })} />
                </>
              )}

              {q.kind === 'themes' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button type="button" className={`btn ${a?.choice === OPEN_TO_ANYTHING ? 'btn--primary' : 'btn--ghost'}`} style={{ width: 'auto' }}
                    onClick={() => set(q.id, { choice: OPEN_TO_ANYTHING, themes: [] })}>Open to anything</button>
                  {THEME_OPTIONS.map((t) => {
                    const on = a?.themes?.includes(t.id);
                    return (
                      <button key={t.id} type="button" aria-pressed={!!on} className={`btn ${on ? 'btn--primary' : 'btn--ghost'}`} style={{ width: 'auto' }}
                        onClick={() => {
                          const cur = (a?.themes ?? []).filter((x) => x !== t.id);
                          set(q.id, { choice: 'theme', themes: on ? cur : [...cur, t.id].slice(-2) });
                        }}>{t.label}</button>
                    );
                  })}
                </div>
              )}

              {q.skippable && (
                <button type="button" className="btn btn--ghost" style={{ fontSize: 'var(--fs-sm)' }}
                  onClick={() => setAnswers((x) => ({ ...x, [q.id]: a?.skipped ? { questionId: q.id } : { questionId: q.id, skipped: true } }))}>
                  {a?.skipped ? 'Skipped (tap to undo)' : 'Skip this one'}
                </button>
              )}
            </fieldset>
          );
        })}
      </div>
      <div className="spacer" />
      {missing.length > 0 && (
        <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>
          Answer {missing.length === 1 ? 'question' : 'questions'} {missing.join(', ')} to build your route.
        </p>
      )}
      <button className="btn btn--primary" onClick={finish} disabled={busy || missing.length > 0}>
        {busy ? 'Finding your thread…' : 'Build my route'}
      </button>
    </>
  );
}
