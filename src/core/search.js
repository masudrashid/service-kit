// Site search: looks through the published pages' content. The data is small, so no index is needed.
import { resolveBody } from './blocks.js';

const LIMIT = 20;

// Compatibility forms and Latin accents are folded; Bengali vowel signs must stay.
const normalise = (text) => String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plain = (text) => String(text ?? '').replace(/\*\*|^(## |- )/gm, '').replace(/\s+/g, ' ').trim();
const shorten = (text) => (text.length > 150 ? `${text.slice(0, 150).replace(/\s+\S*$/, '')}…` : text);

/** Everything searchable on one page. What a section offers is up to its block's `search`. */
function entries(blocks, page, settings, content) {
  const url = `/${page.slug}`;
  const list = [{ kind: settings.text_result_page, title: page.title, text: [page.intro, page.meta_description].filter(Boolean).join(' '), url }];
  for (const { type, value, anchor } of resolveBody(blocks, page.body, content)) {
    for (const { item, ...entry } of blocks[type]?.search?.(value) ?? []) {
      list.push({ kind: settings.text_result_section, ...entry, item, text: plain(entry.text), url: anchor ? `${url}#${anchor}${item ? `-${item}` : ''}` : url });
    }
  }
  return list;
}

/** Every word must match somewhere in an entry; matches in the title come first. */
export function search(blocks, pages, query, settings, content) {
  const words = normalise(query).split(/\s+/).filter(Boolean).slice(0, 8);
  if (!words.length) return [];
  const seen = new Set();
  return pages
    .flatMap((page) => entries(blocks, page, settings, content))
    // Shared content can be on many pages: list it once, on the first page that has it
    .filter(({ item, kind, title, text, price }) => {
      const key = JSON.stringify([kind, title, text, price]);
      return !item || (!seen.has(key) && seen.add(key));
    })
    .map((entry) => {
      const title = normalise(entry.title);
      const shown = [title, normalise(entry.text), normalise(entry.price)].join(' ');
      const all = `${shown} ${shown.replace(/(\d),(?=\d)/g, '$1')}`; // "1499" should find "1,499"
      if (!words.every((word) => all.includes(word))) return null;
      const score = words.reduce((sum, word) => sum + (title.startsWith(word) ? 3 : title.includes(word) ? 2 : 0), 0);
      const { item, ...rest } = entry;
      return { score, entry: { ...rest, text: shorten(entry.text ?? '') } };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score) // stable: ties keep page order
    .slice(0, LIMIT)
    .map(({ entry }) => entry);
}
