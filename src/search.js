// Site search: looks through the published pages' content. The data is small, so no index is needed.
const LIMIT = 20;

// Compatibility forms and Latin accents are folded; Bengali vowel signs must stay.
const normalise = (text) => String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plain = (text) => String(text ?? '').replace(/\*\*|^(## |- )/gm, '').replace(/\s+/g, ' ').trim();
const shorten = (text) => (text.length > 150 ? `${text.slice(0, 150).replace(/\s+\S*$/, '')}…` : text);

/** Everything searchable on one page. `page.body` must already have its anchors (see withAnchors). */
function entries(page) {
  const url = `/${page.slug}`;
  const list = [{ kind: 'Page', title: page.title, text: [page.intro, page.meta_description].filter(Boolean).join(' '), url }];
  for (const { type, value, anchor } of page.body) {
    const at = (suffix = '') => (anchor ? `${url}#${anchor}${suffix}` : url);
    if (type === 'services') {
      value.services.forEach((service, i) => list.push({
        kind: 'Service', title: service.title, text: service.description, price: service.price, image: service.image, url: at(`-${i + 1}`),
      }));
    } else if (type === 'pricing') {
      value.packages.forEach((item, i) => list.push({
        kind: 'Package', title: item.name, text: [item.description, item.features.join(', ')].filter(Boolean).join(' '), price: item.price, url: at(`-${i + 1}`),
      }));
    } else if (type !== 'hero' && type !== 'testimonials') {
      list.push({ kind: 'Section', title: value.title, text: plain(value.body), url: at() });
    }
  }
  return list;
}

/** Every word must match somewhere in an entry; matches in the title come first. */
export function search(pages, query) {
  const words = normalise(query).split(/\s+/).filter(Boolean).slice(0, 8);
  if (!words.length) return [];
  return pages
    .flatMap(entries)
    .map((entry) => {
      const title = normalise(entry.title);
      const price = normalise(entry.price);
      // "1499" should find "1,499"
      const all = [title, normalise(entry.text), price, price.replace(/,/g, '')].join(' ');
      if (!words.every((word) => all.includes(word))) return null;
      const score = words.reduce((sum, word) => sum + (title.startsWith(word) ? 3 : title.includes(word) ? 2 : 0), 0);
      return { score, entry: { ...entry, text: shorten(entry.text ?? '') } };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score) // stable: ties keep page order
    .slice(0, LIMIT)
    .map(({ entry }) => entry);
}
