import nodemailer from 'nodemailer';
import { EMAIL } from './validate.js';

const PHONE_ALLOWED = /^\+?[0-9 ()\-.]{7,25}$/;

export function validateEnquiry(input) {
  const get = (name, max) => String(input?.[name] ?? '').trim().slice(0, max);
  const data = {
    name: get('name', 120),
    phone: get('phone', 40),
    email: get('email', 254),
    service: get('service', 120),
    message: get('message', 2000),
  };
  const errors = {};
  const digits = data.phone.replace(/\D/g, '');
  if (data.name.length < 2) errors.name = 'Please enter your name.';
  if (!PHONE_ALLOWED.test(data.phone) || digits.length < 7 || digits.length > 15) {
    errors.phone = 'Please enter a valid phone number, e.g. +880 1712 345678.';
  }
  if (data.email && !EMAIL.test(data.email)) errors.email = 'Enter a valid email address.';
  return { data, errors };
}

export function saveEnquiry(db, data) {
  db.prepare('INSERT INTO enquiries (name, phone, email, service, message, created_at) VALUES (?,?,?,?,?,?)')
    .run(data.name, data.phone, data.email, data.service, data.message, new Date().toISOString());
}

export function listEnquiries(db, timeZone, limit = 500) {
  const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone });
  return db
    .prepare('SELECT * FROM enquiries ORDER BY created_at DESC, id DESC LIMIT ?')
    .all(limit)
    .map((row) => ({ ...row, received: format.format(new Date(row.created_at)) }));
}

/** Enquiries per calendar day in the business's time zone, oldest first, ending today. */
export function dailyCounts(db, timeZone, length) {
  const key = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone });
  const label = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone });
  const days = Array.from({ length }, (_, i) => {
    const date = new Date(Date.now() - (length - 1 - i) * 86_400_000);
    return { key: key.format(date), label: label.format(date), count: 0 };
  });
  const byKey = new Map(days.map((day) => [day.key, day]));
  const since = new Date(Date.now() - (length + 1) * 86_400_000).toISOString();
  for (const row of db.prepare('SELECT created_at FROM enquiries WHERE created_at >= ?').all(since)) {
    const day = byKey.get(key.format(new Date(row.created_at)));
    if (day) day.count += 1;
  }
  return days;
}

/** Returns a `send(mail)` function. Without SMTP settings, mail is printed to the console. */
export function createMailer(config) {
  if (!config.smtp) return async (mail) => console.log('[email not configured]', mail.to, mail.subject, `\n${mail.text}`);
  const transport = nodemailer.createTransport(config.smtp);
  return (mail) => transport.sendMail({ from: config.mailFrom, ...mail });
}

export async function notify(send, config, settings, data) {
  const to = [...new Set([...config.notificationEmails, settings.email].filter(Boolean))];
  if (!to.length) return;
  const text = [
    `Name: ${data.name}`,
    `Phone: ${data.phone}`,
    `Email: ${data.email || '-'}`,
    `Service: ${data.service || '-'}`,
    '',
    data.message || '(no message)',
  ].join('\n');
  try {
    await send({ to, subject: `New enquiry from ${data.name.replace(/[\r\n]+/g, ' ')}`, text });
  } catch (error) {
    console.error('Failed to send enquiry notification', error); // never lose the enquiry over email
  }
}
