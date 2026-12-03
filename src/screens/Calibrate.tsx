import { useState } from 'react';
import { DrawPad } from '../components/DrawPad';
import { SelfieCamera } from '../components/SelfieCamera';
import { Icon } from '../components/Sky';
import { navigate } from '../lib/router';
import { generateRoute } from '../lib/route';
import { OPEN_TO_ANYTHING, QUESTIONS, THEME_OPTIONS, type Question } from '../lib/route/questions';
import { updateActive, useActiveSession } from '../lib/session';
import { HUE_TRACK, hexToHue, hslToHex, moodColors } from '../lib/starfield';
import type { Answer, CalibrationAnswers } from '../lib/types';
import { NoCard } from './NoCard';

/**
 * Tuning In: one question per screen, styled with the Invisible Thread kit.
 * Contract with the engine: build CalibrationAnswers (src/lib/types.ts) and call
 * generateRoute(answers, cardId).
 */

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

const WISH_IDEAS = ['tender', 'strange', 'golden', 'slower'];
const LIT_MIN = 12, LIT_MAX = 82;

export function Calibrate() {
  const session = useActiveSession();
  const [answers, setAnswers] = useState<CalibrationAnswers>(session?.calibration ?? {});
  const [step, setStep] = useState(() => Math.min(session?.calibrationStep ?? 0, QUESTIONS.length - 1));
  const [busy, setBusy] = useState(false);
  if (!session) return <NoCard />;

  const q = QUESTIONS[step];
  const a = answers[q.id];
  const last = step === QUESTIONS.length - 1;
  const ok = !!q.skippable || q.kind === 'color' || isAnswered(q, a); // the colour sliders always hold a value
  const set = (id: string, patch: Partial<Answer>) =>
    setAnswers((x) => ({ ...x, [id]: { ...x[id], ...patch, questionId: id, skipped: false } }));

  const go = (n: number) => {
    setStep(n);
    updateActive((s) => { s.calibrationStep = n; });
    window.scrollTo(0, 0);
  };

  const finish = async () => {
    setBusy(true);
    const result = await generateRoute(answers, session.cardId);
    if (result.error) console.warn('Route fell back:', result.error);
    // Privacy: selfies are used once for the route, never stored.
    const stored = structuredClone(answers);
    for (const x of Object.values(stored)) if (x.mode === 'selfie' || x.mode === 'face' || x.mode === 'pose') delete x.image;
    updateActive((s) => {
      s.calibration = stored;
      s.phase = 'routed';
      s.route = result.stops;
      s.routeSource = result.source;
      s.routeIntro = result.intro;
    });
    navigate('/route');
  };

  if (busy) {
    return (
      <div className="q" style={{ justifyContent: 'center', textAlign: 'center' }} role="status">
        <p className="it-eyebrow">charting your constellation</p>
        <h2 className="it-heading it-heading--sm it-chrome-text">Finding your thread…</h2>
        <div className="it-progress" style={{ marginTop: 28 }}><span style={{ animationDuration: '9s' }} /></div>
      </div>
    );
  }

  // Colour step: hue and brightness sliders drive the answer's hex.
  const hue = a?.color?.hex ? hexToHue(a.color.hex) : 232;
  const lit = Math.round(LIT_MIN + (a?.color?.brightness ?? 0.5) * (LIT_MAX - LIT_MIN));
  const mood = moodColors(hue, lit);
  const setColor = (h: number, l: number, name = a?.color?.name ?? '') =>
    set(q.id, { color: { hex: hslToHex(h, 72, l), brightness: (l - LIT_MIN) / (LIT_MAX - LIT_MIN), name } });

  return (
    <div className="q">
      <div className="steps" aria-label={`Question ${step + 1} of ${QUESTIONS.length}`} role="img">
        {QUESTIONS.map((x, i) => <Icon key={x.id} name="sparkle" size={12} className={`${i <= step ? 'is-on' : ''} ${i === step ? 'is-now' : ''}`} />)}
      </div>
      <p className="it-eyebrow" style={{ marginTop: 22 }}>{step + 1} / {QUESTIONS.length} · {q.title.toLowerCase()}</p>
      <h2 className="it-question">{q.prompt}</h2>

      {q.kind === 'color' && (
        <>
          <div className="orb-wrap">
            <div className="it-orb" style={{ background: mood.orb }} />
            <Icon name="sparkle" size={64} fill={mood.star} className="it-glow-white" />
          </div>
          <label className="it-range-label">color
            <input className="it-range" type="range" min={0} max={360} value={hue} style={{ ['--it-track' as string]: HUE_TRACK }}
              onChange={(e) => setColor(+e.target.value, lit)} />
          </label>
          <label className="it-range-label" style={{ marginTop: 10 }}>brightness
            <input className="it-range" type="range" min={LIT_MIN} max={LIT_MAX} value={lit} style={{ ['--it-track' as string]: mood.brightnessTrack }}
              onChange={(e) => setColor(hue, +e.target.value)} />
          </label>
          <input className="it-line" style={{ marginTop: 14 }} placeholder="Name your color (optional)" aria-label="Name your color" value={a?.color?.name ?? ''}
            onChange={(e) => setColor(hue, lit, e.target.value)} />
        </>
      )}

      {q.kind === 'text' && (
        <>
          <div className="it-terminal">
            <p className="it-terminal__status"><span><span className="it-led" />MoMA · LISTENING</span><span>CARD {session.cardId.slice(-6).toUpperCase()}</span></p>
            <label className="it-prompt it-prompt--xl">&gt;<input aria-label="Your word" placeholder="type a word" value={a?.text ?? ''} onChange={(e) => set(q.id, { text: e.target.value })} /></label>
          </div>
          <p className="it-eyebrow" style={{ marginTop: 22 }}>suggestions</p>
          <div className="chips" style={{ marginTop: 10 }}>
            {WISH_IDEAS.map((w) => <button key={w} type="button" className={`it-btn-ghost ${a?.text === w ? 'is-selected' : ''}`} onClick={() => set(q.id, { text: w })}>{w}</button>)}
          </div>
        </>
      )}

      {q.kind === 'drawing' && (
        <>
          <DrawPad label="Drawing canvas" onChange={(img) => set(q.id, { image: img })} />
          <input className="it-line" style={{ marginTop: 12 }} placeholder="What is it? (optional)" aria-label="What is it?" value={a?.text ?? ''} onChange={(e) => set(q.id, { text: e.target.value })} />
        </>
      )}

      {q.kind === 'trace' && (
        <>
          {q.artwork && (
            <div className="it-chrome-frame" style={{ aspectRatio: '1 / 1' }}>
              <div style={{ display: 'grid', placeItems: 'center', background: 'var(--it-surface)' }}>
                <img src={`${import.meta.env.BASE_URL}${q.artwork.src}`} alt="An abstract painting from MoMA's collection"
                  style={{ maxWidth: '100%', maxHeight: '100%', transform: `rotate(${a?.rotation ?? 0}deg)`, transition: 'transform 0.4s ease' }} />
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 14 }}>
            <button type="button" className="it-icon-btn" aria-label="Turn the image"
              onClick={() => setAnswers((x) => ({ ...x, [q.id]: { ...x[q.id], questionId: q.id, rotation: ((x[q.id]?.rotation ?? 0) + 90) % 360 } }))}>
              <Icon name="rotate" size={18} />
            </button>
            <label className="it-prompt" style={{ flex: 1 }}>&gt;<input aria-label="I see" placeholder="I see…" value={a?.choice === 'shapes' ? '' : a?.text ?? ''}
              onChange={(e) => set(q.id, { text: e.target.value, choice: undefined })} /></label>
          </div>
          <div className="chips" style={{ marginTop: 10 }}>
            <button type="button" className={`it-btn-ghost ${a?.choice === 'shapes' ? 'is-selected' : ''}`}
              onClick={() => set(q.id, { choice: 'shapes', text: 'I just like the shapes' })}>I just like the shapes</button>
          </div>
          {q.artwork && isAnswered(q, a) && (
            <p className="it-answer">You were looking at {q.artwork.artist}, <em>{q.artwork.title}</em> ({q.artwork.date}).</p>
          )}
        </>
      )}

      {q.kind === 'express' && (
        <>
          {!a?.skipped && (
            <div className="it-terminal it-terminal--sm" style={{ paddingBottom: 14 }}>
              <p className="it-label" style={{ marginBottom: 10 }}>CAMERA · USED ONCE, NEVER STORED</p>
              <SelfieCamera value={a?.image} onChange={(img) => set(q.id, { mode: 'selfie', image: img })} />
            </div>
          )}
          <input className="it-line" style={{ marginTop: 12 }} placeholder="Your mood in a word (optional)" aria-label="Your mood in a word" value={a?.text ?? ''} onChange={(e) => set(q.id, { mode: 'selfie', text: e.target.value })} />
        </>
      )}

      {q.kind === 'themes' && (
        <>
          <button type="button" className={`it-option it-option--row ${a?.choice === OPEN_TO_ANYTHING ? 'is-selected' : ''}`} style={{ width: '100%' }}
            onClick={() => set(q.id, { choice: OPEN_TO_ANYTHING, themes: [] })}>
            <Icon name="sparkle" size={26} fill="#fff" className="it-glow-accent" />Open to anything
          </button>
          <p className="it-eyebrow" style={{ marginTop: 20 }}>or follow up to two threads</p>
          <div className="chips" style={{ marginTop: 10 }}>
            {THEME_OPTIONS.map((t) => {
              const on = !!a?.themes?.includes(t.id);
              return (
                <button key={t.id} type="button" aria-pressed={on} className={`it-btn-ghost ${on ? 'is-selected' : ''}`}
                  onClick={() => {
                    const cur = (a?.themes ?? []).filter((x) => x !== t.id);
                    set(q.id, { choice: 'theme', themes: on ? cur : [...cur, t.id].slice(-2) });
                  }}>{t.label}</button>
              );
            })}
          </div>
        </>
      )}

      <div className="q__grow" />
      <button type="button" className="it-btn-chrome" disabled={!ok} onClick={() => {
        if (q.kind === 'color' && !a?.color) setColor(hue, lit); // keep the default colour if they didn't move the sliders
        if (last) finish(); else go(step + 1);
      }}>
        {last ? 'Find my works' : 'Next'}
      </button>
      {q.skippable && !isAnswered(q, a) && (
        <button type="button" className="it-btn-ghost it-btn-ghost--bare" style={{ marginTop: 8 }}
          onClick={() => { setAnswers((x) => ({ ...x, [q.id]: { questionId: q.id, skipped: true } })); if (!last) go(step + 1); }}>
          Skip this one
        </button>
      )}
      {step > 0 && (
        <button type="button" className="it-btn-ghost it-btn-ghost--bare" style={{ marginTop: 4 }} onClick={() => go(step - 1)}>Previous question</button>
      )}
    </div>
  );
}
