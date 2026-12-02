/**
 * Runtime configuration.
 *
 * Demo mode: add ?demo=1 to the URL (before or after the #). It sticks for the
 * browser tab (sessionStorage) so it survives navigation; ?demo=0 turns it off.
 * In demo mode the app uses canned Claude responses and a fake second visitor,
 * so the presentation works with no network.
 */

const DEMO_KEY = 'it:demo';

function readFlag(): string | null {
  const fromSearch = new URLSearchParams(window.location.search).get('demo');
  const hashQuery = window.location.hash.split('?')[1] ?? '';
  const fromHash = new URLSearchParams(hashQuery).get('demo');
  return fromHash ?? fromSearch;
}

export function initDemoFlag() {
  const flag = readFlag();
  if (flag === '1') sessionStorage.setItem(DEMO_KEY, '1');
  if (flag === '0') sessionStorage.removeItem(DEMO_KEY);
}

export const isDemo = () => sessionStorage.getItem(DEMO_KEY) === '1';

export function setDemo(on: boolean) {
  if (on) sessionStorage.setItem(DEMO_KEY, '1');
  else sessionStorage.removeItem(DEMO_KEY);
}

/** Public URL of the Cloudflare Worker proxy. Never holds a secret. */
export const WORKER_URL: string = import.meta.env.VITE_WORKER_URL ?? '';

/** Live Claude calls give up and use precomputed results after this long. */
export const CLAUDE_TIMEOUT_MS = 8000;

/** Completed stops needed before the blind box unlocks. */
export const REVEAL_THRESHOLD = 5;
