# Zenith

**Live:** https://mayacole1-glitch.github.io/MOMA-TBD/

MoMA × Anthropic Creative Sprint prototype. Visitors tap an NFC aluminum card, tune in with five creative prompts, and Claude builds a personal constellation route through MoMA. Each station engraves a star; a blind box reveals the card's final laser-cut shape.

## Status

| Phase | What | State |
|---|---|---|
| 1 | Skeleton, hash routing, session in localStorage, Pages deploy, Worker proxy | ✅ |
| 2 | Tuning In calibration | final questions in; placeholder form (designed UI coming) |
| 3 | Route generation (Claude) | ✅ engine + fallback; live Claude needs the Worker |
| 4 | Constellation and stations | |
| 5 | Shared stops | |
| 6 | Blind box and shape generation | ✅ Reveal film + star keychain (front constellation, back 1–3 works) |
| 7 | Laser export | collage + charm SVG ✅ |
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

The same tag drives the whole demo. The first tap opens the questions. Once the route exists, every tap lights the next star and plays the transition (standing in for a reader at each artwork); after the last star, a tap opens the blind box. Two reads within four seconds count as one tap.

**Two-phone demo.** A second phone can play the NFC reader beside the artworks. Open `#/reader` on it once; from then on, when that phone reads a star (the same `#/card/<cardId>` link) it shows "Star read." and sends a tap to the visitor's phone, which lights the next star. The visitor's phone must have started its journey with the same card ID. The link between the phones is ntfy.sh, a public relay (`src/lib/relay.ts`); only the word "tap" is sent, on a channel named after the card ID. "Stop being the reader" turns the mode off.

## Deploy (GitHub Pages)

