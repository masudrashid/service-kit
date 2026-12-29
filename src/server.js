import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db.js';
import { upsertUser } from './security.js';

const config = loadConfig();
const db = openDatabase(config.dataDir);

// For hosts without a shell: create or update the admin user from the environment.
const { ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
if (ADMIN_USERNAME && ADMIN_PASSWORD) await upsertUser(db, ADMIN_USERNAME.trim(), ADMIN_PASSWORD);

createApp({ db, config }).listen(config.port, () => {
  console.log(`Site:  http://127.0.0.1:${config.port}/`);
  console.log(`Admin: http://127.0.0.1:${config.port}/admin`);
});
