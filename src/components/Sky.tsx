import { useMemo } from 'react';
import { buildSky } from '../lib/starfield';

/** The kit's starfield, fixed behind every screen. */
export function Sky() {
  const sky = useMemo(() => buildSky(430, 900), []);
  return (
    <svg className="sky" aria-hidden viewBox="0 0 430 900" preserveAspectRatio="xMidYMid slice">
      <path d={sky.lines} fill="none" stroke="#fff" strokeOpacity=".07" strokeWidth=".6" />
      <path d={sky.small} stroke="#fff" strokeOpacity=".28" strokeWidth="1" strokeLinecap="round" />
      <path d={sky.medium} stroke="#fff" strokeOpacity=".45" strokeWidth="1.5" strokeLinecap="round" />
      <path d={sky.large} stroke="#fff" strokeOpacity=".6" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** An icon from the kit's inline sprite (index.html). Line icons follow the text colour. */
export function Icon({ name, size = 16, fill, className }: { name: string; size?: number; fill?: string; className?: string }) {
  return <svg width={size} height={size} aria-hidden fill={fill} className={className}><use href={`#it-${name}`} /></svg>;
}
