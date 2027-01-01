// Business settings: everything about a site that is not page content. Stored as one JSON document.
import { cleanFields, withDefaults } from './fields.js';
import { FONTS, PRESETS } from './theme.js';
import { EMAIL, HEX_COLOR, SCHEMA_TYPE, WHATSAPP_NUMBER } from './validate.js';

const f = (name, label, type = 'text', extra = {}) => ({ name, label, type, default: '', ...extra });
const select = (name, label, options, fallback, extra = {}) => f(name, label, 'select', { options, default: fallback, ...extra });
const options = (pairs) => Object.entries(pairs).map(([value, label]) => ({ value, label }));
const list = (name, label, itemLabel, fields) => f(name, label, 'list', { itemLabel, default: [], fields });
const LINK = [f('label', 'Label', 'text', { required: true }), f('url', 'Link', 'url', { required: true })];
/** Fixed wording of the website. Clearing one brings the standard text back. */
const wording = (name, label, standard) => f(`text_${name}`, label, 'text', { default: standard, blankIsDefault: true });

export const SETTINGS_GROUPS = [
  {
    label: 'Brand',
    fields: [
      f('business_name', 'Business name', 'text', { default: 'Your business', required: true }),
      f('tagline', 'Tagline'),
      f('logo', 'Logo (optional)', 'image', { default: null }),
      f('logo_light', 'White or light logo, for dark backgrounds (optional)', 'image', { default: null }),
      f('favicon', 'Browser tab icon (optional)', 'image', { default: null, help: 'A simple square picture works best.' }),
    ],
  },
  {
    label: 'Theme',
    presets: PRESETS,
    fields: [
      f('primary_color', 'Main colour', 'color', { default: '#21c7f3' }),
      f('accent_color', 'Accent colour', 'color', { default: '#b8ff5c' }),
      f('dark_color', 'Background', 'color', { default: '#080d16', help: 'Dark or light. Text colours adjust by themselves.' }),
      select('heading_font', 'Heading font', FONTS, 'Space Grotesk'),
      select('body_font', 'Text font', FONTS, 'DM Sans'),
      select('corners', 'Corners', options({ sharp: 'Sharp', soft: 'Slightly rounded', round: 'Round' }), 'soft'),
      select('motion', 'Motion', options({ full: 'Full', subtle: 'Subtle: no endless movement', off: 'Off' }), 'full', {
        help: 'Visitors who ask their device for less motion never see any.',
      }),
    ],
  },
  {
    label: 'WhatsApp enquiries',
    fields: [
      f('whatsapp_number', 'WhatsApp number (digits only, e.g. 8801712345678)'),
      f('whatsapp_message', 'Default message', 'text', { default: "Hello! I'd like to know more about your services." }),
    ],
  },
  {
    label: 'Contact and social',
    fields: [
      f('phone', 'Phone'),
      f('email', 'Email (also receives enquiry notifications)'),
      f('address', 'Address'),
      f('map_url', 'Map link (optional)', 'url', { help: 'For example the "Share" link of your place in Google Maps.' }),
      f('opening_hours', 'Opening hours', 'textarea'),
      list('social_links', 'Social links', 'Social link', LINK),
      f('show_call_bar', 'Call bar at the bottom of every page', 'boolean', { help: 'For urgent services. Shows your phone number and WhatsApp, and replaces the floating WhatsApp button.' }),
      f('call_bar_text', 'Text in the call bar (e.g. Open day and night)'),
    ],
  },
  {
    label: 'Navigation',
    fields: [
      select('site_layout', 'Pages of the website', options({ multi: 'Several pages', single: 'One page' }), 'multi', {
        help: 'One page: visitors only see the homepage, and every link leads to the matching section there. Nothing is deleted. '
          + 'A page can be kept under its "Page details", such as the privacy policy.',
      }),
      list('nav_links', 'Header menu', 'Link', LINK),
      f('header_cta_label', 'Header button label', 'text', { default: 'Get a quote' }),
      f('header_cta_url', 'Header button link', 'url', { default: '/#contact' }),
      list('footer_columns', 'Footer menus', 'Footer menu', [
        f('title', 'Heading', 'text', { required: true }),
        list('links', 'Links', 'Link', LINK),
      ]),
    ],
  },
  {
    label: 'Search engines and sharing',
    fields: [
      select('language', 'Language of the website', options({ en: 'English', bn: 'Bengali' }), 'en', {
        help: 'Tells search engines and screen readers how to read your texts. It does not translate them.',
      }),
      f('seo_description', 'Standard description', 'textarea', { help: 'Used on pages without their own. Around 150 characters.' }),
      f('title_suffix', 'Text after the page title', 'text', { help: 'Empty: the tagline is used.' }),
      f('share_image', 'Picture shown when a page is shared', 'image', { default: null }),
      f('schema_type', 'Kind of business, for search engines', 'text', {
        default: 'LocalBusiness', blankIsDefault: true, help: 'A name from schema.org/LocalBusiness, such as Plumber or HairSalon. Not sure? Keep LocalBusiness.',
      }),
      f('google_verification', 'Google Search Console code', 'text', { help: 'Only the code from the "HTML tag" method.' }),
    ],
  },
  {
    label: 'Features',
    fields: [
      f('show_search', 'Search in the header', 'boolean', { default: true }),
      f('show_whatsapp_float', 'Floating WhatsApp button', 'boolean', { default: true }),
      f('sticky_header', 'Header stays visible while scrolling', 'boolean', { default: true }),
    ],
  },
  {
    label: 'Wording: website',
    fields: [
      wording('contact_heading', 'Footer contact heading', 'Get in touch'),
      wording('hours_heading', 'Opening hours heading', 'Opening hours'),
      wording('copyright', 'Copyright line', 'All rights reserved.'),
      wording('whatsapp_float', 'Floating WhatsApp button', 'Chat with us'),
      wording('call', 'Call button', 'Call now'),
      wording('search', 'Search heading and button', 'Search'),
      f('text_search_hint', 'Hint in the search box', 'text', { help: 'Empty: the standard hint is used.' }),
      wording('search_count', 'Search result count', 'Results: {count}'),
      wording('search_none', 'Nothing found', 'Nothing found. Try a shorter word.'),
      wording('search_error', 'Search not available', 'Search is not available right now. Please try again.'),
      wording('result_page', 'Result label: page', 'Page'),
      wording('result_section', 'Result label: section', 'Section'),
      wording('skip', 'Link that skips the menu (keyboard users)', 'Skip to content'),
      wording('menu', 'Menu button (read aloud)', 'Menu'),
      wording('close', 'Close buttons (read aloud)', 'Close'),
      wording('photo_viewer', 'Photo viewer (read aloud)', 'Photo viewer'),
      wording('not_found', 'Page not found', 'Page not found'),
      wording('not_found_hint', 'Page not found: explanation', 'The page may have moved. Try the menu or the search.'),
      wording('error', 'Something went wrong', 'Something went wrong'),
      wording('error_hint', 'Something went wrong: explanation', 'Please try again in a moment.'),
      wording('back_home', 'Link back to the homepage', 'Back to the homepage'),
    ],
  },
  {
    label: 'Wording: enquiry form',
    fields: [
      wording('form_name', 'Name label', 'Your name'),
      wording('form_name_hint', 'Name example', 'e.g. Alex Morgan'),
      wording('form_phone', 'Phone label', 'Phone number'),
      wording('form_phone_hint', 'Phone example', '+880 1XXX XXXXXX'),
      wording('form_email', 'Email label', 'Email (optional)'),
      wording('form_email_hint', 'Email example', 'you@example.com'),
      wording('form_service', 'Service label', 'Service interested in'),
      wording('form_message', 'Message label', 'How can we help?'),
      wording('form_thanks', 'Thank-you message', "Thanks! Your request has been received. We'll get back to you soon."),
      wording('form_invalid', 'Something is missing', 'Please check the highlighted fields and try again.'),
      wording('form_bad_name', 'Name missing', 'Please enter your name.'),
      wording('form_bad_phone', 'Phone not valid', 'Please enter a valid phone number, e.g. +880 1712 345678.'),
      wording('form_bad_email', 'Email not valid', 'Enter a valid email address.'),
      wording('form_too_many', 'Too many requests', 'Too many requests. Please try again later or contact us on WhatsApp.'),
    ],
  },
];

