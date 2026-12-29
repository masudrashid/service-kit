import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { notify, saveEnquiry, validateEnquiry } from '../enquiries.js';
import { imageMap, imageUrl } from '../images.js';
import { packageBlocks, renderPackagesPdf } from '../packages-pdf.js';
import { getPageBySlug, publishedPages } from '../pages.js';
import { search } from '../search.js';
import { getSettings } from '../settings.js';
import { sameOrigin } from '../security.js';

// In-page link targets. The first block of a type gets the plain name (menus link to it); later ones
// are numbered, so ids stay unique. Cards inside add their own number, e.g. #services-2.
const ANCHORS = { text: 'text', services: 'services', pricing: 'packages', gallery: 'gallery', contact: 'contact' };

function withAnchors(body) {
  const used = {};
  return body.map((block) => {
    const name = ANCHORS[block.type];
    used[block.type] = (used[block.type] ?? 0) + 1;
    const anchor = name && used[block.type] > 1 ? `${name}-section${used[block.type]}` : (name ?? '');
    return { ...block, anchor };
  });
}

/** Everything views/page.html needs. Also used by the admin's live preview. */
export function pageContext(db, page, settings = getSettings(db)) {
  return {
    page: { ...page, body: withAnchors(page.body) },
    hasHero: page.body.some((block) => block.type === 'hero'),
    marquee: page.body.find((block) => block.type === 'services')?.value.services ?? [],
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

export function publicRoutes({ db, config, send }) {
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
    const pages = publishedPages(db).map((page) => ({ ...page, body: withAnchors(page.body) }));
    const results = search(pages, query).map(({ image, ...result }) => ({
      ...result,
      photo: images.has(image) ? imageUrl(images.get(image), 'card') : '',
    }));
    res.set('X-Robots-Tag', 'noindex').vary('Accept');
    if (req.accepts(['html', 'json']) === 'json') return res.json(results);
    return res.render('search', { settings, images, query, results });
  });

  // The PDF is rebuilt only when the content or the date changes. One entry per page.
  const pdfCache = new Map();
  router.get(['/packages.pdf', '/:slug/packages.pdf'], async (req, res, next) => {
    const page = getPageBySlug(db, req.params.slug ?? '');
    if (!page || (!page.published && !req.session.userId) || !packageBlocks(page).length) return next();
    const settings = getSettings(db);
    const day = new Date().toLocaleDateString('en-CA', { timeZone: config.timeZone });
    const key = JSON.stringify([page.body, settings, day]);
    let entry = pdfCache.get(page.id);
    if (entry?.key !== key) {
      entry = { key, pdf: renderPackagesPdf({ page, settings, images: imageMap(db), config }) };
      pdfCache.set(page.id, entry);
      entry.pdf.catch(() => pdfCache.delete(page.id));
    }
    const pdf = await entry.pdf;
    const name = settings.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    res.attachment(`${name ? `${name}-` : ''}packages.pdf`).set('Cache-Control', 'no-cache');
    return res.send(pdf);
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
      ...pageContext(db, page),
      flash,
      form: form ?? { data: {}, errors: {} },
    });
  });

  return router;
}
