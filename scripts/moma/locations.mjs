#!/usr/bin/env node
/**
 * Make / refresh the team's location sheet: data/locations.csv
 *
 * MoMA's API doesn't say where a work hangs today (currentLocation is empty), so the
 * team fills in `floor` and `gallery` for works they've checked (on moma.org, the
 * gallery map, or in person). Rows already filled in are kept when this is re-run.
 * build-pool.mjs reads the sheet: filled rows become "verified" locations.
 *
 *   npm run moma:locations      then edit data/locations.csv (Excel, Numbers, Google Sheets)
 *   npm run moma:pool           to rebuild the app's data with the verified locations
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv, toCsv } from './csv.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FILE = path.join(ROOT, 'data/locations.csv');
const COLUMNS = ['object_id', 'title', 'artist', 'date', 'moma_url', 'floor', 'gallery', 'checked_on', 'checked_by', 'notes', 'guess_floor', 'last_listed_gallery', 'famous'];

const { artworks: all } = JSON.parse(await fs.readFile(path.join(ROOT, 'data/moma/artworks.json'), 'utf8'));
const pool = JSON.parse(await fs.readFile(path.join(ROOT, 'src/data/pool.json'), 'utf8'));
const poolArt = new Map((pool.artworks ?? pool).map((a) => [a.objectID, a]));
const raw = new Map(all.map((a) => [a.objectID, a]));

let existing = new Map();
try { existing = new Map(parseCsv(await fs.readFile(FILE, 'utf8')).map((r) => [Number(r.object_id), r])); } catch { /* first run */ }

const rows = [...poolArt.values()].map((p) => {
  const a = raw.get(p.objectID);
  const old = existing.get(p.objectID) ?? {};
  const last = a?.gallery ? `Floor ${a.gallery.floor}, ${a.gallery.room}${a.gallery.name ? ' ' + a.gallery.name : ''} (until ${a.gallery.until ?? '?'})` : '';
  return {
    object_id: p.objectID, title: p.title.replace(/\s+/g, ' '), artist: p.artist, date: p.date ?? '', moma_url: p.momaUrl,
    floor: old.floor ?? '', gallery: old.gallery ?? '', checked_on: old.checked_on ?? '', checked_by: old.checked_by ?? '', notes: old.notes ?? '',
    guess_floor: p.floorSource === 'estimated' ? p.floor ?? '' : '', last_listed_gallery: last, famous: p.famous ? 'yes' : '',
  };
});
// Famous works first (most likely to be asked about), then by guessed floor, then title.
rows.sort((x, y) => (y.famous ? 1 : 0) - (x.famous ? 1 : 0) || Number(y.guess_floor || 0) - Number(x.guess_floor || 0) || x.title.localeCompare(y.title));
await fs.writeFile(FILE, toCsv(rows, COLUMNS));
const done = rows.filter((r) => r.floor).length;
console.log(`data/locations.csv: ${rows.length} works, ${done} with a checked location.`);
