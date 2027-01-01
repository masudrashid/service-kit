import crypto from 'node:crypto';
import { promisify } from 'node:util';
import session from 'express-session';

const scrypt = promisify(crypto.scrypt);

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, expected] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  const key = await scrypt(password, salt, 64);
  return crypto.timingSafeEqual(key, expected);
}

export async function upsertUser(db, username, password) {
  db.prepare(
    'INSERT INTO users (username, password_hash) VALUES (?, ?) ON CONFLICT (username) DO UPDATE SET password_hash = excluded.password_hash',
  ).run(username, await hashPassword(password));
}

class SqliteStore extends session.Store {
  constructor(db) {
    super();
    this.db = db;
  }

  get(sid, done) {
    const row = this.db.prepare('SELECT data FROM sessions WHERE sid = ? AND expires > ?').get(sid, Date.now());
    done(null, row ? JSON.parse(row.data) : null);
  }

  set(sid, data, done) {
    const expires = data.cookie?.expires ? new Date(data.cookie.expires).getTime() : Date.now() + 86_400_000;
    this.db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
    this.db
      .prepare('INSERT INTO sessions VALUES (?,?,?) ON CONFLICT (sid) DO UPDATE SET data = excluded.data, expires = excluded.expires')
      .run(sid, JSON.stringify(data), expires);
    done?.();
  }

  destroy(sid, done) {
    this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
    done?.();
  }
}

export function sessions(db, config) {
  return session({
    name: config.cookieName,
    store: new SqliteStore(db),
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: config.secureCookies, maxAge: 8 * 3_600_000 },
  });
}

/** True unless the browser says the request came from another site. */
export function sameOrigin(req) {
  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;
  const origin = req.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === req.get('host');
  } catch {
    return false;
  }
}

export function csrfToken(req) {
  req.session.csrf ||= crypto.randomBytes(24).toString('hex');
  return req.session.csrf;
}

export function checkCsrf(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const sent = Buffer.from(String(req.body?._csrf ?? ''));
  const expected = Buffer.from(req.session.csrf ?? '');
  if (expected.length && sent.length === expected.length && crypto.timingSafeEqual(sent, expected)) return next();
  return res.status(403).send('Your session expired. Go back, reload the page and try again.');
}
