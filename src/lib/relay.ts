/**
 * Two-phone demo link. One phone runs the visitor's app; a second phone stands in for
 * the NFC readers at the artworks. When the reader phone reads a star it publishes
 * "tap" on a channel named after the card; the visitor's phone listens on that channel.
 *
 * The relay is ntfy.sh (a public pub/sub service, no account). Only the word "tap" is
 * sent. For the real installation this is replaced by the museum's readers + backend.
 */
const BASE = 'https://ntfy.sh';
const topic = (cardId: string) => `zenith-tap-${cardId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`;

const READER_KEY = 'it:reader';
export const isReader = () => { try { return localStorage.getItem(READER_KEY) === '1'; } catch { return false; } };
export const setReader = (on: boolean) => { try { on ? localStorage.setItem(READER_KEY, '1') : localStorage.removeItem(READER_KEY); } catch { /* private mode */ } };

export async function sendTap(cardId: string): Promise<boolean> {
  try {
    const r = await fetch(`${BASE}/${topic(cardId)}`, { method: 'POST', body: 'tap' });
    return r.ok;
  } catch {
    return false;
  }
}

/** Calls onTap once per tap published for this card. Returns a function that stops listening. */
export function listenTaps(cardId: string, onTap: () => void): () => void {
  const seen = new Set<string>();
  let since = Math.floor(Date.now() / 1000);
  let es: EventSource | null = null;
  const open = () => {
    es?.close();
    // `since` replays taps missed while the phone was asleep or the tab was hidden.
    es = new EventSource(`${BASE}/${topic(cardId)}/sse?since=${since}`);
    es.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data) as { id?: string; time?: number; event?: string; message?: string };
        if (m.event !== 'message' || m.message !== 'tap' || !m.id || seen.has(m.id)) return;
        seen.add(m.id);
        if (m.time) since = Math.max(since, m.time);
        onTap();
      } catch { /* not ours */ }
    };
  };
  const wake = () => { if (document.visibilityState === 'visible') open(); };
  open();
  document.addEventListener('visibilitychange', wake);
  return () => { document.removeEventListener('visibilitychange', wake); es?.close(); };
}
