import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { checkBackup, createBackup, listBackups, restoreBackup } from '../src/core/backup.js';
import { openDatabase } from '../src/core/db.js';
import { addImage, listImages } from '../src/core/images.js';
import { signedIn, startApp } from './helpers.js';
import { listPages } from '../src/core/pages.js';

describe('backup and restore', () => {
  let app;
  let work;
  let backupDir;
  const options = (keep = 3) => ({ dataDir: app.config.dataDir, backupDir, keep });
  const addEnquiry = (db, name) =>
    db.prepare("INSERT INTO enquiries (name, phone, created_at) VALUES (?, '1', '2026-01-01')").run(name);

  before(async () => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'servicekit-backup-'));
    backupDir = path.join(work, 'backups');
    app = await startApp();
    await signedIn(app); // creates a session
    const photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#123' } }).png().toBuffer();
    await addImage(app.db, app.config.dataDir, photo, 'Test photo');
    addEnquiry(app.db, 'In the backup');
  });
  after(async () => {
    await app.close();
    fs.rmSync(work, { recursive: true, force: true });
  });

  test('backs up a running site, with recent changes and without sessions', async () => {
    assert.ok(fs.statSync(path.join(app.config.dataDir, 'site.sqlite3-wal')).size > 0, 'changes are still in the log');
    const result = await createBackup(options());
    assert.deepEqual([result.pages, result.enquiries, result.photos], [listPages(app.db).length, 1, 1]);
    const db = openDatabase(result.folder);
    assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM users').get().n, 1);
    db.close();
    assert.ok(app.db.prepare('SELECT count(*) AS n FROM sessions').get().n > 0, 'the live site keeps its sessions');
  });

  test('keeps the newest backups and leaves other folders alone', async () => {
    fs.mkdirSync(path.join(backupDir, 'my-own-folder'));
    for (let i = 0; i < 3; i += 1) await createBackup(options(2));
    assert.equal((await listBackups(backupDir)).length, 2);
    assert.ok(fs.existsSync(path.join(backupDir, 'my-own-folder')));
  });

  test('refuses to restore while the app is running', async () => {
    const { folder } = await createBackup(options());
    await assert.rejects(restoreBackup({ dataDir: app.config.dataDir, folder }), /still running/);
    assert.equal((await app.client().get('/')).status, 200);
  });

  test('restores data and photos, and keeps what was there', async () => {
    const { folder } = await createBackup(options());
    const dataDir = path.join(work, 'server');
    await restoreBackup({ dataDir, folder }); // a new, empty server
    let db = openDatabase(dataDir);
    addEnquiry(db, 'After the backup');
    db.close();

    const { previous } = await restoreBackup({ dataDir, folder });
    db = openDatabase(dataDir);
    assert.deepEqual(db.prepare('SELECT name FROM enquiries').all().map((row) => row.name), ['In the backup']);
    assert.ok(fs.existsSync(path.join(dataDir, 'media', `${listImages(db)[0].file}-card.webp`)));
    db.close();
    assert.equal(checkBackup(previous).enquiries, 2, 'the replaced data is complete');
    assert.deepEqual(fs.readdirSync(dataDir).filter((name) => name.startsWith('restoring')), []);
  });

  test('can replace a damaged database', async () => {
    const { folder } = await createBackup(options());
    const dataDir = path.join(work, 'damaged');
    fs.mkdirSync(dataDir);
    fs.writeFileSync(path.join(dataDir, 'site.sqlite3'), 'not a database at all '.repeat(100));
    await restoreBackup({ dataDir, folder });
    assert.equal(checkBackup(dataDir).enquiries, 1);
  });

  test('rejects damaged, incomplete and newer backups, and touches nothing', async () => {
    const dataDir = path.join(work, 'untouched');
    const bad = async (name, damage) => {
      const { folder } = await createBackup(options());
      const copy = path.join(work, name);
      fs.cpSync(folder, copy, { recursive: true });
      damage(copy);
      await assert.rejects(restoreBackup({ dataDir, folder: copy }), name);
      assert.ok(!fs.existsSync(dataDir));
    };
    await bad('garbage', (dir) => fs.writeFileSync(path.join(dir, 'site.sqlite3'), 'x'.repeat(5000)));
    await bad('no-photos', (dir) => fs.rmSync(path.join(dir, 'media'), { recursive: true }));
    await bad('newer', (dir) => {
      const db = openDatabase(dir);
      db.exec('PRAGMA user_version = 999');
      db.close();
    });
  });

  test('a failed backup leaves no folder behind', async () => {
    const before = fs.readdirSync(backupDir);
    const [image] = listImages(app.db);
    const file = path.join(app.config.dataDir, 'media', `${image.file}-card.webp`);
    fs.renameSync(file, `${file}.gone`);
    await assert.rejects(createBackup(options()), /Photo file missing/);
    fs.renameSync(`${file}.gone`, file);
    assert.deepEqual(fs.readdirSync(backupDir), before);
  });
});