export const SETTINGS_FIELDS = SETTINGS_GROUPS.flatMap((group) => group.fields);

export function getSettings(db) {
  const row = db.prepare('SELECT data FROM settings WHERE id = 1').get();
  return withDefaults(SETTINGS_FIELDS, row ? JSON.parse(row.data) : {});
}

/** Validates and saves. Returns a list of error messages; nothing is saved if it is not empty. */
export function saveSettings(db, input) {
  const errors = [];
  const data = cleanSettings(input, errors);
  if (data.whatsapp_number && !WHATSAPP_NUMBER.test(data.whatsapp_number)) {
    errors.push('WhatsApp number: digits only, in international format without + or spaces.');
  }
  if (data.email && !EMAIL.test(data.email)) errors.push('Email: enter a valid email address.');
  if (!SCHEMA_TYPE.test(data.schema_type)) errors.push('Kind of business: one name from schema.org without spaces, such as Plumber.');
  if (!errors.length) {
    db.prepare('INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data')
      .run(JSON.stringify(data));
  }
  return errors;
}

/** Cleaned settings that are safe to render, also when there are errors: a bad colour falls back to the standard one. */
export function cleanSettings(input, errors = []) {
  const data = cleanFields(SETTINGS_FIELDS, input, errors, 'Settings');
  for (const field of SETTINGS_FIELDS) {
    if (field.type === 'color' && !HEX_COLOR.test(data[field.name])) {
      errors.push(`${field.label}: enter a colour as #RRGGBB.`);
      data[field.name] = field.default;
    }
  }
  return data;
}
