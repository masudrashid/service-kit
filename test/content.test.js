// Shared content: one item on many pages, choosing, hiding, deleting, and moving older pages over.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../src/core/db.js';
import { listItems } from '../src/core/content.js';
import { getPageBySlug, writePage } from '../src/core/pages.js';
import { collections, editItems, signedIn, startApp } from './helpers.js';

const titles = (db, name) => listItems(db, collections[name]).map(({ value }) => value[collections[name].titleField]);
const has = (html, ...names) => names.map((name) => html.includes(`<h3>${name}</h3>`));

describe('shared content', () => {
  let app;
  let admin;
  before(async () => {
    app = await startApp();
    admin = await signedIn(app);
  });
  after(() => app.close());
  beforeEach(() => app.db.exec("DELETE FROM pages WHERE slug <> ''"));

  const list = (name) => listItems(app.db, collections[name]);
  const save = (name, input) => admin.post(`/admin/content/${name}`, { _csrf: admin.token, body: JSON.stringify(input) });
  const addPage = (slug, body, published = true) => writePage(app.db, { slug, title: `Page ${slug}`, published, body });
  const find = async (q) => (await fetch(`${app.base}/search?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } })).json();

  test('one edit reaches every page, the search and the price list', async () => {
    const [essential, signature] = list('packages');
    addPage('prices', [{ type: 'pricing', value: { title: 'P', packages: { show: 'chosen', ids: [signature.id, essential.id] } } }]);
    const pdf = async () => (await (await app.client().get('/prices/packages.pdf')).arrayBuffer()).byteLength;
    const before = await pdf();
    const items = list('packages');
    items[1].value.price = '৳1,777';
    items[1].value.description = 'A longer description than before. '.repeat(12);
    assert.equal((await save('packages', { items })).status, 303);
    for (const url of ['/', '/prices']) assert.ok((await app.client().html(url)).includes('৳1,777'), url);
    const html = await app.client().html('/prices');
    assert.ok(html.indexOf('<h3>Signature</h3>') < html.indexOf('<h3>Essential</h3>'), 'chosen items keep the order of the page');
    assert.deepEqual(has(html, 'Ultimate'), [false]);
    assert.deepEqual((await find('1777')).map((r) => r.url), ['/#packages-2'], 'listed once, although it is on two pages');
    assert.notEqual(await pdf(), before);
  });

  test('hidden items leave the site but stay in the list; new ones appear only where all are shown', async () => {
    const [exterior] = list('services');
    addPage('one', [{ type: 'services', value: { title: 'S', services: { show: 'chosen', ids: [exterior.id] } } }]);
    const items = list('services');
    items[0].visible = false;
    await save('services', { items: [...items, { id: 0, value: { title: 'Engine bay' } }] });
    assert.deepEqual(has(await app.client().html('/'), 'Exterior wash', 'Engine bay'), [false, true]);
    const one = await app.client().html('/one');
    assert.ok(!one.includes('id="services"'), 'a section with nothing to show is left out');
    assert.ok((await find('exterior')).every((r) => r.title !== 'Exterior wash'), 'not in the search either');
    assert.ok((await admin.html('/admin/content/services')).includes('Exterior wash'));
    editItems(app.db, 'services', (all) => all.forEach((item) => { item.visible = true; }));
    assert.ok((await app.client().html('/one')).includes('Exterior wash'));
  });

  test('deleting: pages using the item are named, it disappears, and its id is not given to a new one', async () => {
    const items = list('testimonials');
    const last = items.at(-1);
    addPage('about', [{ type: 'testimonials', value: { title: 'T', items: { show: 'chosen', ids: [last.id] } } }], false);
    const data = JSON.parse(/id="editor-data">(.*?)<\/script>/s.exec(await admin.html('/admin/content/testimonials'))[1]);
    assert.deepEqual(data.usage.chosen[last.id], ['Page about (draft)']);
    assert.deepEqual(data.usage.all, ['ShineWorks Car Wash']);
    await save('testimonials', { items: items.slice(0, -1), removed: [last.id] });
    await save('testimonials', { items: [...list('testimonials'), { id: 0, value: { quote: 'New', customer: 'Zed' } }] });
    assert.ok(list('testimonials').every((item) => item.id !== last.id));
    assert.ok(!(await admin.html('/about?preview')).includes('Zed'));
  });

  test('an item someone else added meanwhile is kept, and other lists cannot be touched', async () => {
    const mine = list('faqs');
    editItems(app.db, 'faqs', (all) => [...all, { id: 0, value: { question: 'Theirs?', answer: 'Yes' } }]);
    const service = list('services')[0];
    await save('faqs', { items: mine.reverse(), removed: [service.id] });
    assert.deepEqual(titles(app.db, 'faqs').at(-1), 'Theirs?');
    assert.equal(titles(app.db, 'faqs').length, mine.length + 1);
    await save('faqs', { items: [{ id: service.id, value: { question: 'Q', answer: 'A' } }, ...list('faqs')] });
    assert.equal(list('services')[0].value.title, service.value.title);
  });

  test('mistakes are reported and nothing is lost or saved', async () => {
    const before = list('faqs');
    const bad = await save('faqs', { items: [{ id: before[0].id, value: { question: '', answer: 'Kept text' } }], removed: [before[1].id] });
    const html = await bad.text();
    assert.equal(bad.status, 422);
    assert.ok(html.includes('Question 1: Question is required.') && html.includes('Kept text') && html.includes(`"removed":[${before[1].id}]`));
    assert.deepEqual(list('faqs'), before);
    assert.equal((await save('locations', { items: [{ value: { name: 'N', address: 'A', map_url: 'javascript:alert(1)' } }] })).status, 422);
    assert.equal((await save('nope', { items: [] })).status, 404);
    assert.equal((await admin.get('/admin/content/constructor')).status, 404);
    assert.equal((await admin.post('/admin/content/faqs', { body: '{"items":[]}' })).status, 403, 'needs the CSRF token');
    assert.equal((await app.client().get('/admin/content/faqs')).headers.get('location'), '/admin/login');
  });

  test('FAQ and locations are shown safely and can be found', async () => {
    editItems(app.db, 'faqs', (all) => [{ id: 0, value: { question: 'Is <b>wax</b> included?', answer: '**Yes**, <script>x</script>' } }, ...all]);
    addPage('faq', [{ type: 'faq', value: { title: 'F' } }, { type: 'locations', value: { title: 'L' } }]);
    const html = await app.client().html('/faq');
    assert.ok(html.includes('Is &lt;b&gt;wax&lt;/b&gt; included?') && html.includes('<strong>Yes</strong>') && !html.includes('<script>x'));
    assert.deepEqual((await find('wax included')).map((r) => [r.kind, r.url]), [['Question', '/faq#faq-1']]);
    assert.deepEqual((await find('satmasjid')).map((r) => [r.kind, r.url]), [['Location', '/#locations-2']]);
    assert.ok(html.includes('Get directions ↗') && html.includes('api=1&amp;query='));
  });

  test('the page editor saves a choice, and the preview shows it', async () => {
    const page = getPageBySlug(app.db, '');
    const [first, second] = list('services');
    const services = page.body.find((block) => block.type === 'services').value;
    services.services = { show: 'chosen', ids: [second.id, 'x', -1] };
    const body = JSON.stringify(page.body);
    const preview = await (await admin.post('/admin/preview', { _csrf: admin.token, title: 'T', body })).text();
    assert.deepEqual([first, second].map(({ value }) => preview.includes(`<h3><a href="${value.page_url}">${value.title}<`)), [false, true]);
    await admin.post(`/admin/pages/${page.id}`, { _csrf: admin.token, title: page.title, body });
    const saved = getPageBySlug(app.db, '').body.find((block) => block.type === 'services').value.services;
    assert.deepEqual(saved, { show: 'chosen', ids: [second.id] });
    assert.ok((await admin.html(`/admin/pages/${page.id}`)).includes(`"title":"${second.value.title}"`));
  });
});

test('pages from before shared content keep showing exactly what they did', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'servicekit-items-'));
  try {
    const old = openDatabase(dir);
    old.exec('DROP TABLE items; PRAGMA user_version = 2;');
    const wash = { title: 'Wash', price: '5' };
    const wax = { title: 'Wax "deluxe"', image: 3 };
    writePage(old, { slug: '', title: 'Home', published: true, body: [
      { type: 'hero', value: { title: 'H' } }, { type: 'services', value: { title: 'S', services: [wash, wax] } }, { type: 'pricing', value: { packages: [] } }] });
    writePage(old, { slug: 'b', title: 'B', body: [{ type: 'services', value: { services: [wax] } }, { type: 'testimonials', value: { title: 'T' } }] });
    writePage(old, { slug: 'c', title: 'C', body: [{ type: 'services', value: { services: [wax, wash] } }] });
    old.exec('ALTER TABLE pages DROP COLUMN own_page');
    old.close();

    const db = openDatabase(dir);
    assert.deepEqual(titles(db, 'services'), ['Wash', 'Wax "deluxe"'], 'the same item on several pages becomes one');
    const field = (slug) => getPageBySlug(db, slug).body.find((block) => block.type === 'services').value.services;
    const [a, b] = listItems(db, collections.services).map((item) => item.id);
    assert.deepEqual(field(''), { show: 'all', ids: [] });
    assert.deepEqual(field('b'), { show: 'chosen', ids: [b] });
    assert.deepEqual(field('c'), { show: 'chosen', ids: [b, a] });
    assert.equal(listItems(db, collections.services)[1].value.image, 3);
    assert.equal(getPageBySlug(db, '').body[0].value.title, 'H');
    db.close();
    openDatabase(dir).close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
