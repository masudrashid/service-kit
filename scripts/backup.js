// npm run backup [-- --site <name>]    Copies the site's database and photos to its backups/ folder. Safe while the site is running.
import { createBackup } from '../src/core/backup.js';
import { openSite } from '../src/site.js';

const { config } = openSite();

try {
  const result = await createBackup(config);
  console.log(`Backup saved: ${result.folder}`);
  console.log(`${result.pages} pages, ${result.enquiries} enquiries, ${result.photos} photos. Old backups removed: ${result.removed}.`);
} catch (error) {
  console.error(`BACKUP FAILED: ${error.message}`);
  process.exitCode = 1;
}
