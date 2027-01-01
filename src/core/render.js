// Nunjucks setup and the template helpers.
import path from 'node:path';
import nunjucks from 'nunjucks';
import { imageUrl } from './images.js';
import { videoEmbed } from './validate.js';
import { fontPreloads, isDark, siteLogo, themeStyle } from './theme.js';

export function whatsappUrl(number, message = '') {
  const digits = String(number ?? '').replace(/\D/g, '');
  if (!digits) return '';
  // encodeURIComponent leaves !'()* alone; encode them too so the URL never needs HTML escaping.
  const encode = (text) =>
    encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `https://wa.me/${digits}${message ? `?text=${encode(message)}` : ''}`;
}

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** 'First sentence. Second sentence.' -> two lines, the second highlighted. */
export function accentHeadline(value) {
  const match = /^([\s\S]+?[.!?])\s+(\S[\s\S]*)$/.exec(String(value ?? ''));
  return match ? `${escapeHtml(match[1])}<br><span>${escapeHtml(match[2])}</span>` : escapeHtml(value);
}

/** Small safe markup: everything is escaped first, so no raw HTML can get through. */
export function richText(value) {
  return String(value ?? '')
    .replace(/^## .*$/gm, '\n$&\n') // headings work without empty lines around them
    .split(/\n\s*\n/)
    .filter((chunk) => chunk.trim())
    .map((chunk) => {
      const html = escapeHtml(chunk.trim()).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      const lines = html.split('\n');
      if (lines.every((line) => line.startsWith('- '))) {
        return `<ul>${lines.map((line) => `<li>${line.slice(2)}</li>`).join('')}</ul>`;
      }
      if (html.startsWith('## ')) return `<h3>${html.slice(3)}</h3>`;
      return `<p>${lines.join('<br>')}</p>`;
    })
    .join('');
}

/** fill('Hi {name}', { name: 'Ana' }) -> 'Hi Ana'. Unknown names stay as they are. */
export const fill = (text, values) =>
  String(text ?? '').replace(/\{(\w+)\}/g, (match, name) => (Object.hasOwn(values, name) ? values[name] : match));

/** Templates come from core first, then from the business type. */
export function setupViews(app, extraViews) {
  const env = nunjucks.configure([path.join(import.meta.dirname, 'views'), extraViews], {
    autoescape: true,
    express: app,
    noCache: process.env.NODE_ENV !== 'production',
  });
  env.addGlobal('whatsappUrl', whatsappUrl);
  for (const helper of [imageUrl, siteLogo, themeStyle, fontPreloads, isDark, fill, videoEmbed]) env.addGlobal(helper.name, helper);
  env.addFilter('accentHeadline', (v) => new nunjucks.runtime.SafeString(accentHeadline(v)));
  env.addFilter('richText', (v) => new nunjucks.runtime.SafeString(richText(v)));
  // JSON for <script type="application/json">: "<" is escaped so content cannot close the tag.
  env.addFilter('jsonScript', (v) => new nunjucks.runtime.SafeString(JSON.stringify(v).replace(/</g, '\\u003c')));
  app.set('view engine', 'html');
  return env;
}
