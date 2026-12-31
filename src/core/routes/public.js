import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { withAnchors } from '../blocks.js';
import { notify, saveEnquiry, validateEnquiry } from '../enquiries.js';
import { imageMap, imageUrl } from '../images.js';
import { getPageBySlug, publishedPages } from '../pages.js';
import { search } from '../search.js';
import { getSettings } from '../settings.js';
import { sameOrigin } from '../security.js';

/** Everything views/page.html needs. Also used by the admin's live preview. */
export function pageContext({ db, blocks }, page, settings = getSettings(db)) {
  const body = withAnchors(blocks, page.body);
  const source = body.find((block) => blocks[block.type]?.ticker);
  return {
    page: { ...page, body },
    hasHero: page.body.some((block) => block.type === 'hero'),
    ticker: source && { anchor: source.anchor, words: blocks[source.type].ticker(source.value) },
    settings,
    images: imageMap(db),
    form: { data: {}, errors: {} },
    path: `/${page.slug ?? ''}`,
  };
}

const THANKS = "Thanks! Your request has been received. We'll get back to you soon.";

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
    handler: (req, res) => back(req, res, 'error', 'Too many requests. Please try again later or contact us on WhatsApp.'),
  });

  // The honeypot runs before the limiter: bots learn nothing and use no quota.
  const honeypot = (req, res, next) => (req.body.website ? back(req, res, 'success', THANKS) : next());

  router.post('/enquiry', express.urlencoded({ extended: false, limit: '20kb' }), (req, res, next) => {
    req.body ??= {};
    if (!sameOrigin(req)) return res.status(403).send('Cross-site requests are not allowed.');
    return next();
  }, honeypot, limiter, async (req, res) => {
    const { data, errors } = validateEnquiry(req.body);
    if (Object.keys(errors).length) {
      req.session.form = { data, errors };
      return back(req, res, 'error', 'Please check the highlighted fields and try again.');
    }
    saveEnquiry(db, data);
    await notify(send, config, getSettings(db), data);
    return back(req, res, 'success', THANKS);
  });

  router.get('/theme.css', (req, res) => {
    const s = getSettings(db); // values are validated as #RRGGBB when saved
    res.type('css').set('Cache-Control', 'no-cache');
    res.send(`:root{--primary:${s.primary_color};--accent:${s.accent_color};--dark:${s.dark_color}}\n`);
  });

  // The search page, or JSON for the instant results in site.js.
  router.get('/search', (req, res, next) => {
    const settings = getSettings(db);
    if (!settings.show_search) return next();
    const query = (typeof req.query.q === 'string' ? req.query.q : '').trim().slice(0, 100);
    const images = imageMap(db);
    const results = search(blocks, publishedPages(db), query).map(({ image, ...result }) => ({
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

    // One-shot values stored by the enquiry handler.
    const { flash, form } = req.session;
    delete req.session.flash;
    delete req.session.form;

    return res.render('page', {
      ...pageContext({ db, blocks }, page),
      flash,
      form: form ?? { data: {}, errors: {} },
    });
  });

  return router;
}
