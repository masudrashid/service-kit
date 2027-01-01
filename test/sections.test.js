// The sections that make a page lively: hero layouts, numbers, features, steps, before/after, photo or video.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FEATURE_ICONS } from '../src/core/blocks.js';
import { listImages } from '../src/core/images.js';
import { writePage } from '../src/core/pages.js';
import { getSettings, saveSettings } from '../src/core/settings.js';
import { videoEmbed } from '../src/core/validate.js';
import { signedIn, startApp } from './helpers.js';

test('only single YouTube and Vimeo videos can be embedded', () => {
  const youtube = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';
  for (const link of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtu.be/dQw4w9WgXcQ?si=x', 'https://m.youtube.com/shorts/dQw4w9WgXcQ']) {
    assert.equal(videoEmbed(link), youtube, link);
  }
  assert.equal(videoEmbed('https://vimeo.com/123456'), 'https://player.vimeo.com/video/123456');
  assert.equal(videoEmbed('https://vimeo.com/123456/abc123'), 'https://player.vimeo.com/video/123456?h=abc123');
  for (const link of ['', undefined, 'x', 'http://youtu.be/dQw4w9WgXcQ', 'https://youtube.com/@channel', 'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/"><script>', 'javascript:alert(1)', 'https://vimeo.com/channels/x']) assert.equal(videoEmbed(link), '', String(link));
});

test('every icon an admin can pick exists', () => {
  const sprite = fs.readFileSync(path.join(import.meta.dirname, '../public/icons.svg'), 'utf8');
  for (const name of Object.keys(FEATURE_ICONS)) assert.ok(sprite.includes(`<symbol id="${name}"`), name);
});

describe('sections', () => {
  let app;
  let admin;
  before(async () => {
    app = await startApp({ images: true });
    admin = await signedIn(app);
  });
  after(() => app.close());
  const show = async (type, value) => {
    app.db.exec("DELETE FROM pages WHERE slug = 'x'");
    writePage(app.db, { slug: 'x', title: 'X', published: true, body: [{ type, value }] });
    const response = await app.client().get('/x');
    assert.equal(response.status, 200, type);
    return (await response.text()).split('<main')[1].split('</main>')[0];
  };

  test('all of them are in the demo, and none breaks when it is empty', async () => {
    const html = await app.client().html('/');
    for (const part of ['hero-proof', 'id="about"', 'id="why-us"', 'id="before-after"', 'id="how-it-works"', 'class="stats"', 'data-compare']) assert.ok(html.includes(part), part);
    for (const type of ['hero', 'text_media', 'features', 'steps', 'stats', 'before_after']) assert.ok(!(await show(type, {})).includes('undefined'), type);
  });

  test('hero layouts', async () => {
    const image = listImages(app.db)[0].id;
    assert.ok((await show('hero', { title: 'T', image })).includes('hero-full'), 'a hero saved earlier keeps its look');
    const split = await show('hero', { title: 'T', image, layout: 'split' });
    assert.ok(split.includes('hero-side') && !split.includes('hero-bg'));
    assert.ok((await show('hero', { title: 'T', image, layout: 'center' })).includes('hero-center'));
  });

  test('a video stays a link until it is played', async () => {
    const html = await show('text_media', { title: 'T', video_url: 'https://youtu.be/dQw4w9WgXcQ', video_label: 'Abspielen' });
    assert.ok(html.includes('data-player="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"') && html.includes('Abspielen') && !html.includes('<iframe'));
    const policy = (await app.client().get('/x')).headers.get('content-security-policy');
    assert.match(policy, /frame-src 'self' https:\/\/www\.youtube-nocookie\.com https:\/\/player\.vimeo\.com/);
    const body = JSON.stringify([{ type: 'text_media', value: { title: 'T', video_url: 'https://example.com/film.mp4' } }]);
    const response = await admin.post('/admin/pages/new', { _csrf: admin.token, title: 'V', slug: 'v', body });
    assert.equal(response.status, 422);
    assert.ok((await response.text()).includes('YouTube or Vimeo'));
  });

  test('before and after needs both photos, and never crops them', async () => {
    const [a, b] = listImages(app.db);
    const html = await show('before_after', { title: 'T', pairs: [{ before: a.id, after: b.id, caption: '<i>Door</i>' }, { before: a.id, after: null }, { before: a.id, after: 999 }] });
    assert.equal(html.split('data-compare').length - 1, 1);
    assert.ok(html.includes(`${a.file}-full.webp`) && html.includes(`${b.file}-full.webp`) && html.includes('&lt;i&gt;Door'));
  });

  test('features and steps can be found by the search', async () => {
    const find = async (q) => (await fetch(`${app.base}/search?q=${q}`, { headers: { accept: 'application/json' } })).json();
    assert.equal((await find('microfibre'))[0].url, '/#why-us');
    assert.equal((await find('drop+it+off'))[0].url, '/#how-it-works');
  });

  test('call bar, call button and areas', async () => {
    const save = (values) => saveSettings(app.db, { ...getSettings(app.db), ...values });
    const hero = { title: 'T', show_call: true };
    assert.ok(!(await show('hero', hero)).includes('tel:'), 'no call button without a phone number');
    assert.ok(!(await app.client().html('/')).includes('call-bar'), 'off unless an admin turns it on');
    save({ phone: '+880 1700 000000', show_call_bar: true, call_bar_text: 'Day <b>and</b> night' });
    assert.ok((await show('hero', hero)).includes('href="tel:+880 1700 000000"'));
    let html = await app.client().html('/');
    assert.ok(html.includes('Day &lt;b&gt;and') && html.includes('call-whatsapp') && !html.includes('whatsapp-float'));
    save({ phone: '', whatsapp_number: '' });
    html = (await app.client().html('/')).split('class="call-bar"')[1];
    assert.ok(html.includes('href="/contact"'), 'never an empty bar');
    const areas = await show('coverage', { title: 'Areas', areas: ['North <i>', 'South'] });
    assert.ok(areas.includes('North &lt;i&gt;') && areas.split('<li>').length - 1 === 2 && areas.includes('id="areas"'));
  });
});
