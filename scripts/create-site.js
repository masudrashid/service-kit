// npm run create-site -- <name> --preset mobile-mechanic [--business "City Mechanic" --whatsapp 8801XXXXXXXXX --phone ... --email ...]
// Makes sites/<name>/ ready to run: content and photos from the preset, its own .env, database and sample price list.
// Every folder in sites/ can be the preset.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createSite } from '../src/site.js';

const text = { type: 'string' };
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { preset: text, business: text, whatsapp: text, phone: text, email: text } });
  const [name] = positionals;
  const { port } = createSite({ name, preset: values.preset, business: values.business });
  const run = (script, ...args) => {
    const env = { ...process.env, SITE: name };
    delete env.DATA_DIR; // the new site must never touch the database of another one
    const { status } = spawnSync(process.execPath, [path.join(import.meta.dirname, script), '--site', name, ...args], { stdio: 'inherit', env });
    if (status) throw new Error(`sites/${name} was made, but ${script} failed. Fix the problem above, then run it again for this site.`);
  };
  run('seed.js', ...['whatsapp', 'phone', 'email'].flatMap((key) => (values[key] ? [`--${key}`, values[key]] : [])));
  run('sample-pdf.js');
  console.log(`\nsites/${name} is ready. Next:
  npm run create-admin -- admin "a-long-password" --site ${name}
  npm run dev -- --site ${name}          http://127.0.0.1:${port}/`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
