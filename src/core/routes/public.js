import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { resolveBody } from '../blocks.js';
import { loadContent } from '../content.js';
import { notify, saveEnquiry, validateEnquiry } from '../enquiries.js';
import { siteLayout } from '../layout.js';
import { getImage, iconPng, imageMap, imageUrl } from '../images.js';
import { getPageBySlug, publishedPages } from '../pages.js';
import { search } from '../search.js';
import { robots, siteOrigin, sitemap, structuredData } from '../seo.js';
import { getSettings } from '../settings.js';
import { sameOrigin } from '../security.js';
import { fontFaces, siteLogo, themeStyle } from '../theme.js';

/** Everything views/page.html needs. Also used by the admin's live preview. */
export function pageContext({ db, blocks }, page, chosen = getSettings(db)) {
  const layout = siteLayout({ db, blocks, settings: chosen });
  const { settings } = layout;
  const body = layout.body(resolveBody(blocks, page.body, loadContent(db)), !page.slug);
  const source = body.find((block) => blocks[block.type]?.ticker && !block.empty);
  return {
    page: { ...page, body },
    photo: body.find((block) => block.type === 'hero')?.value.image,
    hasHero: page.body.some((block) => block.type === 'hero'),
    ticker: source && { anchor: source.anchor, words: blocks[source.type].ticker(source.value) },
    settings,
    images: imageMap(db),
    form: { data: {}, errors: {} },
    path: `/${page.slug ?? ''}`,
  };
}

/** Only ever redirect to a path on this site. */
function returnPath(req) {
  for (const candidate of [req.body.next, req.get('referer')]) {
    if (!candidate) continue;
    try {
      const base = `${req.protocol}://${req.get('host')}`;
      const url = new URL(candidate, base);
      if (url.origin === base && !url.pathname.startsWith('//')) return url.pathname + url.search;
    } catch {
      /* not a URL */
    }
  }
  return '/';
}

export function publicRoutes({ db, blocks, config, send }) {
  const router = express.Router();

  const back = (req, res, type, text) => {
    req.session.flash = { type, text };
    res.redirect(303, `${returnPath(req)}#contact`);
  };

  const limiter = rateLimit({
    windowMs: config.enquiryRateWindow * 1000,
    limit: config.enquiryRateLimit,
    standardHeaders: false,
    legacyHeaders: false,
    handler: (req, res) => back(req, res, 'error', getSettings(db).text_form_too_many),
  });

  // The honeypot runs before the limiter: bots learn nothing and use no quota.
  const honeypot = (req, res, next) =>
    req.body.website ? back(req, res, 'success', getSettings(db).text_form_thanks) : next();

  router.post('/enquiry', express.urlencoded({ extended: false, limit: '20kb' }), (req, res, next) => {
    req.body ??= {};
    if (!sameOrigin(req)) return res.status(403).send('Cross-site requests are not allowed.');
    return next();
  }, honeypot, limiter, async (req, res) => {
    const settings = getSettings(db);
    const { data, errors } = validateEnquiry(req.body, settings);
    if (Object.keys(errors).length) {
      req.session.form = { data, errors };
      return back(req, res, 'error', settings.text_form_invalid);
    }
    saveEnquiry(db, data);
    await notify(send, config, settings, data);
    return back(req, res, 'success', settings.text_form_thanks);
  });

  router.get('/theme.css', (req, res) => {
    res.type('css').set('Cache-Control', 'no-cache');
    const settings = getSettings(db); // colours and fonts are checked when saved
    res.send(`${fontFaces(req.query.fonts === 'all' ? null : settings)}:root{${themeStyle(settings)}}\n`);
  });

  // Browsers want a small PNG; the address changes with the picture, so it can be cached for long.
  router.get('/favicon.png', async (req, res, next) => {
    const image = getImage(db, getSettings(db).favicon);
    if (!image) return next();
    return res.type('png').set('Cache-Control', 'public, max-age=86400').send(await iconPng(config.dataDir, image));
  });

  router.get('/sitemap.xml', (req, res) => res.type('xml').send(sitemap(siteOrigin(config, req), siteLayout({ db, blocks, settings: getSettings(db) }).visible(publishedPages(db)))));
  router.get('/robots.txt', (req, res) => res.type('text').send(robots(siteOrigin(config, req))));

  // The search page, or JSON for the instant results in site.js.
  router.get('/search', (req, res, next) => {
    const { settings, visible } = siteLayout({ db, blocks, settings: getSettings(db) });
    if (!settings.show_search) return next();
    const query = (typeof req.query.q === 'string' ? req.query.q : '').trim().slice(0, 100);
    const images = imageMap(db);
    const results = search(blocks, visible(publishedPages(db)), query, settings, loadContent(db)).map(({ image, ...result }) => ({
      ...result,
      photo: images.has(image) ? imageUrl(images.get(image), 'card') : '',
    }));
    res.set('X-Robots-Tag', 'noindex').vary('Accept');
    if (req.accepts(['html', 'json']) === 'json') return res.json(results);
    return res.render('search', { settings, images, query, results });
  });

  router.get('/{:slug}', (req, res, next) => {
    const slug = req.params.slug ?? '';
    const page = getPageBySlug(db, slug);
    const previewing = req.session.userId && req.query.preview !== undefined;
    if (!page || (!page.published && !previewing)) return next();
    const instead = !previewing && siteLayout({ db, blocks, settings: getSettings(db) }).hidden.get(slug);
    if (instead) { // 302: the site may get its pages back; campaign tags such as ?utm_source stay
      const query = req.originalUrl.split('?')[1];
      return res.redirect(302, query ? instead.replace('/', `/?${query}`) : instead);
    }

    // One-shot values stored by the enquiry handler.
    const { flash, form } = req.session;
    delete req.session.flash;
    delete req.session.form;

    const context = pageContext({ db, blocks }, page);
    const { settings, images } = context;
    const origin = siteOrigin(config, req);
    const url = (image, variant) => image && imageUrl(image, variant);
    const shared = url(images.get(settings.share_image) ?? images.get(context.photo), 'hero');
    return res.render('page', {
      ...context,
      origin,
      shared,
      structured: structuredData({ page, body: context.page.body, settings, origin, logo: url(siteLogo(settings, images), 'logo'), photo: shared }),
      flash,
      form: form ?? { data: {}, errors: {} },
    });
  });

  return router;
}
