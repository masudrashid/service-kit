// npm run restore                      Lists the backups.
// npm run restore -- latest            Restores the newest one. Stop the app first.
// npm run restore -- <name or folder>  Restores that one.
// Add --site <name> to work on another site than the default.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { listBackups, restoreBackup } from '../src/core/backup.js';
import { openSite } from '../src/site.js';

const { config, positionals } = openSite({ allowPositionals: true });
const backups = await listBackups(config.backupDir);
const [choice] = positionals;

if (!choice) {
  console.log(backups.length ? `Backups in ${config.backupDir}, oldest first:\n${backups.join('\n')}` : `No backups in ${config.backupDir}.`);
  console.log('\nTo restore, stop the app and run: npm run restore -- latest   (or a name from the list)');
} else {
  try {
    const name = choice === 'latest' ? backups.at(-1) : choice;
    if (!name) throw new Error(`No backups in ${config.backupDir}.`);
    const inBackupDir = path.join(config.backupDir, name);
    const folder = existsSync(inBackupDir) ? inBackupDir : path.resolve(name);
    const result = await restoreBackup({ dataDir: config.dataDir, folder });
    console.log(`Restored ${folder}`);
    console.log(`${result.pages} pages, ${result.enquiries} enquiries, ${result.photos} photos.`);
    console.log(`The data from before is in ${result.previous}. Delete it once you have checked the site.`);
  } catch (error) {
    console.error(`NOT RESTORED: ${error.message}`);
    process.exitCode = 1;
  }
}
