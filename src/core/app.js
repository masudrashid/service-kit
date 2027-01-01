import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import { combineBlocks } from './blocks.js';
import { ROOT } from './config.js';
import { createMailer } from './enquiries.js';
import { imageMap } from './images.js';
import { siteLayout } from './layout.js';
import { setupViews } from './render.js';
import { getSettings } from './settings.js';
import { adminRoutes } from './routes/admin.js';
import { publicRoutes } from './routes/public.js';
import { sameOrigin, sessions } from './security.js';
import { siteStyles } from './styles.js';

/** `vertical` is the business type: { blocks, views, styles, routes, wording }. See src/vehicle_services/index.js. */
export function createApp({ db, config, vertical, send = createMailer(config) }) {
  const blocks = combineBlocks(vertical.blocks);
  const app = express();
  app.set('trust proxy', config.trustProxy);
  setupViews(app, vertical.views);
  app.locals.wording = vertical.wording;

  app.use((req, res, next) => {
    res.locals.nonce = crypto.randomBytes(16).toString('base64');
    res.locals.year = new Date().getFullYear();
    next();
  });
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          scriptSrc: ["'self'", (req, res) => `'nonce-${res.locals.nonce}'`],
          styleSrc: ["'self'"],
          styleSrcAttr: ["'unsafe-inline'"], // templates set the animation delay: style="--d:1"
          fontSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          frameSrc: ["'self'", 'https://www.youtube-nocookie.com', 'https://player.vimeo.com'], // see videoEmbed()
          upgradeInsecureRequests: config.secureCookies ? [] : null,
        },
      },
      // Not helmet's default "no-referrer": that makes browsers send "Origin: null" on form posts,
      // which sameOrigin() rejects.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      strictTransportSecurity: config.secureCookies ? { maxAge: 3600, includeSubDomains: false } : false,
    }),
  );
  app.use(compression());

  const cache = { maxAge: config.production ? '1h' : 0 };
  app.use('/fonts', express.static(path.join(ROOT, 'public/fonts'), { maxAge: '30d' }));
  app.get('/css/site.css', siteStyles(vertical.styles, config.production));
  app.use(express.static(path.join(ROOT, 'public'), cache));
  // Uploaded files get random names and never change.
  app.use('/media', express.static(path.join(config.dataDir, 'media'), { maxAge: '365d', immutable: true }));

  app.use(sessions(db, config));
  app.use('/admin', (req, res, next) => {
    if (req.method !== 'GET' && !sameOrigin(req)) return res.status(403).send('Cross-site requests are not allowed.');
    return next();
  }, adminRoutes({ db, blocks, config }));
  app.use(vertical.routes({ db, blocks, config }));
  app.use(publicRoutes({ db, blocks, config, send }));

  /** A page in the design of the site, with its menu. */
  const errorPage = (res, status, name, done) => {
    const { settings } = siteLayout({ db, blocks, settings: getSettings(db) });
    res.status(status).render('error', { settings, images: imageMap(db), title: settings[`text_${name}`], text: settings[`text_${name}_hint`] }, done);
  };
  app.use((req, res) => errorPage(res, 404, 'not_found'));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : (error.status ?? 500);
    if (status >= 500) console.error(error);
    if (status === 413) return res.status(413).send('That upload is too large (12 MB maximum).');
    const simple = () => res.status(status).type('text').send('Something went wrong.');
    if (req.path.startsWith('/admin')) return simple();
    try {
      return errorPage(res, status, 'error', (failed, html) => (failed ? simple() : res.send(html)));
    } catch {
      return simple(); // for example when the database itself is the problem
    }
  });
  return app;
}
