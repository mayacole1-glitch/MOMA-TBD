# Invisible Thread

**Live:** https://mayacole1-glitch.github.io/MOMA-TBD/

MoMA × Anthropic Creative Sprint prototype. Visitors tap an NFC aluminum card, tune in with five creative prompts, and Claude builds a personal constellation route through MoMA. Each station engraves a star; a blind box reveals the card's final laser-cut shape.

## Status

| Phase | What | State |
|---|---|---|
| 1 | Skeleton, hash routing, session in localStorage, Pages deploy, Worker proxy | ✅ |
| 2 | Tuning In calibration | next |
| 3 | Route generation (Claude) | |
| 4 | Constellation and stations | |
| 5 | Shared stops | |
| 6 | Blind box and shape generation | |
| 7 | Laser export | |
| 8 | Demo polish | |

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173
```

Useful URLs:

- `#/card/<cardId>` — the NFC entry point (new cards start Tuning In; returning cards resume)
- `?demo=1` — demo mode: canned Claude responses, fake second visitor, no network needed (sticks for the tab; `?demo=0` turns it off)
- `#/admin` — hidden control room: reset cards, jump between states, trigger demo events

Routes: `#/card/:cardId`, `#/calibrate`, `#/route`, `#/station/:stationId`, `#/reveal`, `#/export`, `#/admin`.

## NFC tags

Write this URL to each tag (one unique `cardId` per card):

```
https://mayacole1-glitch.github.io/MOMA-TBD/#/card/<cardId>
```

## Deploy (GitHub Pages)

1. Push to `main`. `.github/workflows/deploy.yml` builds and deploys.
2. In the repo: **Settings → Pages → Source: GitHub Actions** (one-time).
3. Once the Worker is deployed, add a repository **variable** (not a secret — it's a public URL) named `VITE_WORKER_URL` under **Settings → Secrets and variables → Actions → Variables**, then re-run the workflow.

`vite.config.ts` uses `base: './'`, so the build works under any repo name.

## Claude proxy (Cloudflare Worker)

The Anthropic API key lives only in the Worker as a secret. It is never in frontend code or in the repo.

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY     # paste the key when prompted
# ALLOWED_ORIGINS in wrangler.toml is already set to https://mayacole1-glitch.github.io
npx wrangler deploy
```

For local Worker development, copy `worker/.dev.vars.example` to `worker/.dev.vars` (git-ignored) and run `npx wrangler dev`.

The Worker accepts `POST /v1/messages` only from `ALLOWED_ORIGINS`, pins the model (`claude-sonnet-5-5`), caps `max_tokens` and body size, forwards only `system`, `messages`, `max_tokens` and `output_config`, and enables the API's server-side refusal fallback. `GET /health` returns `{ ok: true }`.

## Code map

```
src/
  lib/router.ts       tiny hash router (no react-router)
  lib/session.ts      SessionStore interface + localStorage implementation (swap for Supabase later)
  lib/types.ts        Artwork, Connection, Session, RouteStop, ...
  lib/config.ts       demo flag, Worker URL, timeouts, reveal threshold
  lib/stubRoute.ts    Phase 1 stand-in for route generation
  components/AluminumCard.tsx  brushed-aluminum SVG card in mm (101.6 × 127)
  screens/            one file per route
  data/artworks.json  8 placeholder works (replace with the curated 25–40)
  data/connections.json  human-reviewed documented connections
  styles/tokens.css   palette, type, spacing
worker/               Cloudflare Worker proxy
```

## Data rules

Claude may only use facts from each artwork's `factCard` and from `connections.json`. It never invents artist intent, dates or history; personal connections are labeled as interpretation.
