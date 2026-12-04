import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { DrawArea } from '../components/DrawArea';
import { FIND_DOTS, FIND_SQUARES } from '../components/findField';
import { Led, MONO, Scanlines, SPARKLE_24, StepBar, TERMINAL } from '../components/ui';
import { analyzeSound, shrinkImage } from '../lib/media';
import { navigate } from '../lib/router';
import { generateRoute } from '../lib/route';
import { artworks, getArtwork } from '../lib/data';
import { pickFindWork } from '../lib/route/findWorks';
import { FIND_OPTIONS, OPEN_TO_ANYTHING, QUESTIONS, THEME_OPTIONS, type Question } from '../lib/route/questions';
import { updateActive, useActiveSession } from '../lib/session';
import { hexToHue, hslToHex } from '../lib/starfield';
import type { Answer, CalibrationAnswers, SoundFeatures } from '../lib/types';
import { NoCard } from './NoCard';

/**
 * The six prompts, one per screen, then "Charting your constellation…".
 * Markup and inline styles follow 02-color.html … 12-loading.html.
 * Contract with the engine: build CalibrationAnswers and call generateRoute(answers, cardId).
 */

function isAnswered(q: Question, a: Answer | undefined): boolean {
  if (!a) return false;
  if (a.skipped) return !!q.skippable;
  switch (q.kind) {
    case 'color': return !!a.color?.hex;
    case 'text': return !!a.text?.trim();
    case 'drawing': return !!a.image;
    case 'trace': return !!a.choice || !!a.text?.trim();
    case 'express': return a.mode === 'sound' ? !!a.sound : a.mode === 'face' ? !!a.image : false;
    case 'themes': return a.choice === OPEN_TO_ANYTHING || !!a.themes?.length;
  }
}

const WISH_IDEAS = ['tender', 'strange', 'golden', 'slower'];
const LIT_MIN = 12, LIT_MAX = 82;
const TILE = (on: boolean, big: boolean): CSSProperties => ({
  height: big ? 346 : 80, borderRadius: 18, border: '1px solid transparent',
  background: on
    ? 'linear-gradient(rgba(14,17,32,.92),rgba(14,17,32,.92)) padding-box,linear-gradient(#a9c2ff,#a9c2ff) border-box'
    : 'linear-gradient(rgba(255,255,255,.035),rgba(255,255,255,.035)) padding-box,linear-gradient(rgba(236,239,246,.12),rgba(236,239,246,.12)) border-box',
  color: '#e4f1ff', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: big ? 20 : 8,
  font: `500 ${big ? 18 : 14}px ${MONO}`, textTransform: 'uppercase', letterSpacing: '.06em', transition: 'all .5s', boxShadow: on ? '0 0 44px rgba(150,170,255,.35)' : 'none',
});
const ICON = { face: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 10h.01M15 10h.01M8.5 14.5c2 2 5 2 7 0', sound: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2', skip: 'M5 12h14M13 6l6 6-6 6' };
const BARS = 28;
const CHARTING_MIN_MS = 4500;
const REC_SECONDS = 5;
let clipUrl: string | null = null; // the last recording, kept in memory only, for replay
const fmt = (t: number) => `00:${String(Math.floor(t)).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`;
const leans = (s: SoundFeatures) => (s.variation > 0.45 ? 'MOVEMENT' : s.pitch === 'low' ? 'MEMORY' : s.pitch === 'high' ? 'IDENTITY' : s.pitch === 'noisy' ? 'MATERIAL' : 'PLACE');

