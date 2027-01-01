// Vehicle services: car wash, detailing, mechanics, tyres, towing.
import path from 'node:path';
import { BLOCKS } from './blocks.js';
import { routes } from './routes.js';

export default {
  blocks: BLOCKS,
  routes,
  views: path.join(import.meta.dirname, 'views'),
  styles: path.join(import.meta.dirname, 'styles.css'),
  // Hints inside core forms that only make sense for this type of business
  wording: {
    service_hint: 'e.g. Full detailing',
    message_hint: 'Tell us a little about your vehicle...',
    search_hint: 'Services, packages, prices…',
  },
};
