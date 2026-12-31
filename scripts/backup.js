// npm run backup    Copies the database and photos to BACKUP_DIR. Safe while the site is running.
import { createBackup } from '../src/core/backup.js';
import { loadConfig } from '../src/core/config.js';

try {
  const result = await createBackup(loadConfig());
  console.log(`Backup saved: ${result.folder}`);
  console.log(`${result.pages} pages, ${result.enquiries} enquiries, ${result.photos} photos. Old backups removed: ${result.removed}.`);
} catch (error) {
  console.error(`BACKUP FAILED: ${error.message}`);
  process.exitCode = 1;
}
