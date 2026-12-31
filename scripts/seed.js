// npm run seed [-- --site carwash --whatsapp 8801XXXXXXXXX --phone ... --email ... --no-images]
// Fills an empty database from sites/<site>/. Never overwrites existing content.
// Add --sample-enquiries to fill an empty inbox with made-up enquiries for a demonstration.
import path from 'node:path';
import { parseArgs } from 'node:util';
import { combineBlocks } from '../src/core/blocks.js';
import { loadConfig, ROOT } from '../src/core/config.js';
import { openDatabase } from '../src/core/db.js';
import { seedSite } from '../src/core/seed.js';
import vertical from '../src/vertical.js';

const { values } = parseArgs({
  options: {
    site: { type: 'string', default: 'carwash' },
    whatsapp: { type: 'string' }, phone: { type: 'string' }, email: { type: 'string' },
    'no-images': { type: 'boolean' }, 'sample-enquiries': { type: 'boolean' },
  },
});
const config = loadConfig();
await seedSite({
  db: openDatabase(config.dataDir),
  blocks: combineBlocks(vertical.blocks),
  config,
  folder: path.join(ROOT, 'sites', values.site),
  options: { ...values, noImages: values['no-images'], sampleEnquiries: values['sample-enquiries'] },
});
