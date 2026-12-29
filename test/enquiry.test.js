import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.js';

const VALID = { name: 'Alex Morgan', phone: '+880 1712 345678', email: '', service: 'Full detailing' };
const count = (app) => app.db.prepare('SELECT count(*) AS n FROM enquiries').get().n;

describe('enquiry form', () => {
  let app;
  const start = async (options) => (app = await startApp(options));
  afterEach(() => app.close());

  test('saves, notifies and shows a thank-you once', async () => {
    await start({ env: { ENQUIRY_NOTIFICATION_EMAILS: 'ops@example.com' } });
    const web = app.client();
    const response = await web.post('/enquiry', { ...VALID, next: '/' });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), '/#contact');
    assert.equal(count(app), 1);
    assert.deepEqual(app.mail[0].to.sort(), ['ops@example.com', 'owner@example.com']);
    assert.ok((await web.html('/')).includes('Your request has been received'));
    assert.ok(!(await web.html('/')).includes('Your request has been received'));
  });

  test('rejects bad input and keeps what was typed', async () => {
    await start();
    const web = app.client();
    for (const bad of [{ name: '' }, { phone: 'abc' }, { phone: '123' }, { email: 'not-an-email' }]) {
      await web.post('/enquiry', { ...VALID, ...bad, next: '/' });
      const html = await web.html('/');
      assert.ok(html.includes('field-error'), JSON.stringify(bad));
      assert.ok(html.includes('Please check the highlighted fields'));
    }
    assert.equal(count(app), 0);
  });

  test('never redirects to another site', async () => {
    await start();
    for (const evil of ['https://evil.example.com/x', '//evil.example.com/', 'javascript:alert(1)', '/\\evil.com']) {
      const response = await app.client().post('/enquiry', { ...VALID, next: evil });
      assert.equal(response.headers.get('location'), '/#contact', evil);
    }
  });

  test('blocks cross-site posts', async () => {
    await start();
    const response = await app.client().post('/enquiry', VALID, { origin: 'https://evil.example.com' });
    assert.equal(response.status, 403);
    assert.equal(count(app), 0);
  });

  test('honeypot drops silently', async () => {
    await start();
    const response = await app.client().post('/enquiry', { ...VALID, website: 'http://spam.example' });
    assert.equal(response.status, 303);
    assert.equal(count(app), 0);
  });

  test('rate limit', async () => {
    await start({ env: { ENQUIRY_RATE_LIMIT: '2' } });
    for (let i = 0; i < 3; i += 1) await app.client().post('/enquiry', VALID);
    assert.equal(count(app), 2);
  });

  test('an email failure does not lose the enquiry', async () => {
    await start({ send: async () => { throw new Error('SMTP down'); } });
    const response = await app.client().post('/enquiry', VALID);
    assert.equal(response.status, 303);
    assert.equal(count(app), 1);
  });
});
