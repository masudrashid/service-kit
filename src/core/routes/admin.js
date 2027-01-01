import express from 'express';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { cleanBody } from '../blocks.js';
import { collectionsOf, listItems, loadContent, saveItems, usageOf } from '../content.js';
import { countByStatus, dailyCounts, enquiriesCsv, listEnquiries, STATUSES, updateEnquiry } from '../enquiries.js';
import { addImage, deleteImage, getImage, listImages } from '../images.js';
import { deletePage, getPage, getPageBySlug, listPages, savePage } from '../pages.js';
import { cleanSettings, getSettings, saveSettings, SETTINGS_GROUPS } from '../settings.js';
import { checkCsrf, csrfToken, hashPassword, verifyPassword } from '../security.js';
import { pageContext } from './public.js';

const parseJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export function adminRoutes({ db, blocks, config }) {
  const router = express.Router();
  const collections = collectionsOf(blocks);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(express.urlencoded({ extended: false, limit: '2mb' }));

  const render = (req, res, view, data = {}) => {
    const { notice } = req.session;
    delete req.session.notice;
    res.render(`admin/${view}`, {
      csrf: csrfToken(req),
      user: req.session.username,
      section: req.path.split('/')[1] || 'dashboard',
      brand: getSettings(db),
      waiting: req.session.userId ? countByStatus(db).new : 0,
      notice,
      errors: [],
      ...data,
    });
  };
  const done = (req, res, url, notice) => {
    req.session.notice = notice;
    res.redirect(303, url);
  };

  // --- Login ---------------------------------------------------------------
  const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true });

  const loginPage = (req, res, errors = []) => {
    const hero = getPageBySlug(db, '')?.body.find((block) => block.type === 'hero');
    render(req, res, 'login', { errors, user: null, photo: hero && getImage(db, hero.value.image) });
  };

  router.get('/login', (req, res) => loginPage(req, res));
  router.post('/login', loginLimiter, checkCsrf, async (req, res, next) => {
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(req.body.username ?? ''));
    if (!user || !(await verifyPassword(String(req.body.password ?? ''), user.password_hash))) {
      return res.status(401) && loginPage(req, res, ['Wrong username or password.']);
    }
    return req.session.regenerate((error) => {
      if (error) return next(error);
      Object.assign(req.session, { userId: user.id, username: user.username });
      return res.redirect(303, '/admin');
    });
  });

  // Everything below needs a signed-in user. Uploads are parsed only after that check.
  router.use((req, res, next) => {
    const known = req.session.userId && db.prepare('SELECT 1 FROM users WHERE id = ?').get(req.session.userId);
    return known ? next() : res.redirect(303, '/admin/login');
  });
  router.use(upload.single('file'), (req, res, next) => {
    req.body ??= {};
    next();
  }, checkCsrf);

  router.post('/logout', (req, res) => req.session.destroy(() => res.redirect(303, '/admin/login')));

  // --- Dashboard and pages --------------------------------------------------
  router.get('/', (req, res) => {
    const pages = listPages(db);
    const days = dailyCounts(db, config.timeZone, 14);
    const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: config.timeZone }).format());
    render(req, res, 'dashboard', {
      greeting: hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening',
      days,
      chartMax: Math.max(...days.map((day) => day.count)),
      week: days.slice(-7).reduce((sum, day) => sum + day.count, 0),
      published: pages.filter((page) => page.published).length,
      pageCount: pages.length,
      photos: db.prepare('SELECT count(*) AS n FROM images').get().n,
      home: pages.find((page) => page.slug === ''),
      recent: listEnquiries(db, config.timeZone, { limit: 5 }),
    });
  });
  router.get('/pages', (req, res) => render(req, res, 'pages', { pages: listPages(db), onePage: getSettings(db).site_layout === 'single' }));

  // Renders unsaved edits for the preview frame. Never writes to the database.
  router.post('/preview', (req, res) => {
    const input = parseJson(req.body.body);
    if (!input) return res.status(400).send('Nothing to preview.');
    let page = getPageBySlug(db, '');
    let settings = getSettings(db);
    if (Array.isArray(input)) {
      page = { slug: '', title: String(req.body.title ?? ''), intro: String(req.body.intro ?? ''), body: cleanBody(blocks, input).body };
    } else {
      settings = cleanSettings({ ...settings, ...input });
    }
    return res.render('page', { ...pageContext({ db, blocks }, page ?? { title: '', body: [] }, settings), preview: true });
  });

  /** What the section editor needs to offer a choice of shared items. */
  const itemTitles = () => {
    const content = loadContent(db);
    return Object.fromEntries(Object.values(collections).map(({ name, titleField }) =>
      [name, (content[name] ?? []).map(({ id, visible, value }) => ({ id, visible, title: value[titleField] }))]));
  };
  const editor = (req, res, page, errors = []) =>
    render(req, res, 'page-edit', {
      page,
      errors,
      isHome: page.id && getPage(db, page.id)?.slug === '',
      editorData: { blocks, value: page.body, images: listImages(db), items: itemTitles() },
    });

  router.get('/pages/new', (req, res) => editor(req, res, { title: '', slug: '', own_page: true, body: [] }));
  router.get('/pages/:id', (req, res, next) => {
    const page = getPage(db, Number(req.params.id));
    return page ? editor(req, res, page) : next();
  });
  router.post(['/pages/new', '/pages/:id'], (req, res, next) => {
    const id = req.params.id ? Number(req.params.id) : null;
    if (id && !getPage(db, id)) return next();
    const body = parseJson(req.body.body);
    if (!Array.isArray(body)) return res.status(400).send('The page sections were not received. Is JavaScript enabled?');
    const result = savePage(db, blocks, { ...req.body, body }, id);
    if (result.errors) return res.status(422) && editor(req, res, result.page, result.errors);
    return done(req, res, `/admin/pages/${result.id}`, 'Page saved.');
  });
  router.post('/pages/:id/delete', (req, res) => {
    deletePage(db, Number(req.params.id));
    done(req, res, '/admin/pages', 'Page deleted.');
  });

  // --- Shared content -----------------------------------------------------------
  const contentForm = (req, res, collection, data, errors = []) =>
    render(req, res, 'content', {
      errors,
      collection,
      tabs: Object.values(collections).map(({ name, label }) => ({ name, label, count: listItems(db, collections[name]).length })),
      editorData: { collection, usage: usageOf(db, blocks, collection), images: listImages(db), removed: [], ...data },
    });

  router.get('/content', (req, res) => res.redirect(303, `/admin/content/${Object.keys(collections)[0]}`));
  router.use('/content/:name', (req, res, next) => (Object.hasOwn(collections, req.params.name) ? next() : next('router')));
  router.get('/content/:name', (req, res) => {
    const collection = collections[req.params.name];
    contentForm(req, res, collection, { items: listItems(db, collection) });
  });
  router.post('/content/:name', (req, res) => {
    const collection = collections[req.params.name];
    const input = parseJson(req.body.body);
    if (!Array.isArray(input?.items)) return res.status(400).send('The list was not received. Is JavaScript enabled?');
    const errors = saveItems(db, collection, input);
    if (errors.length) return res.status(422) && contentForm(req, res, collection, { items: input.items, removed: input.removed }, errors);
    return done(req, res, `/admin/content/${collection.name}`, `${collection.label} saved.`);
  });

  // --- Settings --------------------------------------------------------------
  const settingsForm = (req, res, value, errors = []) =>
    render(req, res, 'settings', {
      errors,
      editorData: { groups: SETTINGS_GROUPS, value, images: listImages(db) },
    });

  router.get('/settings', (req, res) => settingsForm(req, res, getSettings(db)));
  router.post('/settings', (req, res) => {
    const value = parseJson(req.body.body);
    if (!value) return res.status(400).send('The settings were not received. Is JavaScript enabled?');
    const errors = saveSettings(db, value);
    if (errors.length) return res.status(422) && settingsForm(req, res, value, errors);
    return done(req, res, '/admin/settings', 'Settings saved.');
  });

  // --- Images ----------------------------------------------------------------
  const imageList = (req, res, errors = []) => render(req, res, 'images', { images: listImages(db), errors });

  router.get('/images', (req, res) => imageList(req, res));
  router.post('/images', async (req, res) => {
    const json = req.get('accept') === 'application/json'; // sent by admin.js
    const fail = (message) => (json ? res.status(422).json({ error: message }) : res.status(422) && imageList(req, res, [message]));
    if (!req.file) return fail('Choose a file first.');
    let id;
    try {
      id = await addImage(db, config.dataDir, req.file.buffer, req.body.title || req.file.originalname.replace(/\.\w+$/, ''));
    } catch (error) {
      return fail(error.message);
    }
    if (json) return res.json(getImage(db, id));
    return done(req, res, '/admin/images', 'Image uploaded.');
  });
  router.post('/images/:id/delete', async (req, res) => {
    await deleteImage(db, config.dataDir, Number(req.params.id));
    done(req, res, '/admin/images', 'Image deleted.');
  });

  // --- Enquiries ---------------------------------------------------------------
  const chosenStatus = (value) => (typeof value === 'string' && Object.hasOwn(STATUSES, value) ? value : '');
  /** Back to the list the admin was looking at. */
  const inbox = (req) => {
    const status = chosenStatus(req.body.view);
    return `/admin/enquiries${status && `?status=${status}`}`;
  };
  router.get('/enquiries', (req, res) => {
    const status = chosenStatus(req.query.status);
    render(req, res, 'enquiries', {
      status, statuses: STATUSES, counts: countByStatus(db), enquiries: listEnquiries(db, config.timeZone, { status }),
    });
  });
  router.get('/enquiries.csv', (req, res) => {
    const status = chosenStatus(req.query.status);
    const day = new Date().toLocaleDateString('en-CA', { timeZone: config.timeZone });
    res.attachment(`enquiries-${status || 'all'}-${day}.csv`).send(enquiriesCsv(db, config.timeZone, status));
  });
  router.post('/enquiries/:id', (req, res, next) => {
    if (!updateEnquiry(db, Number(req.params.id), req.body)) return next();
    return done(req, res, inbox(req), 'Enquiry updated.');
  });
  router.post('/enquiries/:id/delete', (req, res) => {
    db.prepare('DELETE FROM enquiries WHERE id = ?').run(Number(req.params.id));
    done(req, res, inbox(req), 'Enquiry deleted.');
  });

  // --- Own password ------------------------------------------------------------
  router.get('/password', (req, res) => render(req, res, 'password'));
  router.post('/password', async (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
    const next = String(req.body.new_password ?? '');
    const errors = [];
    if (!(await verifyPassword(String(req.body.password ?? ''), user.password_hash))) errors.push('Current password is wrong.');
    if (next.length < 10) errors.push('The new password needs at least 10 characters.');
    if (errors.length) return res.status(422) && render(req, res, 'password', { errors });
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(next), user.id);
    return done(req, res, '/admin/password', 'Password changed.');
  });

  return router;
}
