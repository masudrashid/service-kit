// Fills an empty database from a site folder (sites/<name>/): site.json and images/.
// In site.json, image fields hold file names from its `images` list instead of ids.
import fs from 'node:fs/promises';
import path from 'node:path';
import { cleanBody } from './blocks.js';
import { addImage } from './images.js';
import { getPageBySlug, writePage } from './pages.js';
import { getSettings, saveSettings } from './settings.js';

/** Replaces file names with image ids, following the field descriptions. */
function withImageIds(fields, value, idOf) {
  const out = { ...value };
  for (const field of fields) {
    const current = value[field.name];
    if (field.type === 'image') out[field.name] = current ? idOf(current) : null;
    else if (field.type === 'images') out[field.name] = (current ?? []).map(idOf).filter(Boolean);
    else if (field.type === 'list') out[field.name] = (current ?? []).map((item) => withImageIds(field.fields, item, idOf));
  }
  return out;
}

async function addPages(db, blocks, config, folder, site, noImages) {
  const ids = new Map();
  const idOf = (file) => {
    if (noImages) return null;
    if (!ids.has(file)) throw new Error(`site.json uses the image "${file}", which is not in its "images" list.`);
    return ids.get(file);
  };
  for (const { file, title } of noImages ? [] : site.images) {
    const existing = db.prepare('SELECT id FROM images WHERE title = ?').get(title);
    ids.set(file, existing?.id ?? (await addImage(db, config.dataDir, await fs.readFile(path.join(folder, 'images', file)), title)));
  }

  const pages = site.pages.map((page) => {
    for (const { type } of page.body) if (!Object.hasOwn(blocks, type)) throw new Error(`site.json uses an unknown block "${type}".`);
    const input = page.body.map(({ type, value }) => ({ type, value: withImageIds(blocks[type].fields, value, idOf) }));
    const { body, errors } = cleanBody(blocks, input);
    if (errors.length) throw new Error(`site.json, page "${page.title}": ${errors.join(' ')}`);
    return { ...page, body };
  });
  db.exec('BEGIN');
  try {
    pages.forEach((page) => writePage(db, page));
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function addSampleEnquiries(db, { names, services }) {
  if (db.prepare('SELECT 1 FROM enquiries').get()) {
    console.log('The inbox is not empty; no sample enquiries added.');
    return;
  }
  const insert = db.prepare('INSERT INTO enquiries (name, phone, email, service, message, created_at, status) VALUES (?,?,?,?,?,?,?)');
  const perDay = [1, 2, 0, 3, 1, 2, 4, 1, 3, 2, 5, 3, 4, 2]; // oldest day first
  let n = 0;
  perDay.forEach((count, day) => {
    for (let i = 0; i < count; i += 1, n += 1) {
      const when = new Date(Date.now() - (perDay.length - 1 - day) * 86_400_000 - i * 60_000);
      insert.run(`${names[n % names.length]} (sample)`, `+880 1700 0000${String(n).padStart(2, '0')}`, '',
        services[n % services.length], 'Sample enquiry for demonstration.', when.toISOString(),
        day > perDay.length - 4 ? 'new' : ['booked', 'contacted', 'done'][n % 3]);
    }
  });
  console.log(`Added ${n} sample enquiries, each marked "(sample)".`);
}

/** Creates what is missing. Never overwrites existing content. */
export async function seedSite({ db, blocks, config, folder, options = {} }) {
  const site = JSON.parse(await fs.readFile(path.join(folder, 'site.json'), 'utf8'));

  if (getPageBySlug(db, '')) {
    console.log('Homepage already exists; leaving its content unchanged.');
  } else {
    await addPages(db, blocks, config, folder, site, options.noImages);
    console.log(site.pages.length === 1 ? 'Created the demo homepage.' : `Created ${site.pages.length} demo pages.`);
  }
  if (options.sampleEnquiries) addSampleEnquiries(db, site.sample_enquiries);

  const isNew = !db.prepare('SELECT 1 FROM settings').get();
  const settings = { ...getSettings(db), ...(isNew ? site.settings : {}) };
  for (const [name, value] of [['whatsapp_number', options.whatsapp], ['phone', options.phone], ['email', options.email]]) {
    settings[name] ||= value ?? '';
  }
  const errors = saveSettings(db, settings);
  if (errors.length) throw new Error(errors.join(' '));
  if (!settings.whatsapp_number) {
    console.log('Tip: no WhatsApp number set, so WhatsApp buttons are hidden. Add one in Admin > Settings.');
  }
}
