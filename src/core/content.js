// Shared content: items such as services or FAQs, entered once and shown by any number of page sections.
//
// A collection describes one kind of item: { name, label, itemLabel, icon, titleField, fields }.
// Blocks use it through an `items(...)` field, and every collection a block uses gets its own list under
// Content in the admin. In a page, such a field holds only { show: 'all' | 'chosen', ids }; resolveBody()
// in blocks.js replaces it with the items themselves.
import { CORE_BLOCKS } from './blocks.js';
import { cleanFields, withDefaults } from './fields.js';

const MAX_ITEMS = 500;

/** { name: collection } for everything the blocks use. The business type's own lists come first. */
export function collectionsOf(blocks) {
  const types = Object.keys(blocks).sort((a, b) => Object.hasOwn(CORE_BLOCKS, a) - Object.hasOwn(CORE_BLOCKS, b));
  const used = types.flatMap((type) => blocks[type].fields).filter((field) => field.type === 'items');
  return Object.fromEntries(used.map(({ collection }) => [collection.name, collection]));
}

/** All items in their saved order: { [collection name]: [{ id, visible, value }] } */
export function loadContent(db) {
  const content = {};
  for (const row of db.prepare('SELECT * FROM items ORDER BY position, id').all()) {
    (content[row.collection] ??= []).push({ id: row.id, visible: Boolean(row.visible), value: JSON.parse(row.data) });
  }
  return content;
}

export const listItems = (db, collection) =>
  (loadContent(db)[collection.name] ?? []).map((item) => ({ ...item, value: withDefaults(collection.fields, item.value) }));

export const addItem = (db, name, value, position, visible = true) =>
  Number(db.prepare('INSERT INTO items (collection, data, visible, position) VALUES (?,?,?,?)')
    .run(name, JSON.stringify(value), visible ? 1 : 0, position).lastInsertRowid);

/**
 * Saves a whole list: `items` in their new order, and the ids to delete in `removed`.
 * Items in neither (added by someone else in the meantime) are kept, at the end.
 * Returns error messages; nothing is saved if there are any.
 */
export function saveItems(db, collection, input) {
  const errors = [];
  const posted = Array.isArray(input.items) ? input.items : [];
  if (posted.length > MAX_ITEMS) return [`${collection.label}: at most ${MAX_ITEMS} are possible.`];
  const items = posted.map((item, i) => ({
    id: Number(item?.id) || 0,
    visible: item?.visible !== false,
    value: cleanFields(collection.fields, item?.value, errors, `${collection.itemLabel} ${i + 1}`),
  }));
  if (errors.length) return errors;

  const known = (loadContent(db)[collection.name] ?? []).map((item) => item.id);
  const removed = new Set((Array.isArray(input.removed) ? input.removed : []).map(Number));
  const update = db.prepare('UPDATE items SET data = ?, visible = ?, position = ? WHERE id = ?');
  db.exec('BEGIN');
  try {
    items.forEach(({ id, visible, value }, position) => {
      if (known.includes(id)) update.run(JSON.stringify(value), visible ? 1 : 0, position, id);
      else addItem(db, collection.name, value, position, visible);
    });
    const kept = new Set(items.map((item) => item.id));
    known.filter((id) => !kept.has(id)).forEach((id, i) => {
      if (removed.has(id)) db.prepare('DELETE FROM items WHERE id = ?').run(id);
      else db.prepare('UPDATE items SET position = ? WHERE id = ?').run(items.length + i, id);
    });
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return [];
}

/** Where a collection is shown: { all: [page titles], chosen: { [item id]: [page titles] } } */
export function usageOf(db, blocks, collection) {
  const usage = { all: [], chosen: {} };
  const add = (list, title) => list.includes(title) || list.push(title);
  for (const page of db.prepare('SELECT title, published, body FROM pages ORDER BY slug').all()) {
    const title = page.published ? page.title : `${page.title} (draft)`;
    for (const { type, value } of JSON.parse(page.body)) {
      for (const field of blocks[type]?.fields ?? []) {
        if (field.type !== 'items' || field.collection.name !== collection.name) continue;
        const choice = value[field.name];
        if (choice?.show !== 'chosen') add(usage.all, title);
        else for (const id of choice.ids) add((usage.chosen[id] ??= []), title);
      }
    }
  }
  return usage;
}
