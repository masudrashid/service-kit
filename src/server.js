import { createApp } from './core/app.js';
import { loadConfig } from './core/config.js';
import { openDatabase } from './core/db.js';
import { upsertUser } from './core/security.js';
import vertical from './vertical.js';

const config = loadConfig();
const db = openDatabase(config.dataDir);

// For hosts without a shell: create or update the admin user from the environment.
const { ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
if (ADMIN_USERNAME && ADMIN_PASSWORD) await upsertUser(db, ADMIN_USERNAME.trim(), ADMIN_PASSWORD);

createApp({ db, config, vertical }).listen(config.port, () => {
  console.log(`Site:  http://127.0.0.1:${config.port}/`);
  console.log(`Admin: http://127.0.0.1:${config.port}/admin`);
});
