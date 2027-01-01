import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/core/app.js';
import { loadConfig } from '../src/core/config.js';
import { openDatabase } from '../src/core/db.js';
import { upsertUser } from '../src/core/security.js';
import { combineBlocks } from '../src/core/blocks.js';
import { collectionsOf, listItems, saveItems } from '../src/core/content.js';
import { seedSite } from '../src/core/seed.js';
import vertical from '../src/vertical.js';

export const SITES = path.join(import.meta.dirname, '../sites');
export const seed = (db, config, options) =>
  seedSite({ db, blocks: combineBlocks(vertical.blocks), config, folder: path.join(SITES, options?.site ?? 'carwash'), options });

export const collections = collectionsOf(combineBlocks(vertical.blocks));
/** Saves a shared list after `change(items)` has edited it. Returns the error messages. */
export function editItems(db, name, change) {
  const list = listItems(db, collections[name]);
  return saveItems(db, collections[name], { items: change(list) ?? list });
}

export const PASSWORD = 'test-password-123';

/** A seeded app on a random port with its own temporary data folder. */
export async function startApp({ env = {}, images = false, whatsapp = '8801700000000', site, send } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'servicekit-'));
  const config = loadConfig({ DATA_DIR: dataDir, ...env });
  const db = openDatabase(config.dataDir);
  const mail = [];
  await seed(db, config, { noImages: !images, whatsapp, site, email: 'owner@example.com' });
  await upsertUser(db, 'admin', PASSWORD);
  const app = createApp({ db, config, vertical, send: send ?? (async (message) => mail.push(message)) });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    base, db, config, mail,
    client: () => client(base),
    async close() {
      server.closeAllConnections();
      server.close();
      db.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

/** fetch() with a cookie jar and no automatic redirects. */
export function client(base) {
  let cookie = '';
  const request = async (url, options = {}) => {
    const response = await fetch(base + url, {
      redirect: 'manual',
      ...options,
      headers: { ...(cookie && { cookie }), ...options.headers },
    });
    const set = response.headers.getSetCookie()[0];
    if (set) cookie = set.split(';')[0];
    return response;
  };
  return {
    get: (url) => request(url),
    html: async (url) => (await request(url)).text(),
    post: (url, data, headers) => request(url, { method: 'POST', body: new URLSearchParams(data), headers }),
    upload: (url, form) => request(url, { method: 'POST', body: form }),
  };
}

export const csrfFrom = (html) => /name="_csrf" value="([0-9a-f]+)"/.exec(html)[1];

export async function signedIn(app) {
  const admin = app.client();
  const token = csrfFrom(await admin.html('/admin/login'));
  await admin.post('/admin/login', { _csrf: token, username: 'admin', password: PASSWORD });
  admin.token = csrfFrom(await admin.html('/admin'));
  return admin;
}
