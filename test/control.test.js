// Admin control: rebranding, theme, wording, enquiry follow-up, and upgrading older data.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { openDatabase, SCHEMA_VERSION } from '../src/core/db.js';
import { addImage } from '../src/core/images.js';
import { getPageBySlug, writePage } from '../src/core/pages.js';
import { getSettings, saveSettings, SETTINGS_FIELDS } from '../src/core/settings.js';
import { contrast, PRESETS, themeVars } from '../src/core/theme.js';
import { editItems, signedIn, startApp } from './helpers.js';

const picture = (background, width = 400) =>
  sharp({ create: { width, height: 200, channels: 3, background } }).png().toBuffer();

test('text stays readable whatever colours are chosen', () => {
  const defaults = Object.fromEntries(SETTINGS_FIELDS.map((f) => [f.name, f.default]));
  const colours = ['#000000', '#ffffff', '#808080', '#ff0000', '#ffff00', '#0000ff', '#21c7f3', '#b8ff5c', '#777777', '#080d16'];
  const themes = PRESETS.map((p) => p.values);
  for (const primary_color of colours) for (const accent_color of colours) for (const dark_color of colours) themes.push({ primary_color, accent_color, dark_color });
  for (const theme of themes) {
    const vars = themeVars({ ...defaults, ...theme });
    const pairs = [['--ink', '--dark'], ['--muted', '--dark'], ['--primary-text', '--dark'], ['--accent-text', '--dark'], ['--error', '--dark'],
      ['--on-primary', '--primary'], ['--on-accent', '--accent']];
    for (const [text, surface] of pairs) assert.ok(contrast(vars[text], vars[surface]) >= 4.5, `${text} on ${surface}: ${JSON.stringify(theme)}`);
  }
  const standard = themeVars(defaults);
  assert.equal(standard['--primary-text'], '#21c7f3', 'a colour that is readable already is not changed');
});

