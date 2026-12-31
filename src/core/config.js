// All configuration comes from environment variables (`.env` is loaded by the npm scripts).
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function loadConfig(env = process.env) {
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

  return {
    production,
    port: int('PORT', 8000),
    sessionSecret,
    secureCookies: bool('SECURE_COOKIES', production),
    trustProxy: int('TRUST_PROXY', 0), // number of reverse proxies in front (nginx = 1)
    dataDir: path.resolve(ROOT, env.DATA_DIR || 'data'),
    backupDir: path.resolve(ROOT, env.BACKUP_DIR || 'backups'),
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
