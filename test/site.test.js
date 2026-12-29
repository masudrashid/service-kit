import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { listImages } from '../src/images.js';
import { getPageBySlug, writePage } from '../src/pages.js';
import { accentHeadline, richText, whatsappUrl } from '../src/render.js';
import { getSettings, saveSettings } from '../src/settings.js';
import { seed } from '../scripts/seed.js';
import { startApp } from './helpers.js';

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

  test('custom service WhatsApp message is used', async () => {
    const page = getPageBySlug(app.db, '');
    page.body.find((b) => b.type === 'services').value.services[0].whatsapp_message = 'CUSTOM MSG';
    writePage(app.db, page, page.id);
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
    assert.equal(listImages(app.db).length, 10);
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
