// npm run sample-pdf [-- --site <name>]
// Writes the site's sample-packages.pdf from its site.json (never from the live database).
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/core/config.js';
import { openDatabase } from '../src/core/db.js';
import { imageMap } from '../src/core/images.js';
import { renderPackagesPdf } from '../src/vehicle_services/packages-pdf.js';
import { getPageBySlug } from '../src/core/pages.js';
import { getSettings } from '../src/core/settings.js';
import { seedSite } from '../src/core/seed.js';
import { combineBlocks } from '../src/core/blocks.js';
import { openSite } from '../src/site.js';
import vertical from '../src/vertical.js';

const { folder } = openSite();
const config = loadConfig({ DATA_DIR: await fs.mkdtemp(path.join(os.tmpdir(), 'servicekit-sample-')) });
const db = openDatabase(config.dataDir);
await seedSite({ db, blocks: combineBlocks(vertical.blocks), config, folder });
const file = path.join(folder, 'sample-packages.pdf');
await fs.writeFile(file, await renderPackagesPdf({ page: getPageBySlug(db, ''), settings: getSettings(db), images: imageMap(db), config }));
db.close();
await fs.rm(config.dataDir, { recursive: true, force: true }); // the temporary folder made above
console.log(`Wrote ${file}`);
