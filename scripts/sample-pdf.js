// npm run sample-pdf   Writes docs/sample-packages.pdf from the demo content (never from the live database).
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig, ROOT } from '../src/core/config.js';
import { openDatabase } from '../src/core/db.js';
import { imageMap } from '../src/core/images.js';
import { renderPackagesPdf } from '../src/vehicle_services/packages-pdf.js';
import { getPageBySlug } from '../src/core/pages.js';
import { getSettings } from '../src/core/settings.js';
import { seedSite } from '../src/core/seed.js';
import { combineBlocks } from '../src/core/blocks.js';
import vertical from '../src/vertical.js';

const config = loadConfig({ DATA_DIR: await fs.mkdtemp(path.join(os.tmpdir(), 'servicekit-sample-')) });
const db = openDatabase(config.dataDir);
await seedSite({ db, blocks: combineBlocks(vertical.blocks), config, folder: path.join(ROOT, 'sites', 'carwash') });
const file = path.join(ROOT, 'docs', 'sample-packages.pdf');
await fs.writeFile(file, await renderPackagesPdf({ page: getPageBySlug(db, ''), settings: getSettings(db), images: imageMap(db), config }));
db.close();
await fs.rm(config.dataDir, { recursive: true, force: true }); // the temporary folder made above
console.log(`Wrote ${file}`);
