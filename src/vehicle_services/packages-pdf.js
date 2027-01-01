// The downloadable price list: every package on a page, drawn from the same content as the website.
import fs from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { ROOT } from '../core/config.js';
import { siteLogo } from '../core/theme.js';
import { sizePrices } from './blocks.js';

const PAGE = { width: 595.28, height: 841.89 }; // A4 in points
const MARGIN = 40;
const WIDTH = PAGE.width - MARGIN * 2;
const BOTTOM = PAGE.height - 92; // the footer starts below this
const INK = '#101a29';
const MUTED = '#56647a';
const LINE = '#d9e0ea';
// Text is always dark on white or white on black, so any theme colour stays readable.

/** `page.body` must come from resolveBody(), so that it holds the packages themselves. */
export const packageBlocks = (page) =>
  page.body.filter((block) => block.type === 'pricing' && block.value.packages.length);

/** Uploaded photos are WebP, which PDF cannot hold. A missing file must not break the download. */
async function photo(config, image, variant, convert) {
  if (!image) return null;
  try {
    return await convert(sharp(await fs.readFile(path.join(config.dataDir, 'media', `${image.file}-${variant}.webp`)))).toBuffer();
  } catch (error) {
    console.error('Price list: could not read an image', error);
    return null;
  }
}

