import { useState, type CSSProperties, type ReactNode } from 'react';
import { STAR_OUTLINE } from './chromeStarShape';
import { constellationPoints } from './ui';

/**
 * The keepsake as it will be engraved: a shooting-star keychain in brushed metal.
 * Front: the visitor's constellation, in engraved dots. Back: one to three of their
 * works, engraved across the whole star. Drawn in SVG; tap to turn it over.
 */
const STAR_D = `M${STAR_OUTLINE.map(([x, y]) => `${(x * 100).toFixed(1)} ${(-y * 100).toFixed(1)}`).join('L')}Z`;
const HOLE: [number, number] = [8.6, -87];
const VIEW = '-104 -150 208 256';
const BODY: [number, number] = [6, -12]; // middle of the star's body

function Metal({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f4f5f7" /><stop offset=".3" stopColor="#c9cdd3" /><stop offset=".52" stopColor="#e7e9ec" /><stop offset=".78" stopColor="#b9bdc4" /><stop offset="1" stopColor="#dfe2e6" />
      </linearGradient>
      <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" /><stop offset=".45" stopColor="#8d929b" /><stop offset=".6" stopColor="#e9ebee" /><stop offset="1" stopColor="#7c818a" />
      </linearGradient>
      <pattern id={`${id}b`} width="208" height="1.6" patternUnits="userSpaceOnUse"><rect width="208" height=".5" fill="#ffffff" opacity=".22" /><rect y=".8" width="208" height=".3" fill="#5d626b" opacity=".12" /></pattern>
      <clipPath id={`${id}c`}><path d={STAR_D} /></clipPath>
      <filter id={`${id}e`} colorInterpolationFilters="sRGB">
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer><feFuncR type="linear" slope="1.7" intercept="-.3" /><feFuncG type="linear" slope="1.7" intercept="-.3" /><feFuncB type="linear" slope="1.7" intercept="-.3" /></feComponentTransfer>
      </filter>
    </defs>
  );
}

function Ring({ id }: { id: string }) {
  return (
    <g fill="none">
      <circle cx={HOLE[0]} cy={HOLE[1] - 34} r="19" stroke={`url(#${id}r)`} strokeWidth="5" />
      <ellipse cx={HOLE[0]} cy={HOLE[1] - 8} rx="3.4" ry="8" stroke={`url(#${id}r)`} strokeWidth="2" />
    </g>
  );
}

function Plate({ id, children }: { id: string; children?: ReactNode }) {
  return (
    <>
      <path d={STAR_D} fill={`url(#${id}m)`} stroke="#8b9099" strokeWidth="1.2" strokeLinejoin="round" />
      <path d={STAR_D} fill={`url(#${id}b)`} />
      {children}
      <path d={STAR_D} fill="none" stroke="#ffffff" strokeOpacity=".7" strokeWidth=".6" transform="translate(-.5 -.5)" />
      <circle cx={HOLE[0]} cy={HOLE[1]} r="3.3" fill="#05060c" stroke="#7d828b" strokeWidth=".6" />
    </>
  );
}

/** Front: the constellation, engraved as dots (stars are dotted crosses, lines are dotted). */
export function KeychainFront({ stars }: { stars: number }) {
  const id = 'kf';
  const pts = constellationPoints(stars).map(([x, y]) => [BODY[0] + (x / 342 - 0.5) * 60, BODY[1] + (y / 370 - 0.5) * 64] as [number, number]);
  const arms = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return (
    <svg viewBox={VIEW} width="100%" height="100%" role="img" aria-label="Front of the star keychain, engraved with your constellation">
      <Metal id={id} />
      <Plate id={id}>
        <path d={'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')} fill="none" stroke="#14161c" strokeWidth="1.15" strokeLinecap="round" strokeDasharray=".01 2.6" />
        {pts.map(([x, y], i) => (
          <g key={i} fill="#14161c">
            <circle cx={x} cy={y} r="2.1" />
            {arms.flatMap(([dx, dy], a) => [1, 2, 3].map((k) => <circle key={`${a}${k}`} cx={x + dx * (2.4 + k * 1.9)} cy={y + dy * (2.4 + k * 1.9)} r={0.75 - k * 0.1} />))}
            {[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([dx, dy], a) => <circle key={a} cx={x + dx * 2.6} cy={y + dy * 2.6} r=".5" />)}
          </g>
        ))}
        {/* NFC mark near the tail */}
        <g transform="translate(-66 66)" fill="none" stroke="#3a3d45" strokeWidth=".9" strokeLinecap="round">
          <rect x="-5" y="-5" width="10" height="10" rx="2.4" />
          <path d="M-2.2 -1.6Q-1 0 -2.2 1.6M-.2 -2.6Q1.6 0 -.2 2.6M1.8 -3.4Q4 0 1.8 3.4" />
        </g>
      </Plate>
      <Ring id={id} />
    </svg>
  );
}

