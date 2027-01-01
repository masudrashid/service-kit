// All configuration comes from environment variables (src/site.js loads the site's `.env` first).
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** `home` is the site's folder: its database, photos and backups are kept there unless the environment says otherwise. */
export function loadConfig(env = process.env, home = ROOT) {
  const production = env.NODE_ENV === 'production';
  const int = (name, fallback) => Number.parseInt(env[name] ?? '', 10) || fallback;
  const bool = (name, fallback = false) =>
    env[name] === undefined || env[name] === '' ? fallback : /^(1|true|yes|on)$/i.test(env[name]);

  let sessionSecret = env.SESSION_SECRET ?? '';
  if (production && sessionSecret.length < 32) {
    throw new Error(
      'SESSION_SECRET must be set to at least 32 random characters in production. Generate one with: ' +
        `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`,
    );
  }
  sessionSecret ||= crypto.randomBytes(32).toString('hex'); // dev only: logins reset on restart

  const siteUrl = (env.SITE_URL ?? '').trim();
  if (siteUrl && !/^https?:\/\/[^/\s]+\/?$/.test(siteUrl)) throw new Error('SITE_URL must look like https://www.example.com, without a path.');

  return {
    production,
    siteUrl: siteUrl.replace(/\/$/, ''), // the public address, for search engines; empty: taken from each request
    port: int('PORT', 8000),
    sessionSecret,
    cookieName: `${path.basename(home)}.sid`, // browsers share cookies between ports, so each site needs its own
    secureCookies: bool('SECURE_COOKIES', production),
    trustProxy: int('TRUST_PROXY', 0), // number of reverse proxies in front (nginx = 1)
    dataDir: env.DATA_DIR ? path.resolve(ROOT, env.DATA_DIR) : path.join(home, 'data'),
    backupDir: env.BACKUP_DIR ? path.resolve(ROOT, env.BACKUP_DIR) : path.join(home, 'backups'),
    keep: Math.max(1, int('BACKUP_KEEP', 14)), // how many backups to keep
    enquiryRateLimit: int('ENQUIRY_RATE_LIMIT', 5),
    enquiryRateWindow: int('ENQUIRY_RATE_WINDOW', 600),
    notificationEmails: (env.ENQUIRY_NOTIFICATION_EMAILS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    smtp: env.SMTP_HOST
      ? {
          host: env.SMTP_HOST,
          port: int('SMTP_PORT', 587),
          auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
        }
      : null,
    mailFrom: env.MAIL_FROM || 'no-reply@localhost',
    timeZone: env.TIME_ZONE || 'Asia/Dhaka',
  };
}
