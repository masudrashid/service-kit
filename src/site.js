// A site is a folder in sites/ that holds everything about one business:
//   site.json, images/, CREDITS.md, sample-packages.pdf   in git
//   .env, data/, backups/                                  private, not in git
// Every command picks the site the same way: `--site <name>`, else the SITE variable, else DEFAULT_SITE.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadConfig, ROOT } from './core/config.js';

const DEFAULT_SITE = 'carwash';
const SITES = path.join(ROOT, 'sites');

/** Reads the command line and the site's .env. Variables that are already set win over .env. */
export function openSite({ options = {}, allowPositionals = false } = {}) {
  try {
    const { values, positionals } = parseArgs({ options: { site: { type: 'string' }, ...options }, allowPositionals });
    const name = values.site || process.env.SITE || DEFAULT_SITE;
    const names = fs.readdirSync(SITES).filter((entry) => fs.existsSync(path.join(SITES, entry, 'site.json')));
    if (!names.includes(name)) throw new Error(`There is no site "${name}". Sites: ${names.join(', ')}.`);
    const folder = path.join(SITES, name);
    const envFile = path.join(folder, '.env');
    if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
    return { name, folder, config: loadConfig(process.env, folder), values, positionals };
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
