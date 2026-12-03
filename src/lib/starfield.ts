/* Invisible Thread — background starfield and colour helpers (ported from the style kit's starfield.js). */

// Same seeded generator as the prototype, so the sky is identical on every load.
export function buildSky(width: number, height: number, seed = 91) {
  let r = seed;
  const R = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  let s1 = '', s2 = '', s3 = '', ln = '';
  const br: [number, number][] = [];
  for (let k = 0; k < 170; k++) {
    const x = (R() * width).toFixed(1), y = (R() * height).toFixed(1), z = R();
    const d = `M${x} ${y}h.01`;
    if (z < 0.72) s1 += d; else if (z < 0.94) s2 += d; else s3 += d;
  }
  for (let k = 0; k < 26; k++) br.push([+(R() * width).toFixed(1), +(R() * height).toFixed(1)]);
  for (let k = 0; k < br.length - 1; k++) {
    if (k % 5 === 4) continue;
    const a = br[k], b = br[k + 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 230) {
      ln += `M${a.join(' ')}L${b.join(' ')}`;
      s3 += `M${a.join(' ')}h.01M${b.join(' ')}h.01`;
    }
  }
  return { small: s1, medium: s2, large: s3, lines: ln };
}

/** Colours derived from the hue (0–360) and brightness (12–82) sliders. */
export function moodColors(hue: number, lit: number) {
  return {
    star: `hsl(${hue} 80% ${Math.min(88, lit + 28)}%)`,
    glow: `hsla(${hue},80%,${lit}%,.45)`,
    orb: `radial-gradient(circle at 34% 30%,hsl(${hue} 85% ${Math.min(94, lit + 34)}%) 0%,hsl(${hue} 72% ${lit}%) 42%,hsl(${hue} 60% ${Math.max(3, lit - 34)}%) 100%)`,
    brightnessTrack: `linear-gradient(90deg,#000,hsl(${hue} 72% 46%),#fff)`,
  };
}
export const HUE_TRACK = 'linear-gradient(90deg,#ff6b6b,#ffd56b,#6bff9e,#6be3ff,#6b7bff,#ff6bf0,#ff6b6b)';

export function hslToHex(h: number, s: number, l: number): string {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
  return `#${f(0)}${f(8)}${f(4)}`;
}
export function hexToHue(hex: string): number {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 232;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}
