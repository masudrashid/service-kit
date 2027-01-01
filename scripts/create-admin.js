// npm run create-admin -- <username> <password> [--site <name>]   (also resets the password of an existing user)
import { openDatabase } from '../src/core/db.js';
import { upsertUser } from '../src/core/security.js';
import { openSite } from '../src/site.js';

const { name, config, positionals } = openSite({ allowPositionals: true });
const [username, password] = positionals;
if (!username || !password || password.length < 10) {
  console.error('Usage: npm run create-admin -- <username> <password of 10+ characters> [--site <name>]');
  process.exit(1);
}
await upsertUser(openDatabase(config.dataDir), username, password);
console.log(`Admin user '${username}' saved for ${name}.`);
