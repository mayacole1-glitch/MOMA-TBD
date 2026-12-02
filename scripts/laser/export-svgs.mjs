// Build a sample visitor's star (front, back) as SVGs without the browser or Claude.
// Usage: node scripts/laser/export-svgs.mjs dreamer out/dir
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';

const [visitor = 'dreamer', outDir = 'laser-out'] = process.argv.slice(2);
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (p) => vite.ssrLoadModule(p);
const { artworks } = await load('/src/lib/data.ts');
const { SAMPLE_VISITORS } = await load('/src/lib/route/samples.ts');
const { buildProfile } = await load('/src/lib/route/profile.ts');
const { scoreAll } = await load('/src/lib/route/score.ts');
const { fallbackRoute } = await load('/src/lib/route/fallback.ts');
const { buildCharm, charmBackSvg } = await load('/src/lib/laser/charm.ts');

const answers = SAMPLE_VISITORS[visitor].answers;
const seed = `${visitor}-sample`;
const profile = buildProfile(answers);
const { stops } = fallbackRoute(scoreAll(artworks, profile, seed), profile);
for (const s of stops) s.status = 'completed'; // a finished visit
const amap = new Map(artworks.map((a) => [a.id, a]));
const charm = buildCharm(stops, amap, { wish: answers.wish?.text, seed, themes: answers.focus?.themes });
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/front.svg`, charm.svg);

const t0 = performance.now();
const backSvg = charmBackSvg(charm.params, stops, []);

console.error(`back layout: ${Math.round(performance.now() - t0)} ms`);
writeFileSync(`${outDir}/back.svg`, backSvg);
writeFileSync(`${outDir}/route.json`, JSON.stringify({ caption: charm.caption, params: charm.params,
  stops: stops.map((s) => { const a = amap.get(s.artworkId); return { title: a.title, artist: a.artists.map((x) => x.name).join(', ') }; }) }, null, 2));
console.log(charm.caption);
await vite.close();
