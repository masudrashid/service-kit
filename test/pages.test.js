// The pages of a complete site: links between them, prices by size, comparison, extras, error pages and search engines.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/core/config.js';
import { publishedPages, writePage } from '../src/core/pages.js';
import { getSettings, saveSettings } from '../src/core/settings.js';
import { editItems, startApp } from './helpers.js';

const PAGES = ['', 'services', 'pricing', 'gallery', 'about-us', 'locations', 'faq', 'contact', 'privacy', 'terms'];
const SITES = { carwash: PAGES, 'home-cleaning': PAGES, 'mobile-mechanic': ['', 'privacy', 'terms'] };
const structured = (html) => {
  const found = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html);
  return found ? JSON.parse(found[1])['@graph'] : [];
};

for (const [site, pages] of Object.entries(SITES)) test(`${site}: every page exists, and no link leads nowhere`, async () => {
  const app = await startApp({ site });
  try {
    const web = app.client();
    const slugs = publishedPages(app.db).map((page) => page.slug);
    for (const slug of pages) assert.ok(slugs.includes(slug), slug);
    assert.equal(slugs.length, pages.length + 3, 'and one page for each service');
    const html = {};
    for (const slug of slugs) html[`/${slug}`] = await web.html(`/${slug}`);
    for (const [path, page] of Object.entries(html)) {
      assert.equal(page.split('<h1').length - 1, 1, `${path} has one main heading`);
      assert.ok(!page.includes('undefined'), path);
      const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, `${path} has every id once`);
      const description = /<meta name="description" content="([^"]*)"/.exec(page)[1];
      assert.ok(description.length >= 50 && description.length <= 160, `${path}: description of ${description.length} characters`);
      for (const [, url] of page.matchAll(/<a [^>]*?href="([/#][^"]*)"/g)) {
        const [target, hash] = url.split('#');
        if (target.startsWith('/media/')) continue;
        if (target.endsWith('.pdf') || target === '/search') {
          assert.equal((await web.get(target)).status, 200, `${path} links to ${url}`);
          continue;
        }
        const there = html[target || path];
        assert.ok(there, `${path} links to ${url}`);
        if (hash) assert.ok(there.includes(`id="${hash}"`), `${path} links to ${url}`);
      }
    }
    if (html['/pricing']) assert.equal(html['/pricing'].split('aria-current="page"').length - 1, 1, 'the menu marks the current page');
  } finally {
    await app.close();
  }
});

describe('pages', () => {
  let app;
  let web;
  before(async () => {
    app = await startApp({ images: true });
    web = app.client();
  });
  after(() => app.close());
  const find = async (q) => (await fetch(`${app.base}/search?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } })).json();

  test('prices by size', async () => {
    const html = await web.html('/pricing');
    assert.equal(html.split('type="radio"').length - 1, 3);
    assert.ok(/<fieldset class="sizes" data-sizes hidden>/.test(html), 'only shown when JavaScript runs');
    assert.ok(html.includes('data-size="SUV"') && html.includes('<dd>৳1,899</dd>') && html.includes('Signature%20%28SUV%29'));
    assert.equal((await find('1899'))[0].title, 'Signature');
    editItems(app.db, 'packages', (list) => list.forEach(({ value }) => { value.sizes = []; }));
    assert.ok(!(await web.html('/pricing')).includes('data-size'), 'packages without sizes look as before');
  });

  test('comparison and extras', async () => {
    const html = await web.html('/pricing');
    assert.ok(html.includes('aria-label="Included"') && html.includes('aria-label="Not included"') && html.includes('<td>30 min</td>'));
    assert.deepEqual((await find('headlight')).map((r) => [r.kind, r.url, r.price]), [['Extra', '/pricing#extras-2', '৳1,200']]);
    writePage(app.db, { slug: 'short', title: 'S', published: true, body: [{ type: 'compare', value: { title: 'T', rows: [{ title: '<b>R</b>', answers: ['Yes'] }] } }] });
    const short = await web.html('/short');
    assert.equal(short.split('aria-label="Not included"').length - 1, 2, 'a missing answer counts as no');
    assert.ok(short.includes('&lt;b&gt;R'));
  });

  test('error pages keep the menu, and never show details', async () => {
    const missing = await web.get('/nope');
    const html = await missing.text();
    assert.equal(missing.status, 404);
    assert.ok(html.includes('Page not found') && html.includes('href="/services"') && html.includes('content="noindex"'));
    const log = console.error;
    console.error = () => {};
    try {
      app.db.exec('ALTER TABLE items RENAME TO gone');
      const broken = await web.get('/');
      const text = await broken.text();
      assert.equal(broken.status, 500);
      assert.ok(text.includes('Please try again in a moment.') && text.includes('main-nav') && !text.includes('no such table'));
      app.db.exec('ALTER TABLE settings RENAME TO gone2');
      assert.equal(await web.html('/'), 'Something went wrong.', 'plain when the design cannot be loaded either');
    } finally {
      console.error = log;
      app.db.exec('ALTER TABLE gone RENAME TO items');
      app.db.exec('ALTER TABLE gone2 RENAME TO settings');
    }
    assert.equal((await web.get('/')).status, 200);
  });

  test('sitemap, robots.txt and canonical links', async () => {
    writePage(app.db, { slug: 'secret', title: 'Secret', published: false, body: [] });
    const response = await web.get('/sitemap.xml');
    const xml = await response.text();
    assert.match(response.headers.get('content-type'), /xml/);
    assert.ok(xml.includes(`<loc>${app.base}/</loc>`) && xml.includes(`<loc>${app.base}/full-detailing</loc>`) && !xml.includes('secret'));
    const robots = await web.html('/robots.txt');
    assert.ok(robots.includes('Disallow: /admin') && robots.includes(`Sitemap: ${app.base}/sitemap.xml`));
    assert.ok((await web.html('/pricing?utm_source=x')).includes(`<link rel="canonical" href="${app.base}/pricing">`));
    assert.equal(loadConfig({ SITE_URL: 'https://example.com/' }).siteUrl, 'https://example.com');
    for (const wrong of ['example.com', 'https://example.com/shop']) assert.throws(() => loadConfig({ SITE_URL: wrong }), /SITE_URL/);
  });

  test('structured data', async () => {
    const save = (values) => saveSettings(app.db, { ...getSettings(app.db), ...values });
    assert.deepEqual(save({ tagline: '</script><b>', phone: '+8801700000000', social_links: [{ label: 'F', url: 'https://facebook.com/x' }, { label: 'M', url: 'mailto:a@b.co' }] }), []);
    const html = await web.html('/');
    const [business, faq] = structured(html);
    assert.deepEqual([business['@type'], business.name, business.telephone, business.sameAs], ['AutoWash', 'ShineWorks', '+8801700000000', ['https://facebook.com/x']]);
    assert.ok(business.image.startsWith(`${app.base}/media/`) && html.includes(`<meta property="og:image" content="${business.image}"`));
    assert.ok(!('email' in business) || business.email, 'nothing empty is sent');
    assert.equal(faq.mainEntity.length, 4);
    assert.ok(!JSON.stringify(faq).includes('**'));
    assert.deepEqual(structured(await web.html('/terms')), []);
    assert.equal(save({ schema_type: 'car wash' }).length, 1);
    save({ seo_description: '', tagline: '</script><b>' });
    assert.ok(!(await web.html('/')).includes('</script><b>'));
  });
});
