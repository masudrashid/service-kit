// A site is a folder in sites/ that holds everything about one business:
//   site.json, images/, CREDITS.md, sample-packages.pdf   in git
//   .env, data/, backups/                                  private, not in git
// Every command picks the site the same way: `--site <name>`, else the SITE variable, else DEFAULT_SITE.
import crypto from 'node:crypto';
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

/** Makes the folder of a new site from an existing one: its content and photos, never its .env, database or backups. */
export function createSite({ name, preset, business = '', sites = SITES }) {
  const from = path.join(sites, preset ?? '');
  const to = path.join(sites, name ?? '');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name ?? '')) throw new Error('Site name: use lower-case letters, numbers and hyphens, e.g. city-mechanic.');
  const presets = fs.readdirSync(sites).filter((entry) => fs.existsSync(path.join(sites, entry, 'site.json')));
  if (!presets.includes(preset)) throw new Error(`There is no preset "${preset ?? ''}". Presets: ${presets.join(', ')}.`);
  if (fs.existsSync(to)) throw new Error(`sites/${name} already exists.`);

  const ports = presets.map((entry) => path.join(sites, entry, '.env')).filter((file) => fs.existsSync(file))
    .map((file) => Number(/^PORT=(\d+)/m.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? 0));
  const port = Math.max(7999, ...ports) + 1;
  const old = JSON.parse(fs.readFileSync(path.join(from, 'site.json'), 'utf8')).settings.business_name;
  const rename = (text, escape = (value) => value) => (business
    ? text.replaceAll(old, () => escape(business)).replaceAll(old.toUpperCase(), () => escape(business.toUpperCase())) : text);

  fs.mkdirSync(to);
  fs.cpSync(path.join(from, 'images'), path.join(to, 'images'), { recursive: true });
  const copy = (file, escape) => fs.writeFileSync(path.join(to, file), rename(fs.readFileSync(path.join(from, file), 'utf8'), escape));
  copy('site.json', (value) => JSON.stringify(value).slice(1, -1));
  copy('CREDITS.md');
  const env = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8')
    .replace(/^PORT=.*$/m, `PORT=${port}`).replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${crypto.randomBytes(48).toString('hex')}`);
  fs.writeFileSync(path.join(to, '.env'), env);
  return { folder: to, port };
}