/** Back: one to three works engraved across the star, each in its own slice. */
export function KeychainBack({ images }: { images: string[] }) {
  const id = 'kb', n = Math.min(3, images.length);
  const R = 320, a0 = n === 2 ? -62 : -90;
  const ray = (deg: number): [number, number] => [BODY[0] + R * Math.cos((deg * Math.PI) / 180), BODY[1] + R * Math.sin((deg * Math.PI) / 180)];
  return (
    <svg viewBox={VIEW} width="100%" height="100%" role="img" aria-label={`Back of the star keychain, engraved with ${n === 1 ? 'one of your works' : `${n} of your works`}`}>
      <Metal id={id} />
      <defs>
        {images.slice(0, n).map((_, i) => {
          const s = a0 + (360 / n) * i, e = s + 360 / n, m = (s + e) / 2;
          return <clipPath key={i} id={`${id}s${i}`}><path d={n === 1 ? 'M-200 -200H200V200H-200Z' : `M${BODY[0]} ${BODY[1]}L${ray(s).join(' ')}L${ray(m).join(' ')}L${ray(e).join(' ')}Z`} /></clipPath>;
        })}
      </defs>
      <Plate id={id}>
        <g clipPath={`url(#${id}c)`}>
          <path d={STAR_D} fill="#1b1d23" opacity=".9" />
          {images.slice(0, n).map((src, i) => {
            const m = ((a0 + (360 / n) * (i + 0.5)) * Math.PI) / 180, off = n === 1 ? 0 : 34;
            const cx = (n === 1 ? 0 : BODY[0]) + off * Math.cos(m), cy = (n === 1 ? 0 : BODY[1]) + off * Math.sin(m), size = n === 1 ? 204 : 150;
            return (
              <g key={i} clipPath={`url(#${id}s${i})`}>
                {/* Mirrored here because the back face is seen turned over. */}
                <image href={src} x={-size / 2} y={-size / 2} width={size} height={size} preserveAspectRatio="xMidYMid slice" filter={`url(#${id}e)`} transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(-1 1)`} style={{ mixBlendMode: 'screen' }} opacity=".92" />
              </g>
            );
          })}
          {n > 1 && images.slice(0, n).map((_, i) => { const [x, y] = ray(a0 + (360 / n) * i); return <path key={i} d={`M${BODY[0]} ${BODY[1]}L${x} ${y}`} stroke="#d9dce1" strokeWidth="1.4" />; })}
          <path d={STAR_D} fill={`url(#${id}b)`} opacity=".7" />
        </g>
      </Plate>
      <Ring id={id} />
    </svg>
  );
}

/** Two faces that turn over like a real object. Tap (or pass `side`) to flip. */
export function Flip({ front, back, side, onFlip, width, style }: { front: ReactNode; back: ReactNode; side?: 'front' | 'back'; onFlip?: () => void; width: number; style?: CSSProperties }) {
  const [own, setOwn] = useState<'front' | 'back'>('front');
  const showing = side ?? own;
  // The shadow sits on each face: a filter on the turning element would flatten the 3D flip.
  const face: CSSProperties = { position: 'absolute', inset: 0, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', filter: 'drop-shadow(0 14px 22px rgba(0,0,0,.5))' };
  return (
    <button type="button" aria-label={`Keychain, ${showing} side. Tap to turn it over.`} onClick={() => (onFlip ? onFlip() : setOwn(showing === 'front' ? 'back' : 'front'))}
      style={{ width, height: (width * 256) / 208, padding: 0, border: 0, background: 'none', cursor: 'pointer', perspective: 900, ...style }}>
      <div style={{ position: 'relative', width: '100%', height: '100%', transformStyle: 'preserve-3d', transition: 'transform 1.1s cubic-bezier(.3,.7,.2,1)', transform: `rotateY(${showing === 'back' ? 180 : 0}deg)` }}>
        <div style={face}>{front}</div>
        <div style={{ ...face, transform: 'rotateY(180deg)' }}>{back}</div>
      </div>
    </button>
  );
}

/** The fixed keychain from the reveal film (demo mode): photographs of both sides. */
export function DemoFaces(): { front: ReactNode; back: ReactNode } {
  const img: CSSProperties = { width: '100%', height: '100%', objectFit: 'contain' };
  const base = import.meta.env.BASE_URL;
  return {
    front: <img src={`${base}art/demo-keychain-front.webp`} alt="Front of the star keychain: a constellation" style={img} />,
    back: <img src={`${base}art/demo-keychain-back.webp`} alt="Back of the star keychain: an engraved artwork" style={{ ...img, transform: 'scaleX(-1)' }} />,
  };
}
