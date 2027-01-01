// npm run seed [-- --site carwash --whatsapp 8801XXXXXXXXX --phone ... --email ... --no-images]
// Fills an empty database from sites/<site>/. Never overwrites existing content.
// Add --sample-enquiries to fill an empty inbox with made-up enquiries for a demonstration.
import { combineBlocks } from '../src/core/blocks.js';
import { openDatabase } from '../src/core/db.js';
import { seedSite } from '../src/core/seed.js';
import { openSite } from '../src/site.js';
import vertical from '../src/vertical.js';

const { name, folder, config, values } = openSite({
  options: {
    whatsapp: { type: 'string' }, phone: { type: 'string' }, email: { type: 'string' },
    'no-images': { type: 'boolean' }, 'sample-enquiries': { type: 'boolean' },
  },
});
console.log(`Site: ${name}`);
await seedSite({
  db: openDatabase(config.dataDir),
  blocks: combineBlocks(vertical.blocks),
  config,
  folder,
  options: { ...values, noImages: values['no-images'], sampleEnquiries: values['sample-enquiries'] },
});
