// Fonts from our own server, photo sizes for phones, and what keyboard and screen reader users need.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { checkBackup, createBackup, listBackups } from '../src/core/backup.js';
import { completeImages, listImages, REBUILDABLE } from '../src/core/images.js';
import { getSettings, saveSettings } from '../src/core/settings.js';
import { siteStyles } from '../src/core/styles.js';
import { FONTS, fontFaces, fontPreloads } from '../src/core/theme.js';
import { startApp } from './helpers.js';

const PUBLIC = path.join(import.meta.dirname, '../public');

test('every font an admin can pick has its files, and nothing unused is shipped', () => {
  const used = new Set([...fontFaces(null).matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]));
  for (const file of used) assert.ok(fs.existsSync(path.join(PUBLIC, file)), file);
  assert.deepEqual(fs.readdirSync(path.join(PUBLIC, 'fonts')).filter((f) => !used.has(`/fonts/${f}`)), ['OFL.txt']);
  for (const { value } of FONTS) {
    for (const file of fontPreloads({ body_font: value, heading_font: value })) assert.ok(used.has(file), file);
  }
  const chosen = fontFaces({ body_font: 'Inter', heading_font: 'Sora' });
  assert.ok(chosen.includes('"Inter"') && chosen.includes('"Sora"') && !chosen.includes('Unbounded'));
  assert.ok(chosen.lastIndexOf('U+09F3}') > chosen.lastIndexOf('hind-siliguri-bengali'), 'the small taka file wins over the whole Bengali font');
});

test('the style files are sent as one, with the business type and the motion rules last', async () => {
  const files = fs.readdirSync(path.join(PUBLIC, 'css/site')).map((name) => fs.readFileSync(path.join(PUBLIC, 'css/site', name), 'utf8'));
  for (const production of [false, true]) {
    const app = express().get('/site.css', siteStyles(path.join(PUBLIC, '../src/vehicle_services/styles.css'), production));
    const server = app.listen(0);
    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/site.css`);
      const css = await response.text();
      assert.match(response.headers.get('content-type'), /^text\/css/);
      for (const file of files) assert.ok(css.includes(file), 'a file in public/css/site is missing from src/core/styles.js');
      assert.ok(css.startsWith('/* Theme variables') && css.indexOf('.price-card') < css.indexOf('@keyframes'));
    } finally {
      server.close();
    }
  }
});

describe('a fast and accessible page', () => {
  let app;
  before(async () => {
    app = await startApp({ images: true });
  });
  after(() => app.close());

  test('nothing is loaded from other companies', async () => {
    const response = await app.client().get('/');
    assert.doesNotMatch(response.headers.get('content-security-policy'), /google/);
    assert.doesNotMatch((await response.text()).replace(/<a [^>]*>|<link rel="canonical"[^>]*>/g, ''), /(src|href|srcset)="https?:/);
    const font = await app.client().get('/fonts/dm-sans-latin.woff2');
    assert.match(font.headers.get('content-type'), /font\/woff2/);
    assert.match(font.headers.get('cache-control'), /max-age=2592000/);
    assert.ok((await app.client().html('/theme.css?fonts=all')).includes('Unbounded'));
  });

  test('photos from before the phone sizes, and old backups, still work', async () => {
    const media = path.join(app.config.dataDir, 'media');
    const images = listImages(app.db);
    const sizes = [...REBUILDABLE];
    const files = images.flatMap(({ file }) => sizes.map((size) => path.join(media, `${file}-${size}.webp`)));
    const page = await app.client().html('/');
    for (const size of sizes) assert.ok(page.includes(`-${size}.webp`), size);
    files.forEach((file) => fs.rmSync(file)); // as they were before this version
    const backupDir = path.join(app.config.dataDir, 'backups');
    await createBackup({ dataDir: app.config.dataDir, backupDir, keep: 3 });
    const [name] = await listBackups(backupDir);
    assert.equal(checkBackup(path.join(backupDir, name)).photos, images.length, 'a backup without them can be restored');
    assert.equal(await completeImages(app.db, app.config.dataDir), files.length);
    assert.ok(files.every((file) => fs.existsSync(file)));
    assert.equal(await completeImages(app.db, app.config.dataDir), 0);
  });

  test('language, skip link, menu and headings', async () => {
    saveSettings(app.db, { ...getSettings(app.db), language: 'bn', text_skip: 'মূল অংশে যান' });
    const html = await app.client().html('/');
    assert.ok(html.includes('<html lang="bn"') && html.includes('href="#main">মূল অংশে যান<') && html.includes('<main id="main"'));
    assert.ok(html.includes('aria-controls="main-nav"') && html.includes('id="main-nav"'));
    const levels = [...html.matchAll(/<h([1-6])/g)].map((m) => Number(m[1]));
    assert.equal(levels[0], 1);
    levels.forEach((level, i) => assert.ok(i === 0 || level <= levels[i - 1] + 1, `heading ${i + 1} jumps to h${level}`));
  });
});
