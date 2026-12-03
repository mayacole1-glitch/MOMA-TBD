import { useEffect, useRef, useState } from 'react';
import { shrinkImage } from '../lib/media';

/**
 * Front-camera selfie inside the page: live preview, shutter, retake.
 * Falls back to the phone's own camera (file input) if the browser can't open
 * the camera or the visitor declines permission.
 * The photo is a small JPEG data URL (≈384 px), used once to build the route.
 */
export function SelfieCamera({ value, onChange }: { value?: string; onChange: (dataUrl: string | undefined) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<'idle' | 'starting' | 'live' | 'fallback'>('idle');

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(() => stop, []);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return setState('fallback');
    setState('starting');
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 } }, audio: false });
      setState('live');
      requestAnimationFrame(() => {
        if (video.current && stream.current) {
          video.current.srcObject = stream.current;
          video.current.play().catch(() => undefined);
        }
      });
    } catch {
      setState('fallback');
    }
  };

  const snap = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const size = Math.min(v.videoWidth, v.videoHeight); // square crop from the centre
    const out = 384;
    const c = document.createElement('canvas');
    c.width = c.height = out;
    const g = c.getContext('2d')!;
    g.translate(out, 0); // mirror, so the photo matches what they saw
    g.scale(-1, 1);
    g.drawImage(v, (v.videoWidth - size) / 2, (v.videoHeight - size) / 2, size, size, 0, 0, out, out);
    onChange(c.toDataURL('image/jpeg', 0.8));
    stop();
    setState('idle');
  };

  const box = { width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' as const, borderRadius: 12, background: '#111' };

  if (value) {
    return (
      <div className="stack">
        <img src={value} alt="Your selfie" style={box} />
        <button type="button" className="btn btn--ghost" onClick={() => { onChange(undefined); start(); }}>Retake</button>
      </div>
    );
  }
  if (state === 'live' || state === 'starting') {
    return (
      <div className="stack">
        <video ref={video} playsInline muted style={{ ...box, transform: 'scaleX(-1)' }} aria-label="Camera preview" />
        <button type="button" className="btn btn--primary" onClick={snap} disabled={state !== 'live'}>Take photo</button>
      </div>
    );
  }
  if (state === 'fallback') {
    return (
      <label className="btn btn--primary" style={{ textAlign: 'center' }}>
        Open camera
        <input type="file" accept="image/*" capture="user" style={{ display: 'none' }}
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) onChange(await shrinkImage(f, 384)); }} />
      </label>
    );
  }
  return <button type="button" className="btn btn--primary" onClick={start}>Take a selfie</button>;
}
