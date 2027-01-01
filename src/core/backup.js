// Backup and restore of the data folder. A backup is a plain folder: site.sqlite3 and media/.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_VERSION } from './db.js';
import { REBUILDABLE, VARIANTS } from './images.js';

const DB = 'site.sqlite3';
const NAME = /^backup-\d{8}T\d{9}Z$/; // backup-20261229T101500123Z: sorts by date
const stamp = () => new Date().toISOString().replace(/[-:.]/g, '');

/** Complete backups, oldest first. Unfinished ones and unrelated folders are not listed. */
export async function listBackups(backupDir) {
  const entries = await fs.readdir(backupDir, { withFileTypes: true }).catch(() => []);
  return entries.filter((entry) => entry.isDirectory() && NAME.test(entry.name)).map((entry) => entry.name).sort();
}

/** Throws unless the folder holds a healthy database and every photo it refers to. */
export function checkBackup(folder) {
  const file = path.join(folder, DB);
  if (!existsSync(file)) throw new Error(`${folder} has no ${DB}.`);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const [health] = db.prepare('PRAGMA integrity_check').all();
    if (health.integrity_check !== 'ok') throw new Error(`The database is damaged: ${health.integrity_check}`);
    const { user_version: version } = db.prepare('PRAGMA user_version').get();
    if (version < 1) throw new Error('This is not a ServiceKit database.');
    if (version > SCHEMA_VERSION) throw new Error('This backup is from a newer version of the app. Update the app first.');
    const photos = db.prepare('SELECT title, file FROM images').all();
    for (const { title, file: name } of photos) {
      for (const variant of Object.keys(VARIANTS)) {
        if (REBUILDABLE.has(variant)) continue; // made again when the site starts
        if (!existsSync(path.join(folder, 'media', `${name}-${variant}.webp`))) throw new Error(`Photo file missing: "${title}" (${variant}).`);
      }
    }
    const count = (table) => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;
    return { pages: count('pages'), enquiries: count('enquiries'), photos: photos.length };
  } finally {
    db.close();
  }
}

/** Safe while the site is running. Keeps the newest `keep` backups. */
export async function createBackup({ dataDir, backupDir, keep }) {
  const source = path.join(dataDir, DB);
  if (!existsSync(source)) throw new Error(`No database at ${source}.`);
  const name = `backup-${stamp()}`;
  const partial = path.join(backupDir, `unfinished-${name}`);
  await fs.mkdir(partial, { recursive: true });

  try {
    const db = new DatabaseSync(source);
    try {
      // One consistent snapshot, including changes still in the write-ahead log. Copying the file would miss those.
      db.exec('PRAGMA busy_timeout = 10000');
      db.prepare('VACUUM INTO ?').run(path.join(partial, DB));
    } finally {
      db.close();
    }
    // Sign-in sessions are of no use in a backup, and safer left out.
    const copy = new DatabaseSync(path.join(partial, DB));
    copy.exec('DELETE FROM sessions; VACUUM;');
    copy.close();
    await fs.cp(path.join(dataDir, 'media'), path.join(partial, 'media'), { recursive: true });
    const summary = checkBackup(partial);
    const folder = path.join(backupDir, name);
    await fs.rename(partial, folder); // only a complete, checked backup gets the real name

    const old = (await listBackups(backupDir)).slice(0, -keep);
    for (const item of old) await fs.rm(path.join(backupDir, item), { recursive: true });
    return { folder, removed: old.length, ...summary };
  } catch (error) {
    await fs.rm(partial, { recursive: true, force: true });
    throw error;
  }
}

/** The app must be stopped. Current data is moved to before-restore-<time>/ inside the data folder, never deleted. */
export async function restoreBackup({ dataDir, folder }) {
  const summary = checkBackup(folder);
  await fs.mkdir(dataDir, { recursive: true });
  const current = path.join(dataDir, DB);

  if (existsSync(current)) {
    // Leaving write-ahead mode needs sole access, so this fails while the app has the database open.
    // It also folds the log into the main file, so the old data stays complete when it is moved.
    const db = new DatabaseSync(current);
    try {
      const { journal_mode: mode } = db.prepare('PRAGMA journal_mode = DELETE').get();
      if (mode !== 'delete') throw new Error('database is locked');
    } catch (error) {
      if (/locked|busy/i.test(error.message)) throw new Error('The app is still running. Stop it first, then restore.', { cause: error });
      if (!/malformed|not a database/i.test(error.message)) throw error; // a damaged database is a reason to restore
    } finally {
      db.close();
    }
  }

  // Copy everything first; the swap itself is only renames.
  const time = stamp();
  const incoming = path.join(dataDir, `restoring-${time}`);
  const previous = path.join(dataDir, `before-restore-${time}`);
  try {
    await fs.cp(folder, incoming, { recursive: true });
    checkBackup(incoming);
  } catch (error) {
    await fs.rm(incoming, { recursive: true, force: true });
    throw error;
  }

  const moved = [];
  const move = async (from, to) => {
    await fs.rename(from, to);
    moved.push([from, to]);
  };
  try {
    await fs.mkdir(previous);
    for (const item of [DB, `${DB}-wal`, `${DB}-shm`, 'media']) {
      if (existsSync(path.join(dataDir, item))) await move(path.join(dataDir, item), path.join(previous, item));
    }
    await move(path.join(incoming, DB), current);
    await move(path.join(incoming, 'media'), path.join(dataDir, 'media'));
  } catch (error) {
    for (const [from, to] of moved.reverse()) await fs.rename(to, from); // put everything back
    throw error;
  }
  await fs.rm(incoming, { recursive: true, force: true });
  return { previous, ...summary };
}
