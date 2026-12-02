import { useId } from 'react';

/**
 * On-screen card: brushed aluminum, 2.5 × 3 in (63.5 × 76.2 mm), drawn in mm so
 * the same coordinate system can later feed the laser export.
 * Phase 1: a static preview with a few engraved dot-matrix stars.
 */
export const CARD_W = 63.5;
export const CARD_H = 76.2;
export const CARD_RADIUS = 3;

interface Props {
  /** Engraving markup in mm (e.g. from buildConstellation / buildCollage). */
  engraving?: string;
  /** Extra on-screen-only markup (e.g. faint upcoming stars). */
  overlay?: string;
  label?: string;
}

export function AluminumCard({ engraving = '', overlay = '', label = 'Your aluminum card' }: Props) {
  const uid = useId().replace(/:/g, '');
  const brush = `brush-${uid}`;
  const metal = `metal-${uid}`;
  const engrave = `engrave-${uid}`;
  const emboss = `emboss-${uid}`;

  return (
    <svg viewBox={`0 0 ${CARD_W} ${CARD_H}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={metal} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4f4f2" />
          <stop offset="0.22" stopColor="#c9cbcc" />
          <stop offset="0.45" stopColor="#eef0f0" />
          <stop offset="0.7" stopColor="#aeb1b3" />
          <stop offset="1" stopColor="#e3e5e5" />
        </linearGradient>
        {/* Horizontal brushed grain */}
        <filter id={brush} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 1.6" numOctaves="2" seed="7" />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.18" />
          </feComponentTransfer>
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        {/* Engraved: dark core with a light lip below */}
        <filter id={engrave} x="-50%" y="-50%" width="200%" height="200%">
          <feOffset dy="0.25" in="SourceAlpha" result="lip" />
          <feFlood floodColor="#fff" floodOpacity="0.8" />
          <feComposite in2="lip" operator="in" result="lipLight" />
          <feMerge>
            <feMergeNode in="lipLight" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {/* Embossed relief for the border */}
        <filter id={emboss}>
          <feGaussianBlur in="SourceAlpha" stdDeviation="0.4" result="b" />
          <feSpecularLighting in="b" surfaceScale="2" specularConstant="0.9" specularExponent="18" lightingColor="#fff" result="s">
            <fePointLight x="-40" y="-60" z="80" />
          </feSpecularLighting>
          <feComposite in="s" in2="SourceAlpha" operator="in" result="sl" />
          <feComposite in="SourceGraphic" in2="sl" operator="arithmetic" k1="0" k2="1" k3="0.7" k4="0" />
        </filter>
      </defs>

      <rect width={CARD_W} height={CARD_H} rx={CARD_RADIUS} fill={`url(#${metal})`} />
      <rect width={CARD_W} height={CARD_H} rx={CARD_RADIUS} fill="#888" filter={`url(#${brush})`} />
      <rect x="2.5" y="2.5" width={CARD_W - 5} height={CARD_H - 5} rx="2" fill="none" stroke="#b9bcbe" strokeWidth="0.8" filter={`url(#${emboss})`} />

      {/* NFC tag hint */}
      <circle cx={CARD_W - 8} cy={CARD_H - 8} r="3" fill="none" stroke="#9a9d9f" strokeWidth="0.3" strokeDasharray="0.6 0.6" />

      <g
        filter={`url(#${engrave})`}
        fill="none"
        stroke="#1d1f21"
        strokeWidth={0.12}
        strokeLinecap="round"
        dangerouslySetInnerHTML={{ __html: engraving.replaceAll('#000000', '#1d1f21').replaceAll('#000', '#1d1f21') }}
      />
      <g dangerouslySetInnerHTML={{ __html: overlay }} />
    </svg>
  );
}