/** Sound recorder (08 / 09): records on the phone, keeps only a few numbers about the sound. */
function Recorder({ sound, onSound }: { sound?: SoundFeatures; onSound: (s: SoundFeatures | undefined) => void }) {
  const [rec, setRec] = useState(false);
  const [t, setT] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0));
  const [kept, setKept] = useState<number[] | null>(null);
  const [err, setErr] = useState('');
  const stopRef = useRef<() => void>(() => undefined);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => { stopRef.current(); audio.current?.pause(); }, []);
  const play = () => {
    if (playing) { audio.current?.pause(); return setPlaying(false); }
    if (!clipUrl) return;
    const el = new Audio(clipUrl);
    audio.current = el;
    el.onended = el.onerror = () => setPlaying(false);
    setPlaying(true);
    el.play().catch(() => setPlaying(false));
  };

  const start = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext(), an = ctx.createAnalyser();
      void ctx.resume();
      an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      const mr = new MediaRecorder(stream), chunks: Blob[] = [], hist: number[] = [], buf = new Uint8Array(an.fftSize), t0 = performance.now();
      mr.ondataavailable = (e) => chunks.push(e.data);
      let raf = 0, done = false;
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const lv = Math.min(1, Math.sqrt(sum / buf.length) * 4);
        hist.push(lv);
        setLevels((p) => [...p.slice(1), lv]);
        const el = (performance.now() - t0) / 1000;
        setT(Math.min(el, REC_SECONDS));
        if (el >= REC_SECONDS) return stop();
        raf = requestAnimationFrame(tick);
      };
      const stop = () => {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        mr.onstop = async () => {
          stream.getTracks().forEach((x) => x.stop());
          ctx.close();
          const blob = new Blob(chunks, { type: mr.mimeType });
          if (clipUrl) URL.revokeObjectURL(clipUrl);
          clipUrl = URL.createObjectURL(blob);
          const features = await analyzeSound(blob).catch(() => undefined);
          const step = Math.max(1, hist.length / BARS);
          setKept(Array.from({ length: BARS }, (_, i) => Math.max(...hist.slice(Math.floor(i * step), Math.floor((i + 1) * step) + 1), 0.05)));
          onSound(features ?? { duration: (performance.now() - t0) / 1000, loudness: 0.4, pitch: 'mid', variation: 0.3 });
          setRec(false);
        };
        mr.stop();
      };
      stopRef.current = stop;
      mr.start();
      setRec(true);
      raf = requestAnimationFrame(tick);
    } catch {
      setErr('MICROPHONE NOT AVAILABLE');
    }
  };

  if (sound && !rec) {
    // 09-express-sound-done.html
    const bars = kept ?? Array.from({ length: BARS }, (_, i) => 0.3 + 0.7 * Math.abs(Math.sin(i * 1.7 + sound.loudness * 9) * (0.5 + sound.variation / 2)));
    const top = Math.max(...bars, 0.01);
    return (
      <>
        <div style={{ position: 'absolute', left: 18, right: 18, top: 20, bottom: 158, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {bars.map((b, i) => <span key={i} style={{ width: 5, height: Math.round(24 + 80 * (b / top)), borderRadius: 3, background: 'linear-gradient(180deg,#ffffff,#8fb0ff)', boxShadow: '0 0 8px rgba(150,190,255,.6)', animation: `enter .6s ${(i * 0.03).toFixed(2)}s both` }} />)}
        </div>
        <div style={{ position: 'absolute', left: 16, right: 10, bottom: 98, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: '#e4f1ff' }}>
          <span style={{ minWidth: 0 }}>{sound.duration.toFixed(1)} S · {leans(sound)}</span>
          <span style={{ display: 'flex', gap: 6 }}>
            {clipUrl && <button className="gbtn" type="button" aria-label={playing ? 'Stop the recording' : 'Play the recording'} style={{ font: `400 10px ${MONO}`, padding: '0 12px' }} onClick={play}>{playing ? 'STOP' : 'PLAY'}</button>}
          <button className="gbtn" type="button" style={{ font: `400 10px ${MONO}`, padding: '0 12px' }} onClick={() => { audio.current?.pause(); setPlaying(false); setKept(null); setT(0); setLevels(Array(BARS).fill(0)); onSound(undefined); }}>REDO</button>
          </span>
        </div>
      </>
    );
  }
  // 08-express-sound.html
  return (
    <div style={{ position: 'absolute', left: 12, right: 12, top: 12, height: 256, borderRadius: 14, overflow: 'hidden', background: 'radial-gradient(70% 80% at 50% 40%,rgba(120,150,230,.12),rgba(4,6,14,.85))' }}>
      <span style={{ position: 'absolute', left: 18, top: 16, fontSize: 9, color: 'rgba(228,241,255,.75)' }}>{err || (rec ? 'RECORDING' : 'READY')}</span>
      <p style={{ margin: 0, position: 'absolute', left: 0, right: 0, top: 30, textAlign: 'center', font: `500 32px/1 ${MONO}`, color: '#e4f1ff', letterSpacing: '.04em' }}>{fmt(t)}</p>
      <div aria-hidden style={{ position: 'absolute', left: 18, right: 18, top: 72, height: 72, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {levels.map((l, i) => <span key={i} style={{ width: 4, height: Math.max(3, Math.round(l * 70)), borderRadius: 2, background: rec ? '#cfe6ff' : 'rgba(207,230,255,.3)', transition: 'height .08s' }} />)}
      </div>
      <span style={{ position: 'absolute', left: 18, bottom: 16, width: 104, fontSize: 8, lineHeight: 1.4, color: 'rgba(200,222,255,.6)' }}>{rec ? 'RECORDING 5 SECONDS · IT STAYS ON THIS PHONE' : 'TAP TO RECORD 5 SECONDS: A HUM, A CLAP, A WORD'}</span>
      <button aria-label={rec ? 'Recording' : 'Record five seconds of sound'} disabled={rec} type="button" onClick={start}
        style={{ position: 'absolute', left: '50%', bottom: 10, width: 60, height: 60, marginLeft: -30, padding: 0, borderRadius: '50%', border: '2px solid #ffffff', background: 'none', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 0 18px rgba(255,110,130,.45)' }}>
        <span style={{ width: rec ? 22 : 44, height: rec ? 22 : 44, borderRadius: rec ? 6 : '50%', background: '#ff5a6a', transition: 'all .25s' }} />
      </button>
    </div>
  );
}

// The star map drawn over the selfie. Every photo gets its own constellation: 4 to 10 stars
// scattered inside the framing oval (centre 157,100) of the 314 × 256 viewfinder and joined
// in one line. The photo itself seeds it, so a new picture always gives a new figure.
function faceStars(image: string): { stars: [number, number, number][]; lines: string } {
  let h = 2166136261;
  for (let i = 0; i < image.length; i += 7) h = Math.imul(h ^ image.charCodeAt(i), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const n = 4 + Math.floor(rnd() * 7), gap = n > 7 ? 22 : 28;
  const pts: [number, number][] = [];
  for (let tries = 0; pts.length < n && tries < 600; tries++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd());
    const x = 157 + Math.cos(a) * d * 46, y = 100 + Math.sin(a) * d * 60;
    if (pts.every(([px, py]) => Math.hypot(px - x, py - y) >= gap)) pts.push([Math.round(x), Math.round(y)]);
  }
  // Join them star to nearest star, starting from the top, so the line doesn't tangle.
  const rest = [...pts].sort((p, q) => p[1] - q[1]), path = [rest.shift()!];
  while (rest.length) {
    const [cx, cy] = path[path.length - 1];
    let best = 0;
    rest.forEach(([x, y], i) => { if (Math.hypot(x - cx, y - cy) < Math.hypot(rest[best][0] - cx, rest[best][1] - cy)) best = i; });
    path.push(rest.splice(best, 1)[0]);
  }
  return {
    stars: path.map(([x, y], i) => [x, y, i === 0 || i === path.length - 1 ? 2.3 : 1.4 + rnd() * 0.7]),
    lines: 'M' + path.map(([x, y]) => `${x} ${y}`).join('L'),
  };
}

/** Selfie (07): a live front-camera preview; the shutter keeps one small square frame. */
function FaceCam({ image, onImage }: { image?: string; onImage: (image: string | undefined) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const gone = useRef(false);
  const [state, setState] = useState<'opening' | 'live' | 'off' | 'failed'>('off');

  const close = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  const open = async () => {
    setState('opening');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
      if (gone.current) return s.getTracks().forEach((t) => t.stop());
      stream.current = s;
      if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => undefined); }
      setState('live');
    } catch {
      setState('failed'); // no camera or no permission: the shutter opens the phone's camera app instead
    }
  };
  useEffect(() => {
    gone.current = false;
    if (!image) void open();
    return () => { gone.current = true; close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shoot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    // Same crop as the preview (314 × 256), so the star map lands where the face was framed.
    const W = 384, H = Math.round((384 * 256) / 314), k = Math.min(v.videoWidth / W, v.videoHeight / H), sw = W * k, sh = H * k;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.translate(W, 0); g.scale(-1, 1); // mirrored, like the preview
    g.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, W, H);
    close();
    setState('off');
    onImage(c.toDataURL('image/jpeg', 0.82));
  };
  const retake = () => { onImage(undefined); void open(); };

  const map = useMemo(() => (image ? faceStars(image) : null), [image]);
  const label = map ? `FACE MAPPED · ${map.stars.length} STARS` : state === 'live' ? 'FRONT CAM · LIVE' : state === 'failed' ? 'TAP TO OPEN CAMERA' : 'STARTING CAMERA';
  const ring: CSSProperties = { position: 'absolute', left: '50%', bottom: 10, width: 60, height: 60, marginLeft: -30, padding: 0, borderRadius: '50%', border: '2px solid #ffffff', background: 'none', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden', boxShadow: '0 0 18px rgba(170,195,255,.55)' };
  const dot = <span style={{ width: 46, height: 46, borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%,#ffffff,#cfdcf5 60%,#8fa3cf)' }} />;
  return (
    <div style={{ position: 'absolute', left: 12, right: 12, top: 12, height: 256, borderRadius: 14, overflow: 'hidden', background: image ? `center/cover url(${image})` : 'radial-gradient(70% 80% at 50% 40%,rgba(120,150,230,.16),rgba(4,6,14,.85))' }}>
      <video ref={video} playsInline muted autoPlay aria-label="Camera preview" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', opacity: !image && state === 'live' ? 1 : 0, transition: 'opacity .4s' }} />
      <svg aria-hidden width="314" height="256" viewBox="0 0 314 256" style={{ position: 'absolute', left: 0, top: 0 }}>
        <path d="M105 0V256M209 0V256M0 85H314M0 171H314" stroke="#cfe6ff" strokeOpacity=".1" />
        <path d="M10 30V10H30M284 10H304V30M304 226V246H284M30 246H10V226" fill="none" stroke="#e4f1ff" strokeWidth="1.6" />
        {map && (
          <g key={map.lines}>
            <path d={map.lines} pathLength={1} fill="none" stroke="#dfeaff" strokeWidth="1" strokeOpacity=".85" strokeLinejoin="round" style={{ strokeDasharray: 1, animation: 'draw 1.6s .2s ease-out both' }} />
            {map.stars.map(([x, y, r], i) => (
              <g key={i} style={{ animation: `enter .5s ${(0.15 + i * 0.09).toFixed(2)}s both` }}>
                <circle cx={x} cy={y} r={r * 2.6} fill="#a9c2ff" fillOpacity=".28" />
                <path d={`M${x} ${y - r * 2.4}L${x + r * 0.5} ${y - r * 0.5}L${x + r * 2.4} ${y}L${x + r * 0.5} ${y + r * 0.5}L${x} ${y + r * 2.4}L${x - r * 0.5} ${y + r * 0.5}L${x - r * 2.4} ${y}L${x - r * 0.5} ${y - r * 0.5}Z`} fill="#ffffff" />
              </g>
            ))}
          </g>
        )}
        {!image && <><ellipse cx="157" cy="100" rx="46" ry="60" fill="none" stroke="#cfe6ff" strokeOpacity=".7" strokeDasharray="3 5" />{state !== 'live' && <path d="M157 92V108M149 100H165" stroke="#cfe6ff" strokeOpacity=".5" />}</>}
      </svg>
      <span style={{ position: 'absolute', left: 18, top: 16, fontSize: 9, color: 'rgba(228,241,255,.85)', textShadow: '0 0 6px #000' }}>{label}</span>
      <span style={{ position: 'absolute', left: 18, bottom: 16, width: 96, fontSize: 8, lineHeight: 1.4, color: 'rgba(214,230,255,.75)', textShadow: '0 0 6px #000' }}>USED ONCE FOR YOUR ROUTE, NEVER STORED</span>
      {image ? (
        <button className="gbtn" type="button" onClick={retake} style={{ position: 'absolute', right: 14, bottom: 16, font: `400 10px ${MONO}` }}>RETAKE</button>
      ) : state === 'failed' ? (
        <label aria-label="Take a selfie" style={ring}>
          {dot}
          <input type="file" accept="image/*" capture="user" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) onImage(await shrinkImage(f, 384)); }} />
        </label>
      ) : (
        <button type="button" aria-label="Take the picture" disabled={state !== 'live'} onClick={shoot} style={{ ...ring, opacity: state === 'live' ? 1 : 0.45 }}>{dot}</button>
      )}
    </div>
  );
}

const FLY = [['#e07a5a', '#1f4fa0', '#0d1a33'], ['#e8e8e8', '#8a8a8a', '#111111'], ['#c84a2a', '#8a2a1e', '#1a0808'], ['#a89a7a', '#e9e1cf', '#141414'], ['#7fb2ff', '#b98cff', '#120f24'], ['#e8e2d8', '#c8402a', '#1f1a17']];

export function Calibrate() {
  const session = useActiveSession();
  const [answers, setAnswers] = useState<CalibrationAnswers>(session?.calibration ?? {});
  const [step, setStep] = useState(() => Math.min(session?.calibrationStep ?? 0, QUESTIONS.length - 1));
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(false);
  // MoMA works that fly past on the loading screen: picked and preloaded up front.
  const [flyWorks] = useState(() => {
    const pool = artworks.filter((w) => !!w.image);
    return FLY.map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  });
  useEffect(() => { flyWorks.forEach((w) => { if (w?.image) new Image().src = w.image; }); }, [flyWorks]);
  // "What do you see hiding in this image?" shows a real MoMA work: a new one each time the
  // questions are started (a card that already answered keeps the work it was shown).
  const [findWork] = useState(() => (session?.calibration.unexpected?.artworkId ? getArtwork(session.calibration.unexpected.artworkId) : undefined) ?? pickFindWork());
  const [findOk, setFindOk] = useState(false);
  useEffect(() => {
    if (!findWork?.image) return;
    const img = new Image(); // fetched while the first questions are answered
    img.onload = () => setFindOk(true);
    img.src = findWork.image;
  }, [findWork]);
  if (!session) return <NoCard />;

  const q = QUESTIONS[step];
  const a = answers[q.id];
  const last = step === QUESTIONS.length - 1;
  const set = (id: string, patch: Partial<Answer>) => setAnswers((x) => ({ ...x, [id]: { ...x[id], ...patch, questionId: id, skipped: false } }));
  const go = (n: number) => { setStep(n); updateActive((s) => { s.calibrationStep = n; s.phase = 'calibrating'; }); };
  const cardNo = session.cardId.replace(/^demo-/, '').slice(-5).toUpperCase();

  // Colour: hue and brightness drive the answer; the default colour counts as an answer.
  const col = answers.color?.color;
  const hue = col?.hex ? hexToHue(col.hex) : 232;
  const lit = Math.round(LIT_MIN + (col?.brightness ?? (46 - LIT_MIN) / (LIT_MAX - LIT_MIN)) * (LIT_MAX - LIT_MIN));
  const starColor = `hsl(${hue} 80% ${Math.min(88, lit + 28)}%)`;
  const ink = `hsl(${hue} 75% ${Math.max(45, lit + 12)}%)`;
  const setColor = (h: number, l: number, name = col?.name ?? '') => set('color', { color: { hex: hslToHex(h, 72, l), brightness: (l - LIT_MIN) / (LIT_MAX - LIT_MIN), name } });

  // The thread step starts on "Open to anything", as in the design.
  const focus = answers.focus ?? { questionId: 'focus', choice: OPEN_TO_ANYTHING, themes: [] };
  const ok = q.kind === 'color' || q.kind === 'themes' || isAnswered(q, a);

  const finish = async (given: CalibrationAnswers) => {
    setBusy(true);
    let final = given;
    const exp = final.expression;
    if (exp && !exp.skipped) final = { ...final, expression: exp.mode === 'sound' ? { ...exp, image: undefined } : { ...exp, sound: undefined } };
    // The "Charting your constellation…" screen always gets its moment, even when the route is ready at once (demo mode).
    const [result] = await Promise.all([generateRoute(final, session.cardId), new Promise((r) => setTimeout(r, CHARTING_MIN_MS))]);
    if (result.error) console.warn('Route fell back:', result.error);
    // Privacy: the selfie is used once for the route and never stored.
    const stored = structuredClone(final);
    for (const x of Object.values(stored)) if (x.mode === 'face' || x.mode === 'selfie' || x.mode === 'pose') delete x.image;
    updateActive((s) => {
      s.calibration = stored;
      s.phase = 'routed';
      s.route = result.stops;
      s.routeSource = result.source;
      s.routeIntro = result.intro;
      s.persona = result.persona;
    });
    navigate('/thread');
  };

  const next = () => {
    let final = answers;
    if (q.kind === 'color' && !col) { final = { ...final, color: { questionId: 'color', color: { hex: hslToHex(hue, 72, lit), brightness: (lit - LIT_MIN) / (LIT_MAX - LIT_MIN), name: '' } } }; setAnswers(final); }
    if (q.kind === 'themes' && !answers.focus) { final = { ...final, focus }; setAnswers(final); }
    if (last) finish(final); else go(step + 1);
  };

  if (busy) {
    // 12-loading.html
    return (
      <div className="scr" style={{ padding: 0, justifyContent: 'center' }} role="status">
        <h2 className="qq" style={{ margin: '12px 26px 0' }}>Charting your constellation…</h2>
        <div style={{ position: 'relative', height: 400, marginTop: 8, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: '50%', top: '56%', width: 0, height: 0 }}>
            {FLY.map((c, i) => (
              <div key={i} style={{ position: 'absolute', left: -95, top: -95, width: 190, height: 190, opacity: 0, transformOrigin: '50% 50%', animation: `fly 5.4s ${(-0.9 * i).toFixed(2)}s cubic-bezier(.3,.7,.2,1) infinite` }}>
                <div style={{ width: 190, height: 190, boxSizing: 'border-box', borderRadius: 12, background: `${flyWorks[i]?.image ? `center/cover url(${flyWorks[i].image}),` : ''}radial-gradient(circle at 30% 28%,${c[0]} 0%,${c[1]} 38%,${c[2]} 100%)`, boxShadow: '0 10px 24px rgba(0,0,0,.55)', border: '1px solid rgba(255,255,255,.18)' }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const mode = a?.skipped ? undefined : a?.mode === 'face' || a?.mode === 'sound' ? a.mode : undefined;
  const pick = (m: 'face' | 'sound' | 'skip') => {
    setAnswers((x) => ({ ...x, expression: m === 'skip' ? { questionId: 'expression', skipped: true } : { ...x.expression, questionId: 'expression', mode: m, skipped: false } }));
    if (m === 'skip') go(step + 1); // nothing to show for a skip: straight to the next question
  };

  return (
    <>
      <StepBar step={step} total={QUESTIONS.length} onBack={() => (step > 0 ? go(step - 1) : navigate('/'))} />
      {zoom && q.kind === 'trace' && (
        <button type="button" aria-label="Close the closer look" onClick={() => setZoom(false)}
          style={{ position: 'absolute', inset: 0, zIndex: 30, border: 0, padding: 16, background: 'rgba(3,4,10,.96)', cursor: 'zoom-out', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, animation: 'enter .4s both' }}>
          {findOk && findWork?.image
            ? <img src={findWork.image} alt="" style={{ maxWidth: '100%', maxHeight: '78%', objectFit: 'contain', borderRadius: 10, transform: `rotate(${a?.rotation ?? 0}deg)` }} />
            : <svg width="340" height="340" viewBox="0 0 220 220" aria-hidden style={{ transform: `rotate(${a?.rotation ?? 0}deg)` }}><path d={FIND_DOTS} stroke="#ECEFF6" strokeWidth="1.8" strokeLinecap="round" /><path d={FIND_SQUARES} fill="#ffffff" /></svg>}
          <span style={{ font: `400 10px ${MONO}`, letterSpacing: '.1em', color: 'rgba(200,222,255,.7)' }}>TAP TO CLOSE</span>
        </button>
      )}
      <div className="scr" key={step}>
        <h2 className="qq">{q.prompt}</h2>

        {q.kind === 'color' && (
          <>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'relative', width: 230, height: 230, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div aria-hidden style={{ position: 'absolute', left: -45, top: -45, width: 320, height: 320, borderRadius: '50%', pointerEvents: 'none', background: `radial-gradient(circle,hsla(${hue},85%,${Math.min(80, lit + 10)}%,.5) 0%,hsla(${hue},80%,${lit}%,.2) 36%,hsla(${hue},80%,${lit}%,0) 68%)` }} />
                <svg role="img" aria-label="Your star" width="230" height="230" viewBox="0 0 230 230" style={{ position: 'relative', overflow: 'visible', animation: 'float 5s ease-in-out infinite' }}>
                  <g transform="rotate(-13 115 100)">
                    <path d="M-13 100A128 40 0 0 1 243 100" fill="none" stroke={starColor} strokeWidth="5" strokeOpacity=".35" />
                    <path d="M-13 100A128 40 0 0 1 243 100" fill="none" stroke="#ffffff" strokeOpacity=".4" strokeWidth="1.2" />
                    <path d="M-13 100A128 40 0 0 1 243 100" pathLength={1} fill="none" stroke="#ffffff" strokeOpacity=".6" strokeWidth="5" strokeLinecap="round" style={{ strokeDasharray: '.001 .999', animation: 'draw 4s linear infinite reverse' }} />
                  </g>
                  <path d="M126 13L145 49L209 43L165 93L177 141L129 127L21 217L71 105L21 75L97 59Z" fill="none" stroke={starColor} strokeOpacity=".12" strokeWidth="30" strokeLinejoin="round" />
                  <path d="M126 13L145 49L209 43L165 93L177 141L129 127L21 217L71 105L21 75L97 59Z" fill="none" stroke={starColor} strokeOpacity=".2" strokeWidth="18" strokeLinejoin="round" />
                  <path d="M126 13L145 49L209 43L165 93L177 141L129 127L21 217L71 105L21 75L97 59Z" fill={starColor} stroke={starColor} strokeWidth="8" strokeLinejoin="round" style={{ transition: 'all .5s' }} />
                  <g transform="rotate(-13 115 100)">
                    <path d="M-13 100A128 40 0 0 0 243 100" fill="none" stroke={starColor} strokeWidth="5" strokeOpacity=".45" />
                    <path d="M-13 100A128 40 0 0 0 243 100" fill="none" stroke="#ffffff" strokeOpacity=".6" strokeWidth="1.4" />
                    <path d="M-13 100A128 40 0 0 0 243 100" pathLength={1} fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" style={{ strokeDasharray: '.001 .999', animation: 'draw 4s linear infinite' }} />
                  </g>
                </svg>
                <input className="line" aria-label="Name your color" placeholder="Name your color" value={col?.name ?? ''} onChange={(e) => setColor(hue, lit, e.target.value)}
                  style={{ position: 'absolute', left: 15, bottom: -40, width: 200, textAlign: 'center', borderBottom: 0, font: '500 17px var(--font-display)' }} />
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: 34 }}>
              <label className="eye" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>color
                <input type="range" min={0} max={360} value={hue} onChange={(e) => setColor(+e.target.value, lit)} style={{ ['--trk' as string]: 'linear-gradient(90deg,#ff6b6b,#ffd56b,#6bff9e,#6be3ff,#6b7bff,#ff6bf0,#ff6b6b)' }} />
              </label>
              <label className="eye" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>brightness
                <input type="range" min={LIT_MIN} max={LIT_MAX} value={lit} onChange={(e) => setColor(hue, +e.target.value)} style={{ ['--trk' as string]: `linear-gradient(90deg,#000,hsl(${hue} 72% 46%),#fff)` }} />
              </label>
            </div>
            <button className="cbtn" style={{ marginTop: 34 }} onClick={next}>Next</button>
          </>
        )}

        {q.kind === 'text' && (
          <>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div className="gl" style={{ ...TERMINAL, width: '100%', boxSizing: 'border-box', borderRadius: 18, padding: '16px 18px 22px', boxShadow: 'inset 0 0 40px rgba(120,160,255,.08)' }}>
                <Scanlines />
                <p style={{ margin: 0, display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(200,222,255,.55)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Led />MoMA · LISTENING</span><span>CARD {cardNo}</span>
                </p>
                <label style={{ position: 'relative', margin: '18px 0 0', display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, font: `500 32px/1 ${MONO}`, color: 'rgba(200,222,255,.5)' }}>&gt;
                  <input aria-label="Your word" placeholder="type a word" autoComplete="off" autoCapitalize="off" spellCheck={false} value={a?.text ?? ''} onChange={(e) => set(q.id, { text: e.target.value })}
                    style={{ flex: 1, minWidth: 0, height: 60, background: 'none', border: 0, outline: 'none', padding: 0, font: `500 32px/1 ${MONO}`, color: '#e4f1ff', caretColor: '#cfe6ff', textShadow: '0 0 14px rgba(150,195,255,.75)', textTransform: 'uppercase', letterSpacing: '.04em' }} />
                </label>
              </div>
              <p className="eye" style={{ margin: '22px 0 0' }}>suggestions</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                {WISH_IDEAS.map((w) => <button key={w} type="button" className="gbtn" onClick={() => set(q.id, { text: w })}>{w}</button>)}
              </div>
            </div>
            <button className="cbtn" style={{ marginTop: 24 }} disabled={!ok} onClick={next}>Next</button>
          </>
        )}

        {q.kind === 'drawing' && (
          <>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10 }}>
              <DrawArea color={ink} onChange={(img) => set(q.id, { image: img })} />
            </div>
            <button className="cbtn" style={{ marginTop: 16 }} disabled={!ok} onClick={next}>Next</button>
          </>
        )}

        {q.kind === 'trace' && (
          <>
            <div style={{ flex: 1, minHeight: 186, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
              <button type="button" aria-label="Look closer at the image" onClick={() => setZoom(true)} style={{ padding: 0, border: 0, background: 'none', cursor: 'zoom-in', lineHeight: 0 }}>
                <svg role="img" aria-label={findOk ? 'An artwork from MoMA’s collection' : 'A field of stars'} width="180" height="180" viewBox="0 0 220 220" style={{ transform: `rotate(${a?.rotation ?? 0}deg)`, transition: 'transform 1.1s cubic-bezier(.16,.8,.24,1)' }}>
                  <defs><clipPath id="findClip"><rect x="2.5" y="2.5" width="215" height="215" rx="17.5" /></clipPath></defs>
                  <rect x="2" y="2" width="216" height="216" rx="18" fill="#070914" />
                  {findOk && findWork?.image ? (
                    <image href={findWork.image} x="2" y="2" width="216" height="216" preserveAspectRatio="xMidYMid slice" clipPath="url(#findClip)" style={{ animation: 'enter .8s both' }} />
                  ) : (
                    <>
                      <circle cx="110" cy="110" r="84" fill="none" stroke="#ECEFF6" strokeOpacity=".1" strokeDasharray="1 5" />
                      <path d="M110 4V216M4 110H216" stroke="#ECEFF6" strokeOpacity=".06" />
                      <path d={FIND_DOTS} stroke="#ECEFF6" strokeWidth="1.8" strokeLinecap="round" />
                      <path d={FIND_SQUARES} fill="#ffffff" />
                    </>
                  )}
                  <rect x="2" y="2" width="216" height="216" rx="18" fill="none" stroke="url(#iri)" strokeOpacity=".6" />
                </svg>
              </button>
              <button aria-label="Look closer at the image" type="button" className="gl" onClick={() => setZoom(true)}
                style={{ position: 'absolute', left: 0, bottom: 4, width: 44, height: 44, borderRadius: '50%', color: '#ECEFF6', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20M10.5 8v5M8 10.5h5" /></svg>
              </button>
              <button aria-label="Rotate image" type="button" className="gl" onClick={() => setAnswers((x) => ({ ...x, [q.id]: { ...x[q.id], questionId: q.id, artworkId: findOk ? findWork?.id : undefined, rotation: (x[q.id]?.rotation ?? 0) + 90 } }))}
                style={{ position: 'absolute', right: 0, bottom: 4, width: 44, height: 44, borderRadius: '50%', color: '#ECEFF6', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" /></svg>
              </button>
            </div>
            <input className="line" aria-label="What do you see?" placeholder="I see…" maxLength={80} value={a?.text ?? ''} style={{ marginTop: 12, flex: 'none' }}
              onChange={(e) => { const text = e.target.value; set(q.id, { text, choice: FIND_OPTIONS.find((o) => o.label.toLowerCase() === text.trim().toLowerCase())?.id, artworkId: findOk ? findWork?.id : undefined }); }} />
            <p className="eye" style={{ marginTop: 16 }}>or pick a suggestion</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {FIND_OPTIONS.map((o) => {
                const on = a?.choice === o.id;
                return (
                  <button key={o.id} type="button" className="gbtn" aria-pressed={on} onClick={() => set(q.id, { choice: o.id, text: o.label, artworkId: findOk ? findWork?.id : undefined })}
                    style={{ minHeight: 38, ...(on ? { color: '#070914', background: '#a9c2ff', borderColor: '#a9c2ff' } : null) }}>{o.label}</button>
                );
              })}
            </div>
            {/* Once they answer, say what they were looking at. */}
            <div style={{ flex: 'none', minHeight: 54, padding: '16px 0 18px', boxSizing: 'content-box' }}>
              {ok && findOk && findWork && (
                <div style={{ animation: 'enter .6s both' }}>
                  <p className="eye" style={{ margin: 0 }}>you were looking at</p>
                  <p style={{ margin: '8px 0 0', font: '400 13px/1.45 var(--font-body)', color: 'rgba(236,239,246,.82)' }}>
                    <span style={{ color: '#ECEFF6', fontWeight: 500 }}>{findWork.title}</span>, {findWork.date}<br />{findWork.artist}
                  </p>
                </div>
              )}
            </div>
            <button className="cbtn" disabled={!ok} onClick={next}>Next</button>
          </>
        )}

        {q.kind === 'express' && (
          <>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14 }}>
              <div className="gl" style={{ ...TERMINAL, height: 368, borderRadius: 22 }}>
                <Scanlines />
                {mode === 'face' && <FaceCam image={a?.image} onImage={(image) => set(q.id, { mode: 'face', image })} />}
                {mode === 'sound' && <Recorder sound={a?.sound} onSound={(s) => set(q.id, { mode: 'sound', sound: s })} />}
                <div style={{ position: 'absolute', left: 10, right: 10, bottom: 10, display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 6 }}>
                  {(['face', 'sound', 'skip'] as const).map((m) => (
                    <button key={m} type="button" aria-pressed={m === 'skip' ? !!a?.skipped : mode === m} style={TILE(m === 'skip' ? !!a?.skipped : mode === m, !mode)} onClick={() => pick(m)}>
                      <svg width={mode ? 26 : 48} height={mode ? 26 : 48} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[m]} /></svg>{m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ height: 18 }} />
            <button className="cbtn" disabled={!(a?.skipped || isAnswered(q, a))} onClick={next}>Next</button>
          </>
        )}

        {q.kind === 'themes' && (
          <>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div className="gl" style={{ ...TERMINAL, borderRadius: 22, padding: 12, display: 'flex', flexDirection: 'column', gap: 22 }}>
                <button type="button" aria-pressed={focus.choice === OPEN_TO_ANYTHING} onClick={() => setAnswers((x) => ({ ...x, focus: { questionId: 'focus', choice: OPEN_TO_ANYTHING, themes: [] } }))}
                  style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14, padding: '20px 18px', borderRadius: 16, border: '1px solid transparent', color: '#e4f1ff', cursor: 'pointer', textAlign: 'left', transition: 'all .4s',
                    background: focus.choice === OPEN_TO_ANYTHING ? 'linear-gradient(rgba(14,17,32,.92),rgba(14,17,32,.92)) padding-box,linear-gradient(#a9c2ff,#a9c2ff) border-box' : 'linear-gradient(rgba(255,255,255,.035),rgba(255,255,255,.035)) padding-box,linear-gradient(rgba(236,239,246,.12),rgba(236,239,246,.12)) border-box',
                    boxShadow: focus.choice === OPEN_TO_ANYTHING ? '0 0 44px rgba(150,170,255,.3)' : 'none' }}>
                  <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden style={{ filter: 'drop-shadow(0 0 6px #a9c2ff)' }}><path d={SPARKLE_24} fill="#ffffff" /></svg>
                  <span style={{ font: `500 14px ${MONO}`, textTransform: 'uppercase', letterSpacing: '.06em' }}>Open to anything</span>
                </button>
                <p style={{ position: 'relative', margin: '0 6px -8px', fontSize: 10, color: 'rgba(200,222,255,.7)' }}>OR LET ONE STAR GUIDE YOU</p>
                <div style={{ position: 'relative', height: 196, width: 338, marginLeft: -12 }}>
                  <svg aria-hidden width="338" height="200" viewBox="0 0 334 200" style={{ position: 'absolute', left: 0, top: 14 }}>
                    <path d="M30 34L120 14L220 44L300 24M60 128L170 150L280 116" fill="none" stroke="#ECEFF6" strokeOpacity=".1" />
                  </svg>
                  {THEME_OPTIONS.map((t) => {
                    const on = !!focus.themes?.includes(t.id);
                    return (
                      <button key={t.id} type="button" aria-pressed={on} onClick={() => setAnswers((x) => ({ ...x, focus: { questionId: 'focus', choice: 'theme', themes: [t.id] } }))}
                        style={{ position: 'absolute', left: t.x, top: t.y, width: 96, minHeight: 50, marginLeft: -48, background: 'none', border: 0, padding: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, color: on ? '#ffffff' : 'rgba(200,222,255,.6)', font: `500 10px ${MONO}`, textTransform: 'uppercase', letterSpacing: '.06em', transition: 'color .4s' }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden style={{ transform: `scale(${on ? 1.7 : 1})`, filter: on ? 'drop-shadow(0 0 8px #a9c2ff)' : 'none', transition: 'all .5s' }}><path d={SPARKLE_24} fill={on ? '#ffffff' : '#cfe0ff'} /></svg>{t.id}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <button className="cbtn" onClick={next}>Find my works</button>
          </>
        )}
      </div>
    </>
  );
}
