// Browser tests for the Breathmark reader.
// Builds the fixture (and a synthetic catalog-mode bundle) then drives
// a real Chromium via Playwright to exercise the behaviours required
// by docs/spec.md's "Verification commands" / test:web section.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, '..');
const repoRoot = path.resolve(webDir, '..', '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function serveStatic(rootDir) {
  return createServer(async (req, res) => {
    let urlPath = decodeURIComponent(req.url.split('?')[0]);
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    let filePath = path.join(rootDir, urlPath);
    if (!filePath.startsWith(rootDir)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(filePath);
      const ext = path.extname(filePath);
      res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
}

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

test('reader: fixture preview behaves per spec', async (t) => {
  // Build the fixture preview fresh.
  execFileSync(process.execPath, [path.join(webDir, 'build.mjs'), '--fixture'], {
    cwd: repoRoot,
    stdio: 'inherit',
  });

  const previewRoot = path.join(repoRoot, 'preview');
  assert(existsSync(path.join(previewRoot, 'breathing', 'index.html')), 'preview build produced index.html');

  const server = serveStatic(previewRoot);
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}/breathing/`;

  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
  });

  try {
    const page = await browser.newPage();

    await t.test('direct nested load works without visiting the index first', async () => {
      const res = await page.goto(`${base}techniques/tech-box/`, { waitUntil: 'load' });
      assert.equal(res.status(), 200);
      await assert.doesNotReject(page.waitForSelector('h1:has-text("Box breathing")'));
    });

    await t.test('fixture pages are visibly marked Sample data', async () => {
      await page.goto(base, { waitUntil: 'load' });
      const banner = await page.textContent('.sample-banner');
      assert.match(banner, /Sample data/i);
    });

    await t.test('accented / diacritic search finds a plain-ascii query and vice versa', async () => {
      await page.goto(base, { waitUntil: 'load' });
      await page.fill('#q', 'prana');
      const visibleTitles = await page.$$eval(
        '#card-list .card:not([hidden]) .card-title',
        (nodes) => nodes.map((n) => n.textContent.trim()),
      );
      assert(visibleTitles.includes('Box breathing'), 'folded search matches diacritic alias Prāṇa demo');
      assert(visibleTitles.includes('Fourfold Breath'), 'folded search matches second diacritic alias');

      await page.fill('#q', 'zzz-nonexistent');
      const noResults = await page.isVisible('#no-results');
      assert(noResults, 'an unmatched query shows the no-results message with Clear search');
      await page.click('#clear-inline');
      const inputValue = await page.inputValue('#q');
      assert.equal(inputValue, '', 'Clear search empties the query');
    });

    await t.test('unknown timing is dashed and labelled as order only, with words', async () => {
      await page.goto(`${base}techniques/tech-box/`, { waitUntil: 'load' });
      const text = await page.textContent('body');
      assert.match(text, /Timing not specified in the source/);
      assert.equal(await page.locator('svg[data-figure="scaled"]').count(), 1, 'a known ratio is drawn to scale even at a personal pace');
      assert.equal(await page.locator('svg[data-figure="order"]').count(), 1);
      assert.match(await page.textContent('#rx-c-text'), /Order only..*widths carry no meaning/s);
      assert.equal(await page.locator('#rx-c-text li').count(), 4);
    });

    await t.test('citation navigation: follow a pattern link to another name, then Back', async () => {
      await page.goto(`${base}techniques/tech-box/`, { waitUntil: 'load' });
      const sourceLink = page.locator('a.source-link').first();
      assert(await sourceLink.count() > 0, 'a citation link to the external source is present');
      await assert.doesNotReject(sourceLink.getAttribute('href'));

      await page.click('a[href*="/patterns/pat-four/"]');
      await page.waitForSelector('h1:has-text("Pattern")');
      await page.click('a[href*="/techniques/tech-fourfold/"]');
      await page.waitForSelector('h1:has-text("Fourfold Breath")');

      await page.goBack();
      await page.waitForSelector('h1:has-text("Pattern")');
      await page.goBack();
      await page.waitForSelector('h1:has-text("Box breathing")');
    });

    await t.test('every version has a figure that says what it is', async () => {
      await page.goto(base, { waitUntil: 'load' });
      const modes = await page.$$eval('.card', (cards) => Object.fromEntries(cards.map((c) => [c.dataset.name, c.querySelector('svg').dataset.figure])));
      assert.deepEqual(modes, { 'Box breathing': 'scaled', 'Fourfold Breath': 'scaled', 'Rounds demo': 'staged', 'Watching demo': 'scaled', 'Blank demo': 'blank' });
      await page.goto(`${base}techniques/tech-rounds/`, { waitUntil: 'load' });
      const text = await page.innerText('.version-block');
      for (const expected of [/not to scale/, /Not shown: Synthetic arm movement/, /Stage 1 · 30 breaths/, /15 seconds/, /3 rounds/, /Let go without pushing/, /Once a day before eating/]) assert.match(text, expected);
      const steps = await page.innerText('#rx-steps-text');
      for (const expected of [/4–6 steps/, /until empty — In short puffs/, /Rest or breathe normally — about 2 seconds/]) assert.match(steps, expected);
      assert.match(await page.innerText('main'), /3–4 sets · about 2–3 minutes/);
      await page.goto(`${base}patterns/pat-sample-hold/`, { waitUntil: 'load' });
      assert.match(await page.innerText('main'), /Rounds demo[\s\S]*Stage 2 of 2/);
      await page.goto(`${base}techniques/tech-blank/`, { waitUntil: 'load' });
      assert.match(await page.innerText('main'), /does not state a breathing sequence[\s\S]*Synthetic: sequence not stated/);
    });

    await t.test('a session plays, pauses, resumes and stops', async () => {
      await page.goto(`${base}techniques/tech-fourfold/`, { waitUntil: 'load' });
      await page.click('#begin');
      assert.equal(await page.textContent('#p-word'), 'Get ready');
      await page.waitForFunction(() => document.querySelector('#p-word').textContent === 'Breathe in', null, { timeout: 6000 });
      assert.match(await page.textContent('#p-cue'), /left nostril/i);
      await page.click('#p-pause');
      const frozen = await page.textContent('#p-left');
      await page.waitForTimeout(1300);
      assert.equal(await page.textContent('#p-left'), frozen, 'time stands still while paused');
      await page.click('#p-pause');
      await page.waitForFunction((was) => document.querySelector('#p-left').textContent !== was, frozen, { timeout: 3000 });
      await page.click('#p-stop');
      assert.equal(await page.evaluate(() => document.querySelector('#player').open), false);
    });

    await t.test('an open breath hold waits for Breathe and reports the time', async () => {
      await page.goto(`${base}techniques/tech-watch/`, { waitUntil: 'load' });
      await page.click('#begin');
      await page.waitForSelector('#p-release:not([hidden])', { timeout: 6000 });
      await page.waitForTimeout(1200);
      await page.click('#p-release');
      await page.waitForFunction(() => document.querySelector('#p-word').textContent === 'Done', null, { timeout: 3000 });
      assert.match(await page.textContent('#p-cue'), /Longest hold: 0:01/);
    });

    await t.test('filters combine, survive Back, and clear', async () => {
      await page.goto(base, { waitUntil: 'load' });
      const titles = () => page.$$eval('#card-list .card:not([hidden]) .card-title', (n) => n.map((x) => x.textContent.trim()));
      await page.click('.bubble[data-tradition="occult"][data-shape="both"]');
      assert.deepEqual(await titles(), ['Fourfold Breath']);
      assert.match(page.url(), /tradition=occult&shape=both/);
      await page.click('.card:not([hidden]) .card-title');
      await page.waitForSelector('h1:has-text("Fourfold Breath")');
      await page.goBack();
      assert.deepEqual(await titles(), ['Fourfold Breath'], 'Back restores the selection');
      await page.click('.filters summary');
      await page.click('.chip[data-facet="tradition"][data-value="clinical"]');
      assert.equal((await titles()).length, 2, 'choices within a facet widen the result');
      await page.click('#clear-btn');
      assert.equal(page.url(), base);
      await page.goto(base + '?tradition=nonsense&group=shape', { waitUntil: 'load' });
      assert.equal((await titles()).length, 5, 'unknown values are ignored');
      assert.equal(await page.textContent('#card-list h3'), 'No hold described');
      await page.goto(base, { waitUntil: 'load' });
      assert.equal(await page.textContent('#card-list h3'), 'Focus');
    });

    await t.test('no horizontal overflow at 360 CSS pixels, with search active', async () => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(base, { waitUntil: 'load' });
      await page.fill('#q', 'prāṇa');
      const [scrollWidth, clientWidth] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
      assert.equal(scrollWidth, clientWidth, `no horizontal overflow (scrollWidth=${scrollWidth}, clientWidth=${clientWidth})`);

      await page.goto(`${base}techniques/tech-box/`, { waitUntil: 'load' });
      const [sw2, cw2] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
      assert.equal(sw2, cw2, 'technique page has no horizontal overflow at 360px');
    });
  } finally {
    await browser.close();
    await close(server);
  }
});

test('reader: public download matches catalog, not the sample', async () => {
  const file = path.join(repoRoot,'dist','breathing','breathmark.json');
  assert(existsSync(file),'no production build: run data:export and web:build first (npm run verify does both)');
  const html=await readFile(path.join(repoRoot,'dist','breathing','index.html'),'utf8');
  assert.doesNotMatch(html,/Sample data|sample-banner/,'production index must not carry the sample banner');
  const body=await readFile(file,'utf8');
  assert.equal(body,await readFile(path.join(repoRoot,'dist','breathmark.json'),'utf8'));
  assert.equal(JSON.parse(body).mode,'catalog');
  assert.doesNotMatch(body,/Synthetic A|Prāṇa demo/);
});

test('reader: a fixture-mode bundle is refused for production build', async () => {
  let caught = null;
  try {
    execFileSync(
      process.execPath,
      [path.join(webDir, 'build.mjs'), '--bundle', 'fixtures/0.3/example.json'],
      { cwd: repoRoot, stdio: 'pipe' },
    );
  } catch (err) {
    caught = err;
  }
  assert(caught, 'build.mjs should exit non-zero when given a fixture-mode bundle for production');
  const output = `${caught.stdout || ''}${caught.stderr || ''}`;
  assert.match(output, /refus/i);
});
