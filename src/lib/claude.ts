import { CLAUDE_TIMEOUT_MS, WORKER_URL, isDemo } from './config';

/**
 * Calls Claude through the Cloudflare Worker (which holds the API key and pins
 * the model). Returns parsed JSON from a structured-output response, or throws.
 * Callers always have a precomputed fallback.
 */
export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: 'image/png' | 'image/jpeg'; data: string } };

export interface ClaudeRequest {
  system: string;
  content: ContentBlock[];
  schema: object;
  maxTokens?: number;
  timeoutMs?: number;
}

export class ClaudeUnavailable extends Error {}

export function canCallClaude() {
  return !!WORKER_URL && !isDemo() && navigator.onLine !== false;
}

export function imageBlock(dataUrl: string): ContentBlock | null {
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg));base64,(.+)$/);
  if (!m) return null;
  return { type: 'image', source: { type: 'base64', media_type: m[1] as 'image/png', data: m[2] } };
}

export async function callClaudeJson<T>(req: ClaudeRequest): Promise<T> {
  if (!canCallClaude()) throw new ClaudeUnavailable('Claude is not configured, offline, or in demo mode');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), req.timeoutMs ?? CLAUDE_TIMEOUT_MS);
  try {
    const res = await fetch(WORKER_URL.replace(/\/$/, '') + '/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        system: req.system,
        max_tokens: req.maxTokens ?? 2500,
        messages: [{ role: 'user', content: req.content }],
        output_config: {
          effort: 'low', // keeps latency inside the demo's 8 s budget
          format: { type: 'json_schema', schema: req.schema },
        },
      }),
    });
    if (!res.ok) throw new Error(`Worker HTTP ${res.status}`);
    const msg = await res.json();
    if (msg.stop_reason === 'refusal') throw new Error('Claude declined the request');
    if (msg.stop_reason === 'max_tokens') throw new Error('Response was cut off');
    const text = (msg.content ?? []).find((b: { type: string }) => b.type === 'text')?.text;
    if (!text) throw new Error('No text in response');
    return JSON.parse(text) as T;
  } finally {
    clearTimeout(timer);
  }
}