export async function renderPackagesPdf({ page, settings, images, config, now = new Date() }) {
  const hero = page.body.find((block) => block.type === 'hero');
  const [cover, logo] = await Promise.all([
    photo(config, images.get(hero?.value.image), 'hero', (s) => s.resize(1190, 336, { position: 'attention' }).jpeg({ quality: 72 })),
    photo(config, siteLogo(settings, images, true), 'logo', (s) => s.png()),
  ]);

  const title = `${settings.business_name} packages`;
  const doc = new PDFDocument({
    size: 'A4', margin: 0, bufferPages: true, lang: 'en', displayTitle: true,
    info: { Title: title, Author: settings.business_name },
  });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  doc.registerFont('regular', path.join(ROOT, 'assets/fonts/HindSiliguri-Regular.ttf'));
  doc.registerFont('bold', path.join(ROOT, 'assets/fonts/HindSiliguri-Bold.ttf'));

  const font = (name, size, color = INK) => doc.font(name).fontSize(size).fillColor(color);
  const measure = (name, size, text, width) => (text ? doc.font(name).fontSize(size).heightOfString(text, { width }) : 0);
  const oneLine = (height) => ({ height, ellipsis: true, lineBreak: true });

  // --- Cover band ---
  const band = 168;
  doc.rect(0, 0, PAGE.width, band).fill('#080d16');
  if (cover) {
    doc.image(cover, 0, 0, { width: PAGE.width, height: band });
    const shade = doc.linearGradient(0, 0, PAGE.width, 0).stop(0, '#080d16', 0.96).stop(0.55, '#080d16', 0.8).stop(1, '#080d16', 0.25);
    doc.rect(0, 0, PAGE.width, band).fill(shade);
  }
  const stripe = doc.linearGradient(0, 0, PAGE.width, 0).stop(0, settings.primary_color).stop(1, settings.accent_color);
  doc.rect(0, band, PAGE.width, 5).fill(stripe);
  if (logo) doc.image(logo, MARGIN, 24, { fit: [170, 44] });
  else font('bold', 15, '#ffffff').text(settings.business_name, MARGIN, 32, { width: 340, ...oneLine(22) });
  font('bold', 32, '#ffffff').text(packageBlocks(page)[0].value.pdf_title ?? 'Packages & prices', MARGIN, 78, { width: WIDTH, ...oneLine(46) });
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: config.timeZone }).format(now);
  font('regular', 11, '#d3dcea').text([settings.tagline, date].filter(Boolean).join('  ·  '), MARGIN, 124, { width: WIDTH, ...oneLine(18) });

  let y = band + 24;
  const ensure = (height) => {
    if (y + height <= BOTTOM) return;
    doc.addPage();
    y = MARGIN;
  };

  // --- One card per package ---
  const pad = 14;
  const inner = WIDTH - pad * 2;
  const column = (inner - 20) / 2;

  const drawCard = (item, rows, continued) => {
    const name = continued ? `${item.name} (continued)` : item.name;
    const nameWidth = inner * 0.6;
    const priceWidth = inner - nameWidth - 12;
    const badge = item.featured && item.badge && !continued ? item.badge : '';
    const headHeight = Math.max(measure('bold', 18, name, nameWidth), measure('bold', 22, item.price, priceWidth));
    const about = continued ? '' : [item.description, sizePrices(item)].filter(Boolean).join('\n');
    const aboutHeight = measure('regular', 11, about, inner);
    const listHeight = rows.reduce((sum, row) => sum + row.height, 0);
    const badgeHeight = badge ? 24 : 0;
    const height = pad + badgeHeight + headHeight + (about ? aboutHeight + 4 : 0) + (rows.length ? 8 + listHeight : 0) + pad - 6;
    ensure(height);

    doc.roundedRect(MARGIN, y, WIDTH, height, 8).lineWidth(item.featured ? 1.6 : 1)
      .fillAndStroke('#ffffff', item.featured ? settings.primary_color : LINE);
    let top = y + pad;
    if (badge) {
      const badgeWidth = Math.min(inner, doc.font('bold').fontSize(9).widthOfString(badge) + 18);
      doc.roundedRect(MARGIN + pad, top - 4, badgeWidth, 18, 9).fill(INK);
      font('bold', 9, '#ffffff').text(badge, MARGIN + pad + 9, top - 1, { width: badgeWidth - 8, ...oneLine(14) });
      top += badgeHeight;
    }
    font('bold', 18).text(name, MARGIN + pad, top, { width: nameWidth });
    font('bold', 22).text(item.price, MARGIN + pad + nameWidth + 12, top - 3, { width: priceWidth, align: 'right' });
    top += headHeight;
    if (about) {
      font('regular', 11, MUTED).text(about, MARGIN + pad, top + 2, { width: inner });
      top += aboutHeight + 4;
    }
    top += 8;
    for (const row of rows) {
      row.items.forEach((feature, i) => {
        const x = MARGIN + pad + i * (column + 20);
        doc.circle(x + 6, top + 8, 6).fill(settings.primary_color);
        doc.moveTo(x + 3.2, top + 8.2).lineTo(x + 5.3, top + 10.3).lineTo(x + 9, top + 5.8).lineWidth(1.4).stroke(INK);
        font('regular', 11).text(feature, x + 19, top, { width: column - 19 });
      });
      top += row.height;
    }
    y += height + 8;
  };

  for (const { value } of packageBlocks(page)) {
    const headingHeight = measure('bold', 20, value.title, WIDTH);
    ensure(headingHeight + 190); // keep the heading with its first package
    font('bold', 20).text(value.title, MARGIN, y, { width: WIDTH });
    y += headingHeight + 10;

    for (const item of value.packages) {
      const rows = [];
      for (let i = 0; i < item.features.length; i += 2) {
        const items = item.features.slice(i, i + 2);
        rows.push({ items, height: Math.max(...items.map((text) => measure('regular', 11, text, column - 19))) + 5 });
      }
      // A very long list is split into several cards, each small enough for one page.
      let part = [];
      let used = 0;
      let continued = false;
      for (const row of rows) {
        if (used + row.height > 460) {
          drawCard(item, part, continued);
          continued = true;
          part = [];
          used = 0;
        }
        part.push(row);
        used += row.height;
      }
      drawCard(item, part, continued);
    }
  }

  // --- Footer on every page ---
  const whatsapp = settings.whatsapp_number && `WhatsApp +${settings.whatsapp_number}`;
  const contact = [whatsapp, settings.phone, settings.email, settings.address].filter(Boolean).join('  ·  ');
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i += 1) {
    doc.switchToPage(i);
    const top = PAGE.height - 66;
    doc.moveTo(MARGIN, top).lineTo(PAGE.width - MARGIN, top).lineWidth(1).stroke(LINE);
    font('bold', 11).text(settings.business_name, MARGIN, top + 12, { width: WIDTH - 90, ...oneLine(16) });
    if (contact) font('regular', 10, MUTED).text(contact, MARGIN, top + 29, { width: WIDTH - 90, ...oneLine(16) });
    if (count > 1) font('regular', 10, MUTED).text(`${i + 1} / ${count}`, PAGE.width - MARGIN - 80, top + 13, { width: 80, align: 'right' });
  }
  doc.end();
  return finished;
}
