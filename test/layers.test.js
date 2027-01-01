import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { createApp } from '../src/core/app.js';
import { combineBlocks } from '../src/core/blocks.js';
import { collectionsOf } from '../src/core/content.js';
import { loadConfig } from '../src/core/config.js';
import { openDatabase } from '../src/core/db.js';
import { eyebrow, field, items, text } from '../src/core/fields.js';
import { seedSite } from '../src/core/seed.js';
import vertical from '../src/vertical.js';
import { createSite } from '../src/site.js';
import { getPageBySlug } from '../src/core/pages.js';
import { getSettings } from '../src/core/settings.js';
import { SITES, startApp } from './helpers.js';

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

for (const name of fs.readdirSync(SITES)) test(`sites/${name} fits the blocks: nothing in it is dropped when it is loaded`, () => {
  const site = JSON.parse(fs.readFileSync(path.join(SITES, name, 'site.json'), 'utf8'));
  const blocks = combineBlocks(vertical.blocks);
  const check = (fields, value, where) => {
    for (const [name, part] of Object.entries(value)) {
      const known = fields.find((f) => f.name === name);
      assert.ok(known, `${where}: unknown field "${name}"`);
      if (known.type === 'list') part.forEach((item) => check(known.fields, item, `${where} > ${name}`));
    }
  };
  for (const page of site.pages) for (const { type, value } of page.body) check(blocks[type].fields, value, type);
  const collections = collectionsOf(blocks);
  assert.deepEqual(Object.keys(site.content).sort(), Object.keys(collections).sort());
  for (const [key, list] of Object.entries(site.content)) for (const item of list) check(collections[key].fields, item, key);
  for (const { file } of site.images) assert.ok(fs.existsSync(path.join(SITES, name, 'images', file)), file);
});

test('every site folder has the same files, and commands keep sites apart', () => {
  const names = fs.readdirSync(SITES);
  const open = (args, env = {}) =>
    spawnSync(process.execPath, ['--input-type=module', '-e', `
      const { openSite } = await import(${JSON.stringify(pathToFileURL(path.join(CORE, '../site.js')).href)});
      const { name, config } = openSite();
      console.log(JSON.stringify([name, config.dataDir, config.backupDir, config.cookieName]));`, '--', ...args],
    { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
  for (const name of names) {
    for (const file of ['site.json', 'images', 'CREDITS.md', 'sample-packages.pdf']) assert.ok(fs.existsSync(path.join(SITES, name, file)), `${name}/${file}`);
    const expected = [name, path.join(SITES, name, 'data'), path.join(SITES, name, 'backups'), `${name}.sid`];
    assert.deepEqual(JSON.parse(open(['--site', name]).stdout), expected);
    assert.deepEqual(JSON.parse(open([], { SITE: name }).stdout), expected);
  }
  const wrong = open(['--site', 'nope']);
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /There is no site "nope".*carwash/);
});

test('a new site is made from a preset, without anything private', async () => {
  const sites = fs.mkdtempSync(path.join(os.tmpdir(), 'servicekit-new-'));
  try {
    fs.cpSync(path.join(SITES, 'mobile-mechanic'), path.join(sites, 'mechanic'), { recursive: true, filter: (file) => !/[\\/](data|backups|\.env)$/.test(file) });
    fs.writeFileSync(path.join(sites, 'mechanic/.env'), 'PORT=8005\nSESSION_SECRET=private-value\n');
    fs.mkdirSync(path.join(sites, 'mechanic/data'));
    const business = 'City & "Sons" $&';
    const { folder, port } = createSite({ name: 'city-mechanic', preset: 'mechanic', business, sites });
    assert.equal(port, 8006);
    assert.deepEqual(fs.readdirSync(folder).sort(), ['.env', 'CREDITS.md', 'images', 'site.json']);
    const env = fs.readFileSync(path.join(folder, '.env'), 'utf8');
    assert.match(env, /^PORT=8006$/m);
    assert.match(env, /^SESSION_SECRET=[0-9a-f]{96}$/m);
    const text = fs.readFileSync(path.join(folder, 'site.json'), 'utf8');
    assert.doesNotMatch(text, /RoadReady/i);

    const config = loadConfig({ DATA_DIR: path.join(folder, 'data') });
    const db = openDatabase(config.dataDir);
    await seedSite({ db, blocks: combineBlocks(vertical.blocks), config, folder, options: { noImages: true } });
    assert.equal(getSettings(db).business_name, business);
    assert.equal(getPageBySlug(db, '').body.find((block) => block.type === 'features').value.eyebrow, `WHY ${business.toUpperCase()}`);
    db.close();

    for (const [input, message] of [[{ name: 'city-mechanic', preset: 'mechanic' }, /already exists/], [{ name: '../x', preset: 'mechanic' }, /lower-case/], [{ name: 'x', preset: 'nope' }, /Presets: city-mechanic, mechanic/], [{}, /lower-case/]]) {
      assert.throws(() => createSite({ ...input, sites }), message);
    }
  } finally {
    fs.rmSync(sites, { recursive: true, force: true });
  }
});

test('the home cleaning site loads and says nothing about vehicles', async () => {
  const app = await startApp({ site: 'home-cleaning' });
  try {
    const html = await (await fetch(app.base)).text();
    assert.match(html, /Deep cleaning/);
    assert.match(html, /number of rooms/);
    assert.doesNotMatch(html, /\b(cars?|vehicles?|detailing|shine\w*)\b/i);
  } finally {
    await app.close();
  }
});

test('core runs with a completely different business type', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'servicekit-layers-'));
  fs.mkdirSync(path.join(work, 'views/blocks'), { recursive: true });
  fs.writeFileSync(path.join(work, 'views/blocks/lawns.html'), '<section id="{{ block.anchor }}">{% for l in v.lawns %}<p>{{ l.name }}</p>{% endfor %}</section>');
  const LAWNS = { name: 'lawns', label: 'Lawns', itemLabel: 'Lawn', icon: 'grid', titleField: 'name', fields: [text('name', 'Name')] };
  const gardening = {
    blocks: {
      lawns: {
        label: 'Lawns', icon: 'grid', anchor: 'lawns',
        search: (value) => value.lawns.map((lawn, i) => ({ kind: 'Lawn', title: lawn.name, item: i + 1 })),
        ticker: (value) => value.lawns.map((lawn) => lawn.name),
        fields: [eyebrow(), items('lawns', LAWNS), field('textarea', 'note', 'Note')],
      },
    },
    views: path.join(work, 'views'),
    wording: { service_hint: 'e.g. Mowing', message_hint: 'About your garden', search_hint: 'Lawns' },
    routes: () => express.Router().get('/season', (req, res) => res.send('spring')),
  };
  fs.writeFileSync(path.join(work, 'site.json'), JSON.stringify({
    settings: { business_name: 'Green Co' }, images: [],
    content: { lawns: [{ name: 'Moss' }, { name: 'Clover' }] },
    pages: [
      { slug: '', title: 'Home', published: true, body: [{ type: 'hero', value: { title: 'Grass' } }, { type: 'lawns', value: { lawns: ['Moss'] } }, { type: 'contact', value: { title: 'Hi' } }] },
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
    assert.ok(!html.includes('Clover'), 'a page can show only some of a list');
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
