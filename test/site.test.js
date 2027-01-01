import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/core/config.js';
import { listImages } from '../src/core/images.js';
import { getPageBySlug, writePage } from '../src/core/pages.js';
import { accentHeadline, richText, whatsappUrl } from '../src/core/render.js';
import { getSettings, saveSettings } from '../src/core/settings.js';
import { editItems, seed, startApp } from './helpers.js';

test('whatsappUrl', () => {
  assert.equal(whatsappUrl('', 'hi'), '');
  assert.equal(
    whatsappUrl('+880 1700-000000', 'Hi there & more'),
    'https://wa.me/8801700000000?text=Hi%20there%20%26%20more',
  );
});

test('headline and rich text are escaped', () => {
  assert.equal(accentHeadline('A cleaner car. A better drive.'), 'A cleaner car.<br><span>A better drive.</span>');
  assert.equal(accentHeadline('One line only'), 'One line only');
  assert.ok(!accentHeadline('Hi. <script>x</script>').includes('<script>'));
  assert.ok(!richText('<img src=x onerror=alert(1)>').includes('<img'));
  assert.equal(richText('- a\n- **b**'), '<ul><li>a</li><li><strong>b</strong></li></ul>');
});

test('text may follow a heading directly', () => {
  assert.equal(richText('## One\nText\n## Two\n- a\n- b'), '<h3>One</h3><p>Text</p><h3>Two</h3><ul><li>a</li><li>b</li></ul>');
});

test('production refuses a weak session secret', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production', SESSION_SECRET: 'short' }), /SESSION_SECRET/);
  assert.equal(loadConfig({ NODE_ENV: 'production', SESSION_SECRET: 'x'.repeat(40) }).secureCookies, true);
});

describe('public site', () => {
  let app;
  before(async () => {
    app = await startApp({ images: true });
  });
  after(() => app.close());

  test('homepage renders sections and demo photos', async () => {
    const response = await app.client().get('/');
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.ok(html.includes('A cleaner car.'));
    assert.ok(html.includes('fetchpriority="high"'));
    assert.ok(html.match(/loading="lazy"/g).length >= 9);
    assert.ok(html.includes('SUV covered in snow foam'));
    for (const id of ['contact', 'services', 'packages', 'gallery']) {
      assert.equal(html.split(`id="${id}"`).length - 1, 1, id);
    }
  });

  test('generated image files are served', async () => {
    const [image] = listImages(app.db);
    const response = await app.client().get(`/media/${image.file}-card.webp`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/webp');
  });

  test('theme colours, security headers and 404', async () => {
    const web = app.client();
    assert.ok((await web.html('/theme.css')).includes('--primary:#21c7f3'));
    assert.match((await web.get('/')).headers.get('content-security-policy'), /script-src 'self' 'nonce-/);
    // "no-referrer" would make real browsers fail the same-origin check on form posts.
    assert.equal((await web.get('/')).headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal((await web.get('/nope')).status, 404);
  });

  test('packages PDF downloads, and follows edits', async () => {
    const web = app.client();
    assert.ok((await web.html('/')).includes('href="/packages.pdf"'));
    const response = await web.get('/packages.pdf');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/pdf');
    assert.match(response.headers.get('content-disposition'), /attachment; filename="?shineworks-packages\.pdf/);
    const first = Buffer.from(await response.arrayBuffer());
    assert.equal(first.subarray(0, 5).toString(), '%PDF-');

    const page = getPageBySlug(app.db, '');
    const pricing = page.body.find((b) => b.type === 'pricing').value;
    pricing.pdf_label = '';
    writePage(app.db, page, page.id);
    editItems(app.db, 'packages', ([first]) => { first.value.features = Array.from({ length: 100 }, (_, i) => `Feature ${i} `.repeat(12).trim()); });
    const longer = Buffer.from(await (await web.get('/packages.pdf')).arrayBuffer());
    const pages = (pdf) => pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g).length;
    assert.equal(pages(first), 1);
    assert.ok(pages(longer) > 2);
    assert.ok(!(await web.html('/')).includes('packages.pdf'), 'an empty label hides the button');
  });

  test('packages PDF is not served for drafts or pages without packages', async () => {
    const value = { title: 'T', packages: { show: 'all', ids: [] } };
    writePage(app.db, { slug: 'draft', title: 'Draft', published: false, body: [{ type: 'pricing', value }] });
    writePage(app.db, { slug: 'plain', title: 'Plain', published: true, body: [{ type: 'pricing', value: { title: 'T', packages: { show: 'chosen', ids: [999] } } }] });
    for (const slug of ['draft', 'plain', 'missing']) {
      assert.equal((await app.client().get(`/${slug}/packages.pdf`)).status, 404, slug);
    }
    app.db.prepare("DELETE FROM pages WHERE slug <> ''").run();
  });

  test('custom service WhatsApp message is used', async () => {
    editItems(app.db, 'services', ([first]) => { first.value.whatsapp_message = 'CUSTOM MSG'; });
    const html = await app.client().html('/');
    assert.ok(html.includes('?text=CUSTOM%20MSG'));
    assert.ok(html.includes("Hello%21%20I%27m%20interested%20in%20Interior%20detailing"));
  });

  test('settings reject CSS injection and javascript: links', () => {
    const bad = { ...getSettings(app.db), primary_color: 'red;} body{display:none' };
    assert.ok(saveSettings(app.db, bad).length);
    const link = { ...getSettings(app.db), nav_links: [{ label: 'x', url: 'javascript:alert(1)' }] };
    assert.ok(saveSettings(app.db, link).length);
    assert.equal(getSettings(app.db).primary_color, '#21c7f3');
  });

  test('seeding again changes nothing', async () => {
    saveSettings(app.db, { ...getSettings(app.db), whatsapp_number: '8801811111111' });
    await seed(app.db, app.config, { whatsapp: '8801700000000' });
    assert.equal(getSettings(app.db).whatsapp_number, '8801811111111');
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM pages').get().n, 1);
    assert.equal(listImages(app.db).length, 12);
  });
});

test('WhatsApp links are hidden without a number', async () => {
  const app = await startApp({ whatsapp: '' });
  try {
    assert.ok(!(await app.client().html('/')).includes('wa.me'));
  } finally {
    await app.close();
  }
});
