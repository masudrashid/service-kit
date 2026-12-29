// Business settings (brand, theme, contact, navigation). Stored as one JSON document.
import { cleanFields } from './blocks.js';
import { EMAIL, HEX_COLOR, WHATSAPP_NUMBER } from './validate.js';

const f = (name, label, type = 'text', extra = {}) => ({ name, label, type, default: '', ...extra });
const links = (name, label) =>
  f(name, label, 'list', {
    itemLabel: 'Link',
    default: [],
    fields: [f('label', 'Label', 'text', { required: true }), f('url', 'Link', 'url', { required: true })],
  });

export const SETTINGS_GROUPS = [
  {
    label: 'Brand',
    fields: [
      f('business_name', 'Business name', 'text', { default: 'ShineWorks', required: true }),
      f('tagline', 'Tagline', 'text', { default: 'Premium car care, made effortless.' }),
      f('logo', 'Logo (optional)', 'image', { default: null }),
    ],
  },
  {
    label: 'Theme colours',
    fields: [
      f('primary_color', 'Primary', 'color', { default: '#21c7f3' }),
      f('accent_color', 'Accent', 'color', { default: '#b8ff5c' }),
      f('dark_color', 'Dark background', 'color', { default: '#080d16' }),
    ],
  },
  {
    label: 'WhatsApp enquiries',
    fields: [
      f('whatsapp_number', 'WhatsApp number (digits only, e.g. 8801712345678)'),
      f('whatsapp_message', 'Default message', 'text', { default: "Hello! I'd like to know more about your car wash services." }),
    ],
  },
  {
    label: 'Contact and social',
    fields: [
      f('phone', 'Phone'),
      f('email', 'Email (also receives enquiry notifications)'),
      f('address', 'Address'),
      f('facebook_url', 'Facebook link', 'url'),
      f('instagram_url', 'Instagram link', 'url'),
    ],
  },
  {
    label: 'Navigation',
    fields: [
      links('nav_links', 'Header menu'),
      links('footer_links', 'Footer menu'),
      f('show_search', 'Show search in the header', 'boolean', { default: true }),
      f('header_cta_label', 'Header button label', 'text', { default: 'Get a quote' }),
      f('header_cta_url', 'Header button link', 'url', { default: '/#contact' }),
    ],
  },
];

export const SETTINGS_FIELDS = SETTINGS_GROUPS.flatMap((group) => group.fields);
const DEFAULTS = Object.fromEntries(SETTINGS_FIELDS.map((field) => [field.name, field.default]));

export function getSettings(db) {
  const row = db.prepare('SELECT data FROM settings WHERE id = 1').get();
  return { ...structuredClone(DEFAULTS), ...(row ? JSON.parse(row.data) : {}) };
}

/** Validates and saves. Returns a list of error messages; nothing is saved if it is not empty. */
export function saveSettings(db, input) {
  const errors = [];
  const data = cleanFields(SETTINGS_FIELDS, input, errors, 'Settings');
  for (const field of SETTINGS_FIELDS) {
    if (field.type === 'color' && !HEX_COLOR.test(data[field.name])) {
      errors.push(`${field.label}: enter a colour as #RRGGBB.`);
    }
  }
  if (data.whatsapp_number && !WHATSAPP_NUMBER.test(data.whatsapp_number)) {
    errors.push('WhatsApp number: digits only, in international format without + or spaces.');
  }
  if (data.email && !EMAIL.test(data.email)) errors.push('Email: enter a valid email address.');
  if (!errors.length) {
    db.prepare('INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data')
      .run(JSON.stringify(data));
  }
  return errors;
}
