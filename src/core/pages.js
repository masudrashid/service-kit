import { cleanBody } from './blocks.js';

const RESERVED_SLUGS = new Set(['admin', 'enquiry', 'search', 'media', 'static', 'css', 'js', 'fonts']);
const fromRow = (row) => row && { ...row, published: Boolean(row.published), own_page: Boolean(row.own_page), body: JSON.parse(row.body) };

export const getPage = (db, id) => fromRow(db.prepare('SELECT * FROM pages WHERE id = ?').get(id));
export const getPageBySlug = (db, slug) => fromRow(db.prepare('SELECT * FROM pages WHERE slug = ?').get(slug));
export const publishedPages = (db) => db.prepare('SELECT * FROM pages WHERE published = 1 ORDER BY slug').all().map(fromRow);
export const listPages = (db) => db.prepare('SELECT id, slug, title, published, own_page FROM pages ORDER BY slug').all();

/** Create (no id) or update. Returns { id } on success, { errors, page } otherwise. */
export function savePage(db, blocks, input, id = null) {
  const existing = id ? getPage(db, id) : null;
  const string = (value, max = 300) => String(value ?? '').trim().slice(0, max);
  const { body, errors } = cleanBody(blocks, input.body);
  const page = {
    title: string(input.title, 200),
    // The homepage always keeps the empty slug.
    slug: existing?.slug === '' ? '' : string(input.slug, 100).toLowerCase(),
    intro: string(input.intro),
    seo_title: string(input.seo_title),
    meta_description: string(input.meta_description),
    published: existing?.slug === '' ? true : Boolean(input.published),
    own_page: Boolean(input.own_page),
    body,
  };

  if (!page.title) errors.push('Title is required.');
  if (existing?.slug !== '') {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(page.slug)) {
      errors.push('URL name: use lower-case letters, numbers and hyphens, e.g. about-us.');
    } else if (RESERVED_SLUGS.has(page.slug)) {
      errors.push(`URL name "${page.slug}" is reserved.`);
    } else if (getPageBySlug(db, page.slug) && getPageBySlug(db, page.slug).id !== id) {
      errors.push(`Another page already uses "${page.slug}".`);
    }
  }
  if (errors.length) return { errors, page: { ...page, id } };
  return { id: writePage(db, page, id) };
}

export function writePage(db, page, id = null) {
  const values = [
    page.slug, page.title, page.intro ?? '', page.seo_title ?? '', page.meta_description ?? '',
    page.published ? 1 : 0, page.own_page === false ? 0 : 1, JSON.stringify(page.body ?? []),
  ];
  if (id) {
    db.prepare(
      'UPDATE pages SET slug=?, title=?, intro=?, seo_title=?, meta_description=?, published=?, own_page=?, body=? WHERE id=?',
    ).run(...values, id);
    return id;
  }
  const result = db
    .prepare('INSERT INTO pages (slug, title, intro, seo_title, meta_description, published, own_page, body) VALUES (?,?,?,?,?,?,?,?)')
    .run(...values);
  return Number(result.lastInsertRowid);
}

export function deletePage(db, id) {
  db.prepare("DELETE FROM pages WHERE id = ? AND slug <> ''").run(id);
}