test('a database from before this version keeps its links and menu', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'servicekit-upgrade-'));
  try {
    // The first version of the database, with the settings it stored.
    const fresh = openDatabase(dir);
    fresh.exec('DROP TABLE items; ALTER TABLE pages DROP COLUMN own_page; ALTER TABLE enquiries DROP COLUMN status; ALTER TABLE enquiries DROP COLUMN notes; PRAGMA user_version = 1;');
    const old = { business_name: 'Old & "Co"', facebook_url: 'https://facebook.com/x', instagram_url: '', footer_links: [{ label: 'A', url: '/a' }] };
    fresh.prepare('INSERT INTO settings VALUES (1, ?)').run(JSON.stringify(old));
    fresh.exec("INSERT INTO enquiries (name, phone, created_at) VALUES ('Ana', '1234567', '2026-01-01T00:00:00Z')");
    fresh.close();

    const db = openDatabase(dir);
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, SCHEMA_VERSION);
    const settings = getSettings(db);
    assert.equal(settings.business_name, 'Old & "Co"');
    assert.deepEqual(settings.social_links, [{ label: 'Facebook', url: 'https://facebook.com/x' }]);
    assert.deepEqual(settings.footer_columns, [{ title: 'Explore', links: [{ label: 'A', url: '/a' }] }]);
    assert.equal(settings.text_form_name, 'Your name');
    assert.equal(db.prepare('SELECT status FROM enquiries').get().status, 'new');
    assert.deepEqual(saveSettings(db, settings), []);
    db.close();

    const empty = new DatabaseSync(path.join(dir, 'site.sqlite3'));
    empty.exec('DELETE FROM settings; DROP TABLE items; ALTER TABLE pages DROP COLUMN own_page; ALTER TABLE enquiries DROP COLUMN status; ALTER TABLE enquiries DROP COLUMN notes; PRAGMA user_version = 1;');
    empty.close();
    openDatabase(dir).close(); // a database without settings upgrades too
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('rebranding', () => {
  let app;
  let admin;
  before(async () => {
    app = await startApp({ images: true });
    admin = await signedIn(app);
  });
  after(() => app.close());

  const save = async (values) => {
    const body = JSON.stringify({ ...getSettings(app.db), ...values });
    return admin.post('/admin/settings', { _csrf: admin.token, body });
  };

  test('no fixed wording is left once every text is changed', async () => {
    const texts = SETTINGS_FIELDS.filter((f) => f.name.startsWith('text_'));
    assert.equal((await save(Object.fromEntries(texts.map((f) => [f.name, `Wort ${f.name}`])))).status, 303);
    const page = getPageBySlug(app.db, '');
    for (const { value } of page.body) {
      for (const key of Object.keys(value)) if (typeof value[key] === 'string' && /label|hint|message/.test(key)) value[key] = `Knopf ${key}`;
    }
    writePage(app.db, page, page.id);
    editItems(app.db, 'packages', (list) => list.forEach(({ value }) => { value.button_label = 'Wählen'; }));

    const web = app.client();
    await web.post('/enquiry', { name: '', phone: '', email: 'x' });
    const html = [await web.html('/'), await web.html('/search?q=zzzz'), await web.html('/search?q=wash'), await web.html('/nope')].join('\n');
    const visible = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '');
    for (const f of texts) if (f.default) assert.ok(!visible.includes(`>${f.default}<`) && !visible.includes(`"${f.default}"`), `${f.name}: "${f.default}"`);
    for (const fixed of ['Enquire on WhatsApp', 'Chat with us', 'Explore services', 'View ↗', 'interested in', 'would like to enquire']) assert.ok(!visible.includes(fixed), fixed);
    for (const name of ['form_invalid', 'form_bad_name', 'form_bad_phone', 'form_bad_email', 'not_found', 'search_none']) assert.ok(visible.includes(`Wort text_${name}`), name);

    await save(Object.fromEntries(texts.map((f) => [f.name, ''])));
    assert.equal(getSettings(app.db).text_form_name, 'Your name', 'emptied wording goes back to the standard text');
  });

  test('logo variants, tab icon, share picture and menus', async () => {
    const add = async (colour) => addImage(app.db, app.config.dataDir, await picture(colour), colour);
    const [dark, light, icon] = [await add('#111111'), await add('#eeeeee'), await add('#ff0000')];
    const file = (id) => app.db.prepare('SELECT file FROM images WHERE id = ?').get(id).file;
    const web = app.client();
    assert.equal((await web.get('/favicon.png')).status, 404);

    await save({
      logo: dark, logo_light: light, favicon: icon, share_image: icon, title_suffix: 'Suffix', seo_description: 'Default words',
      google_verification: 'abc"><script>', opening_hours: 'Sat-Thu 9-6\nFri closed', map_url: 'https://maps.example/x', address: 'Road 1',
      social_links: [{ label: 'YouTube', url: 'https://youtube.com/x' }],
      footer_columns: [{ title: 'One', links: [{ label: 'L1', url: '/l1' }] }, { title: 'Two', links: [{ label: 'L2', url: '/l2' }] }],
    });
    let html = await web.html('/');
    assert.equal(html.split(`src="/media/${file(light)}-logo.webp`).length - 1, 2, 'light logo in header and footer of a dark theme');
    assert.ok(html.includes(`/favicon.png?v=${file(icon)}`));
    assert.ok(html.includes(`content="${app.base}/media/${file(icon)}-hero.webp"`));
    assert.ok(html.includes('| Suffix</title>') && html.includes('content="Default words"'));
    assert.ok(!html.includes('abc"><script>'));
    for (const part of ['YouTube ↗', '<h2>One</h2>', '<h2>Two</h2>', 'href="/l2"', 'Fri closed', 'href="https://maps.example/x"']) assert.ok(html.includes(part), part);

    const response = await web.get('/favicon.png');
    const { format, width, height } = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.deepEqual([format, width, height], ['png', 180, 180]);

    await save({ dark_color: '#ffffff' });
    html = await web.html('/');
    assert.equal(html.split(`src="/media/${file(dark)}-logo.webp`).length - 1, 2, 'normal logo on a light theme');
    assert.ok((await web.html('/theme.css')).includes('--ink:#061019'));
  });

  test('fonts, corners and switches come from fixed lists', async () => {
    await save({ heading_font: 'Sora', body_font: 'x"; } body { display:none', corners: 'round', motion: 'nonsense', show_whatsapp_float: false, sticky_header: false });
    const css = await app.client().html('/theme.css');
    assert.ok(css.includes('"Sora"') && css.includes('"DM Sans"') && css.includes('--radius:18px') && !css.includes('display:none'));
    const html = await app.client().html('/');
    assert.ok(html.includes('href="/fonts/dm-sans-latin.woff2"') && html.includes('href="/fonts/sora-latin.woff2"') && !html.includes('googleapis'));
    assert.ok(html.includes('data-motion="full"') && html.includes('data-header="static"') && !html.includes('whatsapp-float'));
  });

  test('the live preview shows an unsaved theme, and survives a bad colour', async () => {
    const post = async (values) => (await admin.post('/admin/preview', { _csrf: admin.token, body: JSON.stringify({ ...getSettings(app.db), ...values }) })).text();
    assert.ok((await post({ primary_color: '#123456', heading_font: 'Unbounded' })).includes('--primary:#123456'));
    const html = await post({ primary_color: 'red;}x{' });
    assert.ok(html.includes('--primary:#21c7f3') && !html.includes('red;}'));
  });

  test('content saved before a field existed gets its standard text', async () => {
    writePage(app.db, { slug: 'old', title: 'Old', published: true, body: [{ type: 'services', value: { title: 'S' } }, { type: 'gallery', value: { title: 'G', images: [1] } }] });
    app.db.prepare(`UPDATE items SET data = '{"title":"Wax"}' WHERE id = (SELECT min(id) FROM items WHERE collection = 'services')`).run();
    const html = await app.client().html('/old');
    assert.ok(html.includes('Enquire on WhatsApp ↗') && html.includes('interested%20in%20Wax') && html.includes('View ↗'));
  });
});

