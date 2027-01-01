// Form fields for blocks and settings. The admin builds its forms from these descriptions, so a new
// field needs no admin code.
//
// Types: text, textarea, richtext, url, video (YouTube or Vimeo link), color, image, boolean, strings (list of text), select (`options`),
//        images (list of image ids), list (repeatable group with its own `fields`),
//        items (shared content from a `collection`: all of it, or chosen ids; see content.js)
// `blankIsDefault`: an emptied field gets its default text back.
import { isSafeUrl, videoEmbed } from './validate.js';

export const text = (name, label, fallback = '', extra = {}) => ({ name, label, type: 'text', default: fallback, ...extra });
export const field = (type, name, label, extra = {}) => ({ name, label, type, ...extra });
export const eyebrow = (fallback = '') => text('eyebrow', 'Small heading', fallback);
export const items = (name, collection) => field('items', name, collection.label, { collection });

const MAX_ITEMS = 100;
export const asArray = (value) => (Array.isArray(value) ? value.slice(0, MAX_ITEMS) : []);
const EMPTY = { list: [], strings: [], images: [], image: null, boolean: false, items: { show: 'all', ids: [] } };
const clean = (value, max) => (typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim().slice(0, max) : '');
const rowId = (value) => (Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : null);

/** Adds the default of every field that content saved by an older version does not have yet. */
export function withDefaults(fields, value) {
  const out = { ...value };
  for (const f of fields) {
    if (out[f.name] === undefined) out[f.name] = structuredClone(f.default) ?? EMPTY[f.type] ?? '';
    else if (f.type === 'list') out[f.name] = out[f.name].map((item) => withDefaults(f.fields, item));
  }
  return out;
}

/** Keep only the keys in the schema, with the right types. Problems are pushed to `errors`. */
export function cleanFields(fields, input, errors, where) {
  const out = {};
  for (const f of fields) {
    const value = input?.[f.name] === undefined ? (f.default ?? undefined) : input[f.name]; // missing is not the same as emptied
    const label = `${where}: ${f.label}`;
    if (f.type === 'list') {
      out[f.name] = asArray(value).map((item, i) => cleanFields(f.fields, item, errors, `${where} ${f.itemLabel} ${i + 1}`));
    } else if (f.type === 'strings') {
      out[f.name] = asArray(value).map((v) => clean(v, 200)).filter(Boolean);
    } else if (f.type === 'images') {
      out[f.name] = asArray(value).map(rowId).filter(Boolean);
    } else if (f.type === 'items') {
      const ids = asArray(value?.ids).map(rowId).filter(Boolean);
      out[f.name] = value?.show === 'chosen' ? { show: 'chosen', ids } : { show: 'all', ids: [] };
    } else if (f.type === 'image') {
      out[f.name] = rowId(value);
    } else if (f.type === 'boolean') {
      out[f.name] = value === true;
    } else if (f.type === 'select') {
      out[f.name] = f.options.some((option) => option.value === value) ? value : f.default;
    } else {
      const long = f.type === 'textarea' || f.type === 'richtext';
      out[f.name] = clean(value, long ? 20000 : 300) || (f.blankIsDefault ? f.default : '');
      if (f.required && !out[f.name]) errors.push(`${label} is required.`);
      if (f.type === 'url' && out[f.name] && !isSafeUrl(out[f.name])) {
        errors.push(`${label} must start with #, /, https://, mailto: or tel:.`);
      }
      if (f.type === 'video' && out[f.name] && !videoEmbed(out[f.name])) errors.push(`${label} must be a https:// link to one YouTube or Vimeo video.`);
    }
  }
  return out;
}
