import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createApp } from '../src/core/app.js';
import { combineBlocks } from '../src/core/blocks.js';
import { loadConfig } from '../src/core/config.js';
import { openDatabase } from '../src/core/db.js';
import { eyebrow, field, text } from '../src/core/fields.js';
import { seedSite } from '../src/core/seed.js';
import vertical from '../src/vertical.js';
import { CARWASH } from './helpers.js';

const CORE = path.join(import.meta.dirname, '../src/core');
const filesIn = (dir) =>
  fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));

test('core knows nothing about a particular business type', () => {
  for (const file of filesIn(CORE)) {
    const source = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /from '[^']*(vertical|vehicle_services|sites)[/.']/, file);
    assert.doesNotMatch(source, /\b(cars?|car ?wash|vehicles?|detailing|shine\w*)\b/i, file);
  }
});

test('every block has a template and a known icon, and types cannot clash', () => {
  const icons = fs.readFileSync(path.join(CORE, 'views/admin/icons.html'), 'utf8');
  for (const [type, block] of Object.entries(combineBlocks(vertical.blocks))) {
    const found = [path.join(CORE, 'views'), vertical.views].filter((dir) => fs.existsSync(path.join(dir, 'blocks', `${type}.html`)));
    assert.equal(found.length, 1, `${type} template`);
    assert.ok(icons.includes(`id="i-${block.icon}"`), `${type} icon`);
  }
  assert.throws(() => combineBlocks({ hero: {} }), /already exists/);
});

test('site.json fits the blocks: nothing in it is dropped when it is loaded', () => {
  const site = JSON.parse(fs.readFileSync(path.join(CARWASH, 'site.json'), 'utf8'));
  const blocks = combineBlocks(vertical.blocks);
  const check = (fields, value, where) => {
    for (const [name, part] of Object.entries(value)) {
      const known = fields.find((f) => f.name === name);
      assert.ok(known, `${where}: unknown field "${name}"`);
      if (known.type === 'list') part.forEach((item) => check(known.fields, item, `${where} > ${name}`));
    }
  };
  for (const page of site.pages) for (const { type, value } of page.body) check(blocks[type].fields, value, type);
  for (const { file } of site.images) assert.ok(fs.existsSync(path.join(CARWASH, 'images', file)), file);
});

test('core runs with a completely different business type', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'servicekit-layers-'));
  fs.mkdirSync(path.join(work, 'views/blocks'), { recursive: true });
  fs.writeFileSync(path.join(work, 'views/blocks/lawns.html'), '<section id="{{ block.anchor }}">{% for l in v.lawns %}<p>{{ l.name }}</p>{% endfor %}</section>');
  const gardening = {
    blocks: {
      lawns: {
        label: 'Lawns', icon: 'grid', anchor: 'lawns',
        search: (value) => value.lawns.map((lawn, i) => ({ kind: 'Lawn', title: lawn.name, item: i + 1 })),
        ticker: (value) => value.lawns.map((lawn) => lawn.name),
        fields: [eyebrow(), field('list', 'lawns', 'Lawns', { itemLabel: 'Lawn', fields: [text('name', 'Name')] })],
      },
    },
    views: path.join(work, 'views'),
    wording: { service_hint: 'e.g. Mowing', message_hint: 'About your garden', search_hint: 'Lawns' },
    routes: () => express.Router().get('/season', (req, res) => res.send('spring')),
  };
  fs.writeFileSync(path.join(work, 'site.json'), JSON.stringify({
    settings: { business_name: 'Green Co' }, images: [],
    pages: [
      { slug: '', title: 'Home', published: true, body: [{ type: 'hero', value: { title: 'Grass' } }, { type: 'lawns', value: { lawns: [{ name: 'Moss' }] } }, { type: 'contact', value: { title: 'Hi' } }] },
      { slug: 'about', title: 'About', published: true, body: [] },
    ],
  }));
  const config = loadConfig({ DATA_DIR: path.join(work, 'data') });
  const db = openDatabase(config.dataDir);
  await seedSite({ db, blocks: combineBlocks(gardening.blocks), config, folder: work });
  const server = createApp({ db, config, vertical: gardening }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const read = async (url, headers) => (await fetch(base + url, { headers })).text();
    const html = await read('/');
    for (const part of ['GREEN CO', '<p>Moss</p>', 'href="#lawns"', '<span>Moss</span>', 'About your garden']) assert.ok(html.includes(part), part);
    assert.equal(await read('/season'), 'spring');
    assert.equal((await fetch(`${base}/about`)).status, 200);
    assert.equal((await fetch(`${base}/packages.pdf`)).status, 404);
    assert.equal(JSON.parse(await read('/search?q=moss', { accept: 'application/json' }))[0].url, '/#lawns-1');
  } finally {
    server.closeAllConnections();
    server.close();
    db.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
});