describe('enquiry follow-up', () => {
  let app;
  let admin;
  before(async () => {
    app = await startApp();
    admin = await signedIn(app);
    const add = app.db.prepare('INSERT INTO enquiries (name, phone, message, created_at) VALUES (?,?,?,?)');
    add.run('Ana', '+8801700000001', 'Hi, "quoted"\nসালাম', '2026-12-01T00:00:00Z');
    add.run('=HYPERLINK("http://evil")', '01700000002', '', '2026-12-02T00:00:00Z');
  });
  after(() => app.close());
  const post = (id, data) => admin.post(`/admin/enquiries/${id}`, { _csrf: admin.token, ...data });

  test('status and notes are saved, and the list can be filtered', async () => {
    const response = await post(1, { status: 'booked', notes: 'Comes <b>Sunday</b>', view: 'new' });
    assert.equal(response.headers.get('location'), '/admin/enquiries?status=new');
    assert.equal((await post(1, { status: 'hacked' })).status, 404);
    assert.equal((await post(99, { status: 'new' })).status, 404);
    assert.equal((await post(2, { status: 'new', view: '//evil.com' })).headers.get('location'), '/admin/enquiries');
    const booked = await admin.html('/admin/enquiries?status=booked');
    assert.ok(booked.includes('Ana') && !booked.includes('HYPERLINK') && booked.includes('Comes &lt;b&gt;Sunday'));
    assert.ok((await admin.html('/admin/enquiries?status=nope')).includes('HYPERLINK'));
    assert.match(await admin.html('/admin'), /class="badge"[^>]*>1</);
  });

  test('CSV export is safe to open in a spreadsheet, and needs a sign-in', async () => {
    const response = await admin.get('/admin/enquiries.csv');
    assert.match(response.headers.get('content-type'), /text\/csv/);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const csv = bytes.toString();
    assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"")"`));
    assert.ok(csv.includes('"Hi, ""quoted""\nসালাম"') && csv.includes(`"'+8801700000001"`) && csv.includes('"Booked"'));
    assert.ok(!(await admin.html('/admin/enquiries.csv?status=booked')).includes('HYPERLINK'));
    assert.equal((await app.client().get('/admin/enquiries.csv')).headers.get('location'), '/admin/login');
    assert.equal((await admin.post('/admin/enquiries/1', { status: 'done' })).status, 403, 'needs the CSRF token');
  });
});
