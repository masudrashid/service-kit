import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { listImages } from '../src/images.js';
import { getPageBySlug } from '../src/pages.js';
import { getSettings } from '../src/settings.js';
import { csrfFrom, signedIn, startApp } from './helpers.js';

describe('admin', () => {
  let app;
  let admin;
  before(async () => {
    app = await startApp();
    admin = await signedIn(app);
  });
  after(() => app.close());

  const page = (extra) => ({
    _csrf: admin.token,
    title: 'About us',
    slug: 'about',
    body: JSON.stringify([{ type: 'text', value: { title: 'Who we are', body: 'Hello <b>there</b>' } }]),
    ...extra,
  });

  test('requires sign-in', async () => {
    const anonymous = app.client();
    for (const url of ['/admin', '/admin/settings', '/admin/enquiries', '/admin/images']) {
      assert.equal((await anonymous.get(url)).headers.get('location'), '/admin/login', url);
    }
    assert.equal((await anonymous.post('/admin/pages/new', {})).status, 303);
  });

  test('rejects a wrong password', async () => {
    const web = app.client();
    const token = csrfFrom(await web.html('/admin/login'));
    const response = await web.post('/admin/login', { _csrf: token, username: 'admin', password: 'nope' });
    assert.equal(response.status, 401);
  });

  test('rejects a missing CSRF token', async () => {
    assert.equal((await admin.post('/admin/pages/new', page({ _csrf: '' }))).status, 403);
  });

  test('every admin screen renders', async () => {
    const home = getPageBySlug(app.db, '');
    for (const url of ['', '/pages/new', `/pages/${home.id}`, '/settings', '/images', '/enquiries', '/password']) {
      assert.equal((await admin.get(`/admin${url}`)).status, 200, url);
    }
  });

  test('creates a draft, previews it, publishes it and deletes it', async () => {
    const created = await admin.post('/admin/pages/new', page());
    assert.equal(created.status, 303);
    const url = created.headers.get('location');

    assert.equal((await app.client().get('/about')).status, 404);
    assert.equal((await admin.get('/about?preview')).status, 200);

    await admin.post(url, page({ published: '1' }));
    const html = await app.client().html('/about');
    assert.ok(html.includes('Who we are'));
    assert.ok(html.includes('&#60;b&#62;there'));

    await admin.post(`${url}/delete`, { _csrf: admin.token });
    assert.equal((await app.client().get('/about')).status, 404);
  });

  test('validates pages', async () => {
    assert.equal((await admin.post('/admin/pages/new', page({ slug: 'admin' }))).status, 422);
    assert.equal((await admin.post('/admin/pages/new', page({ title: '' }))).status, 422);
  });

  test('saves settings', async () => {
    const value = { ...getSettings(app.db), business_name: 'Glossy Garage', primary_color: '#ff0000' };
    const response = await admin.post('/admin/settings', { _csrf: admin.token, body: JSON.stringify(value) });
    assert.equal(response.status, 303);
    assert.ok((await app.client().html('/')).includes('GLOSSY GARAGE'));
    assert.ok((await app.client().html('/theme.css')).includes('#ff0000'));
  });

  const upload = (blob, name) => {
    const form = new FormData();
    form.set('_csrf', admin.token);
    form.set('file', blob, name);
    return admin.upload('/admin/images', form);
  };

  test('uploads and deletes an image, and rejects non-images', async () => {
    assert.equal((await upload(new Blob(['<svg onload="x"/>']), 'x.svg')).status, 422);

    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#000' } }).png().toBuffer();
    assert.equal((await upload(new Blob([png]), 'black.png')).status, 303);
    const [image] = listImages(app.db);
    assert.equal(image.title, 'black');
    assert.equal((await app.client().get(`/media/${image.file}-hero.webp`)).status, 200);

    await admin.post(`/admin/images/${image.id}/delete`, { _csrf: admin.token });
    assert.equal(listImages(app.db).length, 0);
  });

  test('signs out', async () => {
    await admin.post('/admin/logout', { _csrf: admin.token });
    assert.equal((await admin.get('/admin')).status, 303);
  });
});
