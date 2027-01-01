// Blocks every service business can use, and the functions that work on any set of blocks.
//
// A block = an entry like these + a template in views/blocks/<type>.html. Besides `label` and `fields`:
//   icon     symbol name in views/admin/icons.html
//   anchor   id of the section, so menus and search results can link to it
//   search   (value) => entries for the site search: { kind?, title, text, price?, image?, item? }
//            `item` is the number of a card inside the section, linked as #<anchor>-<item>
//   ticker   (value) => words for the moving strip below the hero banner
import { asArray, cleanFields, eyebrow, field, text, withDefaults } from './fields.js';

const section = (value) => [{ title: value.title, text: value.body }];

export const CORE_BLOCKS = {
  hero: {
    label: 'Hero banner',
    icon: 'hero',
    fields: [
      eyebrow('WELCOME'),
      text('title', 'Headline (second sentence is highlighted)', 'A clear headline. A line that stands out.', { required: true }),
      field('textarea', 'description', 'Description'),
      field('image', 'image', 'Background photo'),
      text('primary_label', 'Main button label', 'Explore services'),
      field('url', 'primary_url', 'Main button link', { default: '#services' }),
      text('secondary_label', 'WhatsApp button label (empty hides the button)', 'Chat on WhatsApp'),
    ],
  },
  text: {
    label: 'Text section',
    icon: 'text',
    anchor: 'text',
    search: section,
    fields: [
      eyebrow(),
      text('title', 'Title', '', { required: true }),
      field('richtext', 'body', 'Text', { help: 'Blank line = new paragraph. "## " heading, "- " list, **bold**.' }),
    ],
  },
  gallery: {
    label: 'Gallery',
    icon: 'gallery',
    anchor: 'gallery',
    search: section,
    fields: [
      eyebrow('OUR WORK'),
      text('title', 'Title', 'See the results.', { required: true }),
      field('images', 'images', 'Photos'),
      text('view_label', 'Label on a photo', 'View'),
    ],
  },
  testimonials: {
    label: 'Testimonials',
    icon: 'testimonials',
    fields: [
      eyebrow('KIND WORDS'),
      text('title', 'Title', 'What our customers say.', { required: true }),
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
    icon: 'cta',
    search: section,
    fields: [
      eyebrow('NEXT STEP'),
      text('title', 'Title', 'Ready to get started?', { required: true }),
      field('textarea', 'body', 'Text'),
      text('button_label', 'Button label', 'Talk to our team'),
      field('url', 'button_url', 'Button link', { default: '/#contact' }),
    ],
  },
  contact: {
    label: 'Enquiry form',
    icon: 'contact',
    anchor: 'contact',
    search: section,
    fields: [
      eyebrow('GET IN TOUCH'),
      text('title', 'Title', 'Tell us what you need.', { required: true }),
      field('textarea', 'body', 'Text', { default: 'Send a quick request and our team will get back to you.' }),
      text('whatsapp_label', 'WhatsApp button label', 'Prefer WhatsApp? Chat now'),
      text('submit_label', 'Send button label', 'Send enquiry'),
      text('service_hint', 'Example in the "Service" box (optional)'),
      text('message_hint', 'Hint in the "How can we help?" box (optional)'),
    ],
  },
};

/** The blocks of one deployment: the core ones plus those of its business type. */
export function combineBlocks(extra) {
  for (const type of Object.keys(extra)) {
    if (Object.hasOwn(CORE_BLOCKS, type)) throw new Error(`Block "${type}" already exists in core.`);
  }
  return { ...CORE_BLOCKS, ...extra };
}

/** Checks and cleans a page body coming from the admin or a site file. */
export function cleanBody(blocks, input) {
  const errors = [];
  const body = asArray(input)
    .filter((block) => Object.hasOwn(blocks, block?.type))
    .map((block, i) => ({
      type: block.type,
      value: cleanFields(blocks[block.type].fields, block.value, errors, `Section ${i + 1} (${blocks[block.type].label})`),
    }));
  return { body, errors };
}

/**
 * Adds each section's id. The first block of a type gets the plain name (menus link to it); later ones
 * are numbered, so ids stay unique. Cards inside add their own number, e.g. #services-2.
 * Fields added since the page was saved get their defaults.
 */
export function withAnchors(blocks, body) {
  const used = {};
  return body.map((block) => {
    const name = blocks[block.type]?.anchor;
    used[block.type] = (used[block.type] ?? 0) + 1;
    const anchor = name && used[block.type] > 1 ? `${name}-section${used[block.type]}` : (name ?? '');
    const value = blocks[block.type] ? withDefaults(blocks[block.type].fields, block.value) : block.value;
    return { ...block, value, anchor };
  });
}
