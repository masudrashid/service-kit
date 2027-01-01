import express from 'express';
import { resolveBody } from '../core/blocks.js';
import { loadContent } from '../core/content.js';
import { imageMap } from '../core/images.js';
import { getPageBySlug } from '../core/pages.js';
import { getSettings } from '../core/settings.js';
import { packageBlocks, renderPackagesPdf } from './packages-pdf.js';

/** Public pages only this business type has. Mounted before the core page routes. */
export function routes({ db, blocks, config }) {
  const router = express.Router();

  // The PDF is rebuilt only when the content or the date changes. One entry per page.
  const pdfCache = new Map();
  router.get(['/packages.pdf', '/:slug/packages.pdf'], async (req, res, next) => {
    const page = getPageBySlug(db, req.params.slug ?? '');
    if (!page || (!page.published && !req.session.userId)) return next();
    page.body = resolveBody(blocks, page.body, loadContent(db));
    if (!packageBlocks(page).length) return next();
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

  return router;
}
