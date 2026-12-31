import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writePage } from '../src/core/pages.js';
import { getSettings, saveSettings } from '../src/core/settings.js';
import { startApp } from './helpers.js';

describe('search', () => {
  let app;
  before(async () => {
    app = await startApp();
    const text = (title, body) => ({ type: 'text', value: { title, body } });
    writePage(app.db, { slug: 'about', title: 'About us', published: true, body: [text('Our café', '**Ceramic** coating'), text('বাংলা', 'গাড়ি ধোয়া')] });
    writePage(app.db, { slug: 'draft', title: 'Secret draft', published: false, body: [] });
  });
  after(() => app.close());

  const find = async (q) => {
    const response = await fetch(`${app.base}/search?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } });
    return response.json();
  };

  test('finds services, packages and text, best title match first', async () => {
    const interior = await find('INTERIOR detail');
    assert.deepEqual([interior[0].kind, interior[0].title, interior[0].url], ['Service', 'Interior detailing', '/#services-2']);
    assert.ok(interior.some((r) => r.title === 'Ultimate'), 'matches package features');
    assert.equal((await find('1499')).find((r) => r.kind === 'Package').title, 'Signature');
    assert.equal((await find('ceramic'))[0].text, 'Ceramic coating');
    assert.equal((await find('cafe'))[0].url, '/about#text');
    assert.equal((await find('গাড়ি'))[0].url, '/about#text-section2');
  });

  test('result links point at ids that exist once', async () => {
    const html = await app.client().html('/');
    for (const id of ['services-2', 'packages-3']) assert.equal(html.split(`id="${id}"`).length - 1, 1, id);
    assert.ok((await app.client().html('/about')).includes('id="text-section2"'));
  });

  test('hides drafts, and handles empty and odd input', async () => {
    assert.deepEqual(await find('secret'), []);
    assert.deepEqual(await find('   '), []);
    assert.deepEqual(await find('.*'), []);
    assert.equal((await app.client().get('/search?q[]=a&q[]=b')).status, 200);
  });

  test('the page works without JavaScript and escapes the query', async () => {
    const web = app.client();
    assert.ok((await web.html('/search?q=signature')).includes('href="/#packages-2"'));
    const html = await web.html(`/search?q=${encodeURIComponent('"><script>x')}`);
    assert.ok(!html.includes('<script>x'));
    assert.ok(html.includes('Nothing found'));
  });

  test('can be turned off', async () => {
    saveSettings(app.db, { ...getSettings(app.db), show_search: false });
    assert.equal((await app.client().get('/search')).status, 404);
    assert.ok(!(await app.client().html('/')).includes('search-open'));
  });
});
