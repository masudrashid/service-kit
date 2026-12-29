// npm run sample-pdf   Writes docs/sample-packages.pdf from the demo content (never from the live database).
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig, ROOT } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { imageMap } from '../src/images.js';
import { renderPackagesPdf } from '../src/packages-pdf.js';
import { getPageBySlug } from '../src/pages.js';
import { getSettings } from '../src/settings.js';
import { seed } from './seed.js';

const config = loadConfig({ DATA_DIR: await fs.mkdtemp(path.join(os.tmpdir(), 'servicekit-sample-')) });
const db = openDatabase(config.dataDir);
await seed(db, config);
const file = path.join(ROOT, 'docs', 'sample-packages.pdf');
await fs.writeFile(file, await renderPackagesPdf({ page: getPageBySlug(db, ''), settings: getSettings(db), images: imageMap(db), config }));
db.close();
await fs.rm(config.dataDir, { recursive: true, force: true }); // the temporary folder made above
console.log(`Wrote ${file}`);
