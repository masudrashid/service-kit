// npm run create-admin -- <username> <password>   (also resets the password of an existing user)
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { upsertUser } from '../src/security.js';

const [username, password] = process.argv.slice(2);
if (!username || !password || password.length < 10) {
  console.error('Usage: npm run create-admin -- <username> <password of 10+ characters>');
  process.exit(1);
}
await upsertUser(openDatabase(loadConfig().dataDir), username, password);
console.log(`Admin user '${username}' saved.`);