1. Push to `main`. `.github/workflows/deploy.yml` builds and deploys.
2. In the repo: **Settings → Pages → Source: GitHub Actions** (one-time).
3. Once the Worker is deployed, add a repository **variable** (not a secret — it's a public URL) named `VITE_WORKER_URL` under **Settings → Secrets and variables → Actions → Variables**, then re-run the workflow.

`vite.config.ts` uses `base: './'`, so the build works under any repo name.

## Claude proxy (Cloudflare Worker)

The Anthropic API key lives only in Cloudflare as a secret. It is never in this repo or the website.

**Set up in the Cloudflare dashboard (no command line):**

1. Sign up at https://dash.cloudflare.com/sign-up (free plan).
2. **Workers & Pages → Create → Create Worker** (start from "Hello World"). Name it `invisible-thread` → **Deploy**.
3. **Edit code** → delete everything → paste all of `worker/worker.js` → **Deploy**.
4. Worker → **Settings → Variables and Secrets → Add**: type **Secret**, name `ANTHROPIC_API_KEY`, value = your key → **Deploy**.
5. Copy the worker's address (`https://invisible-thread.<your-subdomain>.workers.dev`). Opening it in a browser should show `{"ok":true,"hasKey":true,…}`.
6. On the site, open `#/admin`, paste the address under **Claude proxy**, and tap **Save and test Claude**. (To make it the default for every phone, put it in `DEFAULT_WORKER_URL` in `src/lib/config.ts`.)

The Worker only answers requests from `https://mayacole1-glitch.github.io` (and localhost), fixes the model (`claude-sonnet-5-5`), caps `max_tokens` and body size, forwards only `system`, `messages`, `max_tokens` and `output_config`, and enables the API's server-side refusal fallback. Set a monthly spend limit in the Anthropic Console as a backstop.

**Git-connected setup (what we use):** the Cloudflare Worker `invisible-thread` is connected to this repo. `wrangler.jsonc` at the root makes it serve the proxy at `/v1/*` and `/health` and the built site for everything else, so every push to `main` redeploys both. The `ANTHROPIC_API_KEY` secret is set once in the dashboard and survives redeploys.

## MoMA data

```bash
cp .env.example .env.local      # then set MOMA_API_TOKEN (never commit it)
npm run moma:fetch              # on-view works → data/moma/*.json (~1 min, cached in .cache/)
npm run moma:pool               # route pool → src/data/pool.json (what the app ships)
```

- `fetch` sweeps the MoMA API with ~25 searches (it has no "list everything on view" call) and keeps every work flagged on view: ~1,670, close to complete (extra searches now find almost nothing new). It downloads full records, including exhibition history. The token is read from the environment only.
- `npm run moma:artists` downloads MoMA's open-data `Artists.json` (CC0) for artist nationality, gender and birth year; these are used only to keep routes varied and are never shown.
- `pool` includes every route-suitable on-view work (~1,485: paintings, photographs, sculpture, design, architecture, drawings, prints, film/video) with descriptive tags and a shape style (`"poolSize": "all"` in `data/curated.json`; set a number for a smaller sample).
- Routes: Claude sees the top 30 candidates, balanced so no gender or nationality dominates, and is asked to keep the route varied; the fallback enforces at most ~60% one gender and at most 3 works from one nationality.
- **Curate in `data/curated.json`:** works listed there are always in the pool and override everything (floor, gallery, fact card, tags, colors, shape style). Re-run `npm run moma:pool` after editing.
- **Open dataset:** `npm run moma:artworks` downloads MoMA's open collection data from GitHub (`Artworks.json`, CC0, ~145 MB, cached in `.cache/`). It adds what the API lacks: the current gallery (`OnView`, e.g. "MoMA, Floor 5, 501"), a 1024 px image link on moma.org, and the acquisition year. With it, the pool keeps only works listed as on view in the main building (not MoMA PS1); set `"requireOnView": false` in `data/curated.json` to turn that off.
- **Locations:** each work has a `floorSource`: `verified` (the team's sheet), `moma-open` (the dataset, shown as "Floor 5, gallery 501"), `moma-last-known` or `estimated`. `npm run moma:locations` writes `data/locations.csv` with MoMA's listed location per work; fill `floor`/`gallery` only to correct or confirm one, then `npm run moma:pool`. `"onlyVerifiedLocations": true` routes only to team-checked works (needs at least 12).
- **Documented connections** (solid lines) come from `src/data/connections.json` (human-reviewed) or from two works sharing a MoMA exhibition. Nothing generated.
- **Images:** station screens show each work's image straight from moma.org (the dataset's link; about 1,150 of the works have one). "Find something unexpected" uses Kandinsky's *Panel for Edwin R. Campbell No. 2* (1914, public domain), bundled at `public/art/unexpected-kandinsky.jpg`; its title is hidden until the visitor answers. Metadata is CC0; we credit MoMA and note it's been modified.

## Load time

The first visit downloads about 230 KB (compressed): the app, React, and the artwork pool as separate, cacheable files. The pool ships in a compact form (`build-pool.mjs` drops fields the app can rebuild) and is parsed as JSON. The keychain/laser screens (reveal, export, admin) load only when opened, and web fonts no longer block the first paint.

## Look and feel

The app copies the team's static UI (23 screens, `01-opening.html` … `23-card.html`):
- `src/styles/global.css` holds the design's `styles.css` unchanged (`.scr`, `.qq`, `.eye`, `.chr`, `.cbtn`, `.gbtn`, `.gl`, `.row`, `.line`, the animations). Everything specific to one element is an inline style in the screen components, as in the design files.
- **Stage:** the design is 390 px wide. `src/main.tsx` scales it to the phone (`--s`, `--stage-h`), never so large that the tallest screens (about 760 px of design height) are cut off.
- `src/components/ui.tsx`: the stage (shared gradients, star field), back button, progress constellation, stacked-floor map, constellation points.
- **Fonts** (as designed): Michroma for the opening title, Syne for headings, Geist for body, Geist Mono for labels.
- **Screens:** `Home` (opening, with the 3D star), `Calibrate` (six prompts and the loading screen), `Journey.tsx` (your thread, route map, museum map, star lit, constellation, mission log), `Station` (artwork), `Reveal.tsx` (blind box, collage, keepsake card). Admin and laser export keep a plain layout.
- **Flow:** opening → 6 prompts → charting → your thread → route → artwork ⇄ map → star lit (moves on by itself) → … → constellation → log → blind box (the team's reveal film) → star keychain (`src/components/StarKeychain.tsx`, tap to turn). **Two versions:** with `?demo=1` the film plays in full and the keepsake is the film's own keychain; without it the film stops once the box is open and the visitor's own star rises out (front: their constellation, back: one to three of their works), turns over, and is kept as the keepsake.
- **New data:** the visitor's title ("The Keeper of Tender Nights", from Claude, with a fallback), a thought and a question per work (Claude answers from MoMA's records), seven threads with one pick, face or sound or skip, and four fixed answers for the star field.
- **"What do you see hiding in this image?"** shows a real MoMA work in a rounded square: one of 50 abstract or ambiguous works hand-picked from the on-view pool (`src/lib/route/findWorks.ts`, by MoMA object ID), chosen at random each time the questions start and never the same twice in a row. The image comes from moma.org (the dataset's link); its artist and title appear once the visitor answers, and Claude is told which work they were shown. If the image can't load, the design's drawn star field is shown instead.
- `src/lib/floorplan.ts` places each star near its gallery, read off MoMA's floor plans (`public/floors/`).

## Start screen

`src/screens/Home.tsx` shows the chrome shooting star on a starry sky. The star is real 3D, built in code by `src/components/ChromeStar3D.tsx` (three.js): the outline in `chromeStarShape.ts` is inflated into a smooth solid that is identical on both sides, in mirror chrome reflecting a small studio of white, blue and violet light strips. It swings and spins on a 6 s loop. three.js is in its own chunk and starts loading as soon as the screen mounts. Until it is ready, and on phones without WebGL, a still of the same 3D star is shown (`public/art/chrome-star-poster.webp`). The still is the star's starting pose, `pose(0, 0)`, and the live animation starts from that pose, so the swap can't be seen. If the shape or lighting changes, re-render the still with `createStar({ preserveDrawingBuffer: true })` at 720 × 720. To change the shape, edit the outline points; to change the look, edit the light panels in `studio()`.

Titles use Michroma (`--font-display` in `tokens.css`); body text uses Inter.

## Route engine (`src/lib/route/`)

answers → profile (themes, style, color, wish word, drawings) → score all pool works → top 30 candidates → Claude picks 5–12, writes reasons (validated: real ids, floor order, ≤1 famous, no repeated artist) → on any failure, timeout (8 s) or demo mode, a deterministic diverse route.

The six Tuning In questions live in `src/lib/route/questions.ts` (final wording). Every question must be answered except "Express yourself" (a selfie), which can be skipped. Each declares which `signals` it feeds, so wording changes need no engine changes. "Pick a theme" gives chosen themes a strong pull; "Open to anything" makes picks more surprising.

**Easy to walk** (`src/lib/route/compact.ts`): before picking works, the route chooses two neighbouring floors (e.g. 4 then 5; the lower floor always comes first), or one floor, where the visitor's best matches are. Two floors are preferred (`TWO_FLOOR_BONUS`), and each floor's best works are alternated at the top of the candidate list so the route really uses both; a single floor still wins when it matches clearly better. Stops are walked floor by floor, never 2 → 5 → 1.

**Between stops** (`src/screens/StarLit.tsx`, `#/lit/<id>`): after a stop is completed, the new star lights up on the card (the line draws in from the previous star) and the next stop slides up with directions, e.g. "Go down to floor 4 · Take the stairs or an elevator down one floor, then find gallery 408" (`src/lib/route/directions.ts`). Reduced-motion settings show it without animation.

**Station screen** (`src/lib/route/story.ts`): each stop shows *why it was chosen for you* (from the route), *the story behind it*, and a *thread to your next stop* through one theme: memory, place, identity or movement. Claude writes the story and thread the first time the station opens (specific facts must come from MoMA's records: artist, date, medium, acquisition, exhibitions), and they're saved on the card. Without Claude, a facts-only story and a keyword-picked theme are used.

**Collage:** the card back shows three works. At the reveal Claude picks the three that best tell the visitor's story and a pattern for each; the fallback uses the three strongest matches.

**Privacy:** the selfie is taken in the page with the front camera (or the phone's camera app as a fallback), shrunk to 384 px, sent once to Claude for the route, and not stored. Claude is told to read only the mood, never the person's appearance or identity, and never to mention the photo. Show visitors a one-line notice before the camera step. `src/lib/route/samples.ts` has three test visitors.

## Laser files (`src/lib/laser/`)

- **Cards are 2.5 × 3 in (63.5 × 76.2 mm).**
- **Card front: constellation** (`constellation.ts`): one star per stop in route order, flowing from the top of the card (top floor) down, so the path never crosses itself. Completed = engraved dot-matrix star (bigger = closer match); skipped = open ring ("dark star"); upcoming = not engraved (faint on screen). Solid line = documented connection, dotted line = personal link (real dots, not dasharray); shared stop = a line off the card edge. The on-screen card renders the same geometry.
- **Card back: collage** (`collage.ts` + `motifs.ts`): one cut-paper piece per stop reached, laid out on a loose grid with the best matches on top. Each piece is engraved with one of 18 motifs that echo how the work was made or its movement's visual language — stipple (Seurat), swirl (Van Gogh), bands (Rothko), De Stijl grid (Mondrian), drip (Pollock), target (Johns), stripes (Newman), constructivist (Popova, Lissitzky), biomorphic (Miró, Arp, Matisse), typewriter (text art), repeat (Warhol, Kusama), halftone (photography), weave, contour, plan, scanline, crosshatch, isometric. Piece shapes follow the motif (circle for target, arch for constructivist, strip for stripes…). Claude picks each work's motif at the reveal; artist/medium rules otherwise. Never a reproduction of the image; no clipPaths.
- **Keychain** (`charm.ts`): a shooting star (five points, one stretched into a tail; straight sides, only the corners rounded: 1 mm tips, 1.5 mm inner corners) that fits inside the 2.5 × 3 in card footprint (~58 mm wide), with a small 3 mm keyring hole placed where there's enough metal.
  - **Front:** the team's flower image (`data/art/flower-halftone.webp`) re-screened as laser halftone dots on a 0.7 mm, 45° grid. The source's own dots are blurred away first to avoid moiré; `python3 scripts/art/charm-image.py <image>` regenerates `src/data/charm-image-tone.json` if the image changes. The flower sits in the star's body with the dark background in the arms.
  - **Back:** the visitor's constellation (same rules as the card front), built star by star so every line stays ≥ 1.5 mm inside the outline and no lines cross. Outline and hole are **mirrored**, because the star is flipped over to engrave that side.
  - At the reveal, Claude writes the caption, sets a small tilt and picks the card-back collage motifs (`claudeCharm.ts`); rules as fallback.
- SVGs are in mm with layers: `cut` red hairline, `engrave` black, `emboss` blue. Confirm the color convention with the laser operator.

## Code map

```
src/
  lib/router.ts       tiny hash router (no react-router)
  lib/session.ts      SessionStore interface + localStorage implementation (swap for Supabase later)
  lib/types.ts        Artwork, Connection, Session, RouteStop, ...
  lib/config.ts       demo flag, Worker URL, timeouts, reveal threshold
  lib/route/          route engine (questions, profile, scoring, Claude, fallback)
  lib/laser/          collage + charm SVG generators
  lib/claude.ts       Worker client (8 s timeout, structured JSON)
  components/AluminumCard.tsx  brushed-aluminum SVG card in mm (63.5 × 76.2 = 2.5 × 3 in)
  screens/            one file per route
  data/pool.json      route pool built from MoMA data (generated; don't hand-edit)
  data/connections.json  human-reviewed documented connections
  styles/tokens.css   palette, type, spacing
worker/               Cloudflare Worker proxy
```

## Data rules

Claude may only use facts from MoMA's metadata and description, each artwork's `factCard`, and documented connections. It never invents artist intent, dates or history; personal connections are labeled as interpretation.
