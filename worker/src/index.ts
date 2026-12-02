/**
 * Invisible Thread — Claude proxy (Cloudflare Worker).
 *
 * Holds ANTHROPIC_API_KEY as a Worker secret and forwards Messages API
 * requests from the GitHub Pages site. The browser never sees the key.
 *
 * Guardrails, since the endpoint is public:
 *  - CORS + Origin check against ALLOWED_ORIGINS
 *  - model is pinned server-side (the client cannot choose a pricier one)
 *  - max_tokens is capped; only a whitelisted set of request fields is forwarded
 *  - request body size is capped (drawings are sent as PNG data)
 */

export interface Env {
  ANTHROPIC_API_KEY: string;
  /** Comma-separated, e.g. "https://maya.github.io,http://localhost:5173" */
  ALLOWED_ORIGINS: string;
  MODEL?: string;
}

const DEFAULT_MODEL = 'claude-sonnet-5-5';
const MAX_TOKENS_CAP = 4000;
const MAX_BODY_BYTES = 3_000_000;
const FORWARDED_FIELDS = ['system', 'messages', 'max_tokens', 'output_config'] as const;

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  const ok = origin !== null && allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowed[0] ?? '',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'content-type': 'application/json' },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin');
    const cors = corsHeaders(origin, env);
    const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(req.url);
    if (url.pathname === '/health') return json({ ok: true }, 200, cors);
    if (url.pathname !== '/v1/messages' || req.method !== 'POST') {
      return json({ error: 'not_found' }, 404, cors);
    }
    if (!origin || !allowed.includes(origin)) {
      return json({ error: 'forbidden_origin' }, 403, cors);
    }
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'missing_api_key' }, 500, cors);

    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return json({ error: 'body_too_large' }, 413, cors);

    let incoming: Record<string, unknown>;
    try {
      incoming = JSON.parse(raw);
    } catch {
      return json({ error: 'invalid_json' }, 400, cors);
    }

    const body: Record<string, unknown> = { model: env.MODEL || DEFAULT_MODEL };
    for (const k of FORWARDED_FIELDS) if (k in incoming) body[k] = incoming[k];
    body.max_tokens = Math.min(Number(body.max_tokens) || 2000, MAX_TOKENS_CAP);
    // If a safety classifier declines, let the API retry on a fallback model.
    body.fallbacks = 'default';

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify(body),
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: { ...cors, 'content-type': 'application/json' },
    });
  },
};
