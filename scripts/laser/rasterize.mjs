// Render SVGs to PNG at exact pixel size with the pre-installed Chromium.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
import { readFileSync } from 'node:fs';
const jobs = JSON.parse(process.argv[2]);
const browser = await chromium.launch();
for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: j.W, height: j.H }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:#fff">${readFileSync(j.svg, 'utf8')}</body></html>`);
  await page.locator('svg').screenshot({ path: j.png });
  await page.close();
}
await browser.close();
