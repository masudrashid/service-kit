// "One page" or "Several pages": the same content either way, and no link that leads nowhere.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../src/core/db.js';
import { getPageBySlug, publishedPages, writePage } from '../src/core/pages.js';
import { getSettings, saveSettings } from '../src/core/settings.js';
import { signedIn, startApp } from './helpers.js';

const links = (html) => [...html.matchAll(/<a [^>]*?href="([/#][^"]*)"/g)].map((m) => m[1]).filter((url) => !url.startsWith('/media/'));

describe('one page or several', () => {
  let app;
  let web;
  const choose = (site_layout) => assert.deepEqual(saveSettings(app.db, { ...getSettings(app.db), site_layout }), []);
  before(async () => {
    app = await startApp({ images: true });
    web = app.client();
  });
  after(() => app.close());

  test('one page: hidden pages lead to their section, and every link works', async () => {
    const before = await web.html('/');
    choose('single');
    const home = await web.html('/');
    for (const page of [home, await web.html('/privacy'), await web.html('/nope'), await web.html('/search?q=wash')]) {
      for (const url of links(page)) {
        const [target, hash] = url.split('#');
        assert.ok(['', '/', '/privacy', '/terms', '/search', '/packages.pdf'].includes(target), `link to ${url}`);
        if (hash && target === '/') assert.ok(home.includes(`id="${hash}"`), url);
      }
    }
    assert.ok(!home.includes('More details') && !home.includes('More about us'), 'no links that lead to where the visitor already is');
    const to = { services: '/#services', pricing: '/#packages', gallery: '/#gallery', 'about-us': '/#about', contact: '/#contact', faq: '/#faq', 'interior-detailing': '/#services-2' };
    for (const [slug, target] of Object.entries(to)) {
      const response = await web.get(`/${slug}`);
      assert.deepEqual([response.status, response.headers.get('location')], [302, target], slug);
    }
    assert.equal((await web.get('/pricing?utm_source=x')).headers.get('location'), '/?utm_source=x#packages');
    assert.equal((await web.get('/privacy')).status, 200);
    const sitemap = await web.html('/sitemap.xml');
    assert.deepEqual([...sitemap.matchAll(/<loc>[^<]*?:\d+(\/[^<]*)</g)].map((m) => m[1]), ['/', '/privacy', '/terms']);
    const found = await (await fetch(`${app.base}/search?q=detailing`, { headers: { accept: 'application/json' } })).json();
    assert.ok(found.length && found.every((r) => r.url.startsWith('/#')));

    choose('multi');
    const strip = (html) => html.replace(/nonce="[^"]*"/g, '');
    assert.equal(strip(await web.html('/')), strip(before), 'switching back changes nothing');
    assert.equal((await web.get('/pricing')).status, 200);
  });

  test('the admin sees which pages are hidden, can still open them, and can keep one', async () => {
    choose('single');
    const admin = await signedIn(app);
    const list = await admin.html('/admin/pages');
    assert.equal(list.split('>On the homepage<').length - 1, 10);
    assert.equal((await admin.get('/pricing?preview')).status, 200);
    const page = getPageBySlug(app.db, 'pricing');
    const save = (extra) => admin.post(`/admin/pages/${page.id}`, { _csrf: admin.token, title: page.title, slug: 'pricing', published: '1', body: JSON.stringify(page.body), ...extra });
    await save({ own_page: '1' });
    assert.equal((await web.get('/pricing')).status, 200);
    assert.ok(links(await web.html('/')).includes('/pricing'));
    await save({});
    assert.equal((await web.get('/pricing')).status, 302);
    assert.match(await admin.html('/admin/pages/new'), /name="own_page" value="1" checked/);
    choose('multi');
  });

  test('a page without a matching section leads to the homepage, and links keep their section', async () => {
    choose('single');
    writePage(app.db, { slug: 'jobs', title: 'Jobs', published: true, own_page: false, body: [{ type: 'extras', value: { title: 'X' } }] });
    assert.equal((await web.get('/jobs')).headers.get('location'), '/');
    saveSettings(app.db, { ...getSettings(app.db), header_cta_url: '/pricing#packages', nav_links: [{ label: 'Out', url: 'https://example.com/pricing' }, { label: 'Add', url: '/pricing#extras' }] });
    const html = await web.html('/');
    for (const part of ['class="button button-small header-cta" href="/#packages"', 'href="https://example.com/pricing"']) assert.ok(html.includes(part), part);
    assert.ok(!html.includes('#extras'));
    choose('multi');
  });
});

test('pages from before the switch: only those with nothing but text stay', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'servicekit-layout-'));
  const old = openDatabase(dir);
  const add = (slug, ...types) => writePage(old, { slug, title: slug || 'Home', published: true, body: types.map((type) => ({ type, value: {} })) });
  add('', 'hero');
  add('privacy', 'text');
  add('prices', 'pricing', 'cta');
  old.exec('ALTER TABLE pages DROP COLUMN own_page; PRAGMA user_version = 3;');
  old.close();
  const db = openDatabase(dir);
  assert.deepEqual(publishedPages(db).map((page) => [page.slug, page.own_page]), [['', true], ['prices', false], ['privacy', true]]);
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
