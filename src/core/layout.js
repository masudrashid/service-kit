// One page or several. A site always keeps its pages; with "One page" chosen in the settings, every page that is not
// marked as `own_page` is hidden: its address and all links to it lead to the matching section of the homepage.
import { resolveBody } from './blocks.js';
import { loadContent } from './content.js';
import { getPageBySlug, publishedPages } from './pages.js';
import { SETTINGS_FIELDS } from './settings.js';

/** The section of the homepage that stands for a page, e.g. "/#packages". */
function sectionFor(page, blocks, home) {
  const address = `/${page.slug}`;
  for (const { type, value, anchor } of home) {
    for (const list of blocks[type].fields.filter((field) => field.type === 'items')) {
      const links = list.collection.fields.filter((field) => field.type === 'url');
      const i = value[list.name].findIndex((item) => links.some((field) => item[field.name] === address));
      if (anchor && i >= 0) return `/#${anchor}-${i + 1}`; // the card that links to this page
    }
  }
  const match = home.find((block) => block.anchor === page.slug)
    ?? page.body.map(({ type }) => home.find((block) => block.type === type && block.anchor)).find(Boolean);
  return match ? `/#${match.anchor}` : '/';
}

/** A copy of `value` with every link in it replaced by change(link). */
function mapLinks(fields, value, change) {
  const out = { ...value };
  for (const field of fields) {
    if (field.type === 'url' && out[field.name]) out[field.name] = change(out[field.name]);
    if (field.type === 'list') out[field.name] = out[field.name].map((item) => mapLinks(field.fields, item, change));
  }
  return out;
}

/**
 * hidden    Map of page name -> where it leads instead; empty when the site has several pages
 * settings  the settings with their links adjusted
 * body      (resolved body, is it the homepage?) => the same with its links adjusted
 * visible   (pages) => those that visitors can open
 */
export function siteLayout({ db, blocks, settings }) {
  const hidden = new Map();
  const same = { hidden, settings, body: (body) => body, visible: (pages) => pages };
  const start = settings.site_layout === 'single' && getPageBySlug(db, '');
  if (!start) return same;
  const home = resolveBody(blocks, start.body, loadContent(db)).filter((block) => !block.empty);
  for (const page of publishedPages(db)) if (page.slug && !page.own_page) hidden.set(page.slug, sectionFor(page, blocks, home));

  const anchors = new Set(home.map((block) => block.anchor));
  const link = (url) => {
    const [, slug, hash] = /^\/([^/?#]*)\/?(?:\?[^#]*)?(?:#(.*))?$/.exec(url) ?? [];
    if (!hidden.has(slug)) return url;
    return hash && anchors.has(hash) ? `/#${hash}` : hidden.get(slug);
  };
  return {
    hidden,
    settings: mapLinks(SETTINGS_FIELDS, settings, link),
    visible: (pages) => pages.filter((page) => !hidden.has(page.slug)),
    body: (body, isHome) => body.map((block) => {
      const { fields } = blocks[block.type];
      // A button that would lead to the section it is in, and a card's link to its hidden page, have no use
      const value = mapLinks(fields, block.value, (url) => (isHome && link(url) !== url && link(url) === `/#${block.anchor}` ? '' : link(url)));
      for (const { type, name, collection } of fields) {
        if (type === 'items') value[name] = value[name].map((item) => mapLinks(collection.fields, item, (url) => (link(url) === url ? url : '')));
      }
      return { ...block, value };
    }),
  };
}
