// Blocks for vehicle businesses. See src/core/blocks.js for what an entry can contain.
import { eyebrow, field, items, text } from '../core/fields.js';

// Shared lists, edited under Content in the admin (src/core/content.js)
const SERVICES = {
  name: 'services',
  label: 'Services',
  itemLabel: 'Service',
  icon: 'grid',
  titleField: 'title',
  fields: [
    text('title', 'Name', '', { required: true }),
    field('textarea', 'description', 'Description'),
    text('price', 'Price (e.g. From ৳499)'),
    field('image', 'image', 'Photo'),
    text('whatsapp_message', 'Custom WhatsApp message (optional)'),
  ],
};
const PACKAGES = {
  name: 'packages',
  label: 'Packages',
  itemLabel: 'Package',
  icon: 'tag',
  titleField: 'name',
  fields: [
    text('name', 'Name', '', { required: true }),
    text('price', 'Price', '', { required: true }),
    field('textarea', 'description', 'Description'),
    field('strings', 'features', 'Features (one per line)'),
    field('boolean', 'featured', 'Highlight as most popular'),
    text('badge', 'Highlight badge', 'MOST POPULAR'),
    text('button_label', 'Button label', 'Choose package'),
  ],
};

export const BLOCKS = {
  services: {
    label: 'Services grid',
    icon: 'grid',
    anchor: 'services',
    ticker: (value) => value.services.map((service) => service.title),
    search: (value) =>
      value.services.map((service, i) => ({
        kind: value.result_label, title: service.title, text: service.description, price: service.price, image: service.image, item: i + 1,
      })),
    fields: [
      eyebrow('WHAT WE DO'),
      text('title', 'Title', 'Care for every detail.', { required: true }),
      field('textarea', 'intro', 'Introduction'),
      items('services', SERVICES),
      text('whatsapp_label', 'WhatsApp link label (empty hides the link)', 'Enquire on WhatsApp'),
      text('whatsapp_message', 'Standard WhatsApp message', "Hello! I'm interested in {service}. Could you please share details and pricing?", {
        help: '{service} becomes the name of the service.',
      }),
      text('result_label', 'Label in search results', 'Service'),
    ],
  },
  pricing: {
    label: 'Pricing packages',
    icon: 'tag',
    anchor: 'packages',
    search: (value) =>
      value.packages.map((item, i) => ({
        kind: value.result_label, title: item.name, text: [item.description, item.features.join(', ')].filter(Boolean).join(' '), price: item.price, item: i + 1,
      })),
    fields: [
      eyebrow('SIMPLE, HONEST PRICING'),
      text('title', 'Title', 'Choose your shine.', { required: true }),
      items('packages', PACKAGES),
      text('pdf_label', 'PDF download button label (empty hides the button)', 'Download price list (PDF)'),
      text('pdf_title', 'Heading in the PDF', 'Packages & prices'),
      text('whatsapp_message', 'WhatsApp message', 'Hello! I would like to enquire about the {package} package.', {
        help: '{package} becomes the name of the package.',
      }),
      text('result_label', 'Label in search results', 'Package'),
    ],
  },
};
