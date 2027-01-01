// SQLite through Node's built-in driver: no native module to compile.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Schema changes: append a new entry, SQL or a function. Never edit one that has shipped.
const MIGRATIONS = [
  `
  CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);
  CREATE TABLE pages (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,            -- '' is the homepage
    title TEXT NOT NULL,
    intro TEXT NOT NULL DEFAULT '',
    seo_title TEXT NOT NULL DEFAULT '',
    meta_description TEXT NOT NULL DEFAULT '',
    published INTEGER NOT NULL DEFAULT 0,
    body TEXT NOT NULL DEFAULT '[]'       -- JSON array of blocks, see src/blocks.js
  );
  CREATE TABLE images (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    file TEXT NOT NULL,                   -- base name of the generated files
    width INTEGER NOT NULL,
    height INTEGER NOT NULL
  );
  CREATE TABLE enquiries (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    service TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL);
  CREATE TABLE sessions (sid TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL);
  `,
  // Enquiry status and notes. In the settings, the two fixed social links and the single footer menu become lists.
  `
  ALTER TABLE enquiries ADD COLUMN status TEXT NOT NULL DEFAULT 'new';
  ALTER TABLE enquiries ADD COLUMN notes TEXT NOT NULL DEFAULT '';
  UPDATE settings SET data = json_set(data,
    '$.social_links', json((
      SELECT json_group_array(json_object('label', label, 'url', url)) FROM (
        SELECT 'Facebook' AS label, data ->> '$.facebook_url' AS url
        UNION ALL SELECT 'Instagram', data ->> '$.instagram_url'
      ) WHERE coalesce(url, '') <> '')),
    '$.footer_columns', json(CASE WHEN coalesce(json_array_length(data, '$.footer_links'), 0) = 0 THEN json('[]')
      ELSE json_array(json_object('title', 'Explore', 'links', json_extract(data, '$.footer_links'))) END));
  `,
  // Services, packages and testimonials move out of the page sections into shared lists.
  // Ids are never reused (AUTOINCREMENT), so a page cannot pick up a new item in place of a deleted one.
  (db) => {
    db.exec(`CREATE TABLE items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection TEXT NOT NULL,             -- e.g. 'faqs'
      data TEXT NOT NULL,                   -- JSON, shaped by the collection's fields
      visible INTEGER NOT NULL DEFAULT 1,
      position INTEGER NOT NULL DEFAULT 0
    )`);
    const moved = { services: ['services', 'services'], pricing: ['packages', 'packages'], testimonials: ['items', 'testimonials'] };
    const insert = db.prepare('INSERT INTO items (collection, data, position) VALUES (?,?,?)');
    const ids = { services: new Map(), packages: new Map(), testimonials: new Map() };
    const sections = [];
    const pages = db.prepare('SELECT id, body FROM pages ORDER BY slug').all().map((page) => ({ id: page.id, body: JSON.parse(page.body) }));
    for (const { type, value } of pages.flatMap((page) => page.body)) {
      if (!Object.hasOwn(moved, type)) continue;
      const [field, collection] = moved[type];
      const known = ids[collection];
      const chosen = (value[field] ?? []).map((item) => {
        const data = JSON.stringify(item); // the same item on several pages becomes one
        if (!known.has(data)) known.set(data, Number(insert.run(collection, data, known.size).lastInsertRowid));
        return known.get(data);
      });
      sections.push({ value, field, known, chosen });
    }
    // A section that showed everything keeps doing so; any other keeps exactly the items it had.
    for (const { value, field, known, chosen } of sections) {
      const all = chosen.join() === [...known.values()].join();
      value[field] = all ? { show: 'all', ids: [] } : { show: 'chosen', ids: chosen };
    }
    const update = db.prepare('UPDATE pages SET body = ? WHERE id = ?');
    for (const page of pages) update.run(JSON.stringify(page.body), page.id);
  },
  // Which pages stay when the site is set to one page. Of those that exist now: pages with only text, such as a privacy policy.
  (db) => {
    db.exec('ALTER TABLE pages ADD COLUMN own_page INTEGER NOT NULL DEFAULT 1');
    for (const { id, body } of db.prepare("SELECT id, body FROM pages WHERE slug <> ''").all()) {
      if (JSON.parse(body).some((block) => block.type !== 'text')) db.prepare('UPDATE pages SET own_page = 0 WHERE id = ?').run(id);
    }
  },
];
export const SCHEMA_VERSION = MIGRATIONS.length;

export function openDatabase(dataDir) {
  fs.mkdirSync(path.join(dataDir, 'media'), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'site.sqlite3'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  const { user_version: version } = db.prepare('PRAGMA user_version').get();
  for (let i = version; i < MIGRATIONS.length; i += 1) {
    const step = MIGRATIONS[i];
    db.exec('BEGIN');
    if (typeof step === 'string') db.exec(step);
    else step(db);
    db.exec(`PRAGMA user_version = ${i + 1}; COMMIT;`);
  }
  return db;
}
