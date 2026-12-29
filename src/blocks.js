// The block registry. A block = an entry here + a template in views/blocks/<type>.html.
// The admin editor builds its forms from this schema, so a new field needs no admin code.
//
// Field types: text, textarea, richtext, url, image, boolean, strings (list of text),
//              images (list of image ids), list (repeatable group with its own `fields`)
import { isSafeUrl } from './validate.js';

const text = (name, label, fallback = '', extra = {}) => ({ name, label, type: 'text', default: fallback, ...extra });
const field = (type, name, label, extra = {}) => ({ name, label, type, ...extra });
const eyebrow = (fallback = '') => text('eyebrow', 'Small heading', fallback);

export const BLOCKS = {
  hero: {
    label: 'Hero banner',
    fields: [
      eyebrow('PREMIUM CAR CARE'),
      text('title', 'Headline (second sentence is highlighted)', 'A cleaner car. A better drive.', { required: true }),
      field('textarea', 'description', 'Description'),
      field('image', 'image', 'Background photo'),
      text('primary_label', 'Main button label', 'Explore services'),
      field('url', 'primary_url', 'Main button link', { default: '#services' }),
      text('secondary_label', 'WhatsApp button label', 'Chat on WhatsApp'),
    ],
  },
  text: {
    label: 'Text section',
    fields: [
      eyebrow(),
      text('title', 'Title', '', { required: true }),
      field('richtext', 'body', 'Text', { help: 'Blank line = new paragraph. "## " heading, "- " list, **bold**.' }),
    ],
  },
  services: {
    label: 'Services grid',
    fields: [
      eyebrow('WHAT WE DO'),
      text('title', 'Title', 'Care for every detail.', { required: true }),
      field('textarea', 'intro', 'Introduction'),
      field('list', 'services', 'Services', {
        itemLabel: 'Service',
        fields: [
          text('title', 'Name', '', { required: true }),
          field('textarea', 'description', 'Description'),
          text('price', 'Price (e.g. From ৳499)'),
          field('image', 'image', 'Photo'),
          text('whatsapp_message', 'Custom WhatsApp message (optional)'),
        ],
      }),
    ],
  },
  pricing: {
    label: 'Pricing packages',
    fields: [
      eyebrow('SIMPLE, HONEST PRICING'),
      text('title', 'Title', 'Choose your shine.', { required: true }),
      field('list', 'packages', 'Packages', {
        itemLabel: 'Package',
        fields: [
          text('name', 'Name', '', { required: true }),
          text('price', 'Price', '', { required: true }),
          field('textarea', 'description', 'Description'),
          field('strings', 'features', 'Features (one per line)'),
          field('boolean', 'featured', 'Highlight as most popular'),
          text('badge', 'Highlight badge', 'MOST POPULAR'),
          text('button_label', 'Button label', 'Choose package'),
        ],
      }),
      text('pdf_label', 'PDF download button label (empty hides the button)', 'Download price list (PDF)'),
    ],
  },
  gallery: {
    label: 'Gallery',
    fields: [
      eyebrow('THE FINISH'),
      text('title', 'Title', 'The shine speaks for itself.', { required: true }),
      field('images', 'images', 'Photos'),
    ],
  },
  testimonials: {
    label: 'Testimonials',
    fields: [
      eyebrow('KIND WORDS'),
      text('title', 'Title', 'Drivers who love the difference.', { required: true }),
      field('list', 'items', 'Testimonials', {
        itemLabel: 'Testimonial',
        fields: [
          field('textarea', 'quote', 'Quote', { required: true }),
          text('customer', 'Customer', '', { required: true }),
          text('detail', 'Detail (e.g. package bought)'),
        ],
      }),
    ],
  },
  cta: {
    label: 'Call to action',
    fields: [
      eyebrow('YOUR NEXT DRIVE STARTS HERE'),
      text('title', 'Title', 'Ready to bring back the showroom shine?', { required: true }),
      field('textarea', 'body', 'Text'),
      text('button_label', 'Button label', 'Talk to our team'),
      field('url', 'button_url', 'Button link', { default: '/#contact' }),
    ],
  },
  contact: {
    label: 'Enquiry form',
    fields: [
      eyebrow("LET'S GET YOU GLEAMING"),
      text('title', 'Title', 'Tell us what your car needs.', { required: true }),
      field('textarea', 'body', 'Text', { default: 'Send a quick request and our team will get back to you.' }),
      text('whatsapp_label', 'WhatsApp button label', 'Prefer WhatsApp? Chat now'),
      text('submit_label', 'Send button label', 'Send enquiry'),
    ],
  },
};

const MAX_ITEMS = 100;
const asArray = (value) => (Array.isArray(value) ? value.slice(0, MAX_ITEMS) : []);
const clean = (value, max) => (typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim().slice(0, max) : '');
const imageId = (value) => (Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : null);

/** Keep only the keys in the schema, with the right types. Problems are pushed to `errors`. */
export function cleanFields(fields, input, errors, where) {
  const out = {};
  for (const f of fields) {
    const value = input?.[f.name];
    const label = `${where}: ${f.label}`;
    if (f.type === 'list') {
      out[f.name] = asArray(value).map((item, i) => cleanFields(f.fields, item, errors, `${where} ${f.itemLabel} ${i + 1}`));
    } else if (f.type === 'strings') {
      out[f.name] = asArray(value).map((v) => clean(v, 200)).filter(Boolean);
    } else if (f.type === 'images') {
      out[f.name] = asArray(value).map(imageId).filter(Boolean);
    } else if (f.type === 'image') {
      out[f.name] = imageId(value);
    } else if (f.type === 'boolean') {
      out[f.name] = value === true;
    } else {
      const long = f.type === 'textarea' || f.type === 'richtext';
      out[f.name] = clean(value, long ? 20000 : 300);
      if (f.required && !out[f.name]) errors.push(`${label} is required.`);
      if (f.type === 'url' && out[f.name] && !isSafeUrl(out[f.name])) {
        errors.push(`${label} must start with #, /, https://, mailto: or tel:.`);
      }
    }
  }
  return out;
}

export function cleanBody(blocks) {
  const errors = [];
  const body = asArray(blocks)
    .filter((block) => Object.hasOwn(BLOCKS, block?.type))
    .map((block, i) => ({
      type: block.type,
      value: cleanFields(BLOCKS[block.type].fields, block.value, errors, `Section ${i + 1} (${BLOCKS[block.type].label})`),
    }));
  return { body, errors };
}
