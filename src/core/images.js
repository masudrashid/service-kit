// Uploads are re-encoded to WebP in fixed sizes, so pages never serve a raw camera file.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

export const VARIANTS = {
  hero: { width: 1920, height: 1200, fit: 'cover' },
  card: { width: 720, height: 500, fit: 'cover' },
  gallery: { width: 900, height: 700, fit: 'cover' },
  full: { width: 1800, height: 1400, fit: 'inside', withoutEnlargement: true },
  logo: { width: 360, fit: 'inside', withoutEnlargement: true },
  // For phones
  'hero-phone': { width: 800, height: 1200, fit: 'cover' },
  medium: { width: 900, fit: 'inside', withoutEnlargement: true },
};
/** Sizes added later. Photos and backups from before may lack them: completeImages() makes them from `full`. */
export const REBUILDABLE = new Set(['hero-phone', 'medium']);
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'avif', 'heif']);

export const listImages = (db) => db.prepare('SELECT * FROM images ORDER BY id DESC').all();
export const getImage = (db, id) => db.prepare('SELECT * FROM images WHERE id = ?').get(id ?? 0);
export const imageMap = (db) => new Map(listImages(db).map((image) => [image.id, image]));
export const imageUrl = (image, variant) => `/media/${image.file}-${variant}.webp`;

/** Square PNG for the browser tab. */
export const iconPng = async (dataDir, image) =>
  // Read first: given a path, sharp keeps the file open, and Windows then refuses to delete the photo.
  sharp(await fs.readFile(path.join(dataDir, 'media', `${image.file}-logo.webp`)))
    .resize({ width: 180, height: 180, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

const writeVariant = (dataDir, file, name, buffer) =>
  sharp(buffer)
    .rotate() // apply the camera's orientation
    .resize({ position: 'attention', ...VARIANTS[name] })
    .webp({ quality: name.startsWith('hero') ? 60 : 75 })
    .toFile(path.join(dataDir, 'media', `${file}-${name}.webp`));

/** Makes missing REBUILDABLE sizes. Runs when the site starts, so older photos and restored backups get them. */
export async function completeImages(db, dataDir) {
  let made = 0;
  for (const { file, title } of listImages(db)) {
    for (const name of REBUILDABLE) {
      const at = (variant) => path.join(dataDir, 'media', `${file}-${variant}.webp`);
      if (await fs.access(at(name)).then(() => true, () => false)) continue;
      try {
        await writeVariant(dataDir, file, name, await fs.readFile(at('full')));
        made += 1;
      } catch (error) {
        console.error(`Photo "${title}": could not make the ${name} size.`, error.message);
      }
    }
  }
  return made;
}

export async function addImage(db, dataDir, buffer, title) {
  // Check the real content, not the file name. SVG is rejected because it can carry scripts.
  const meta = await sharp(buffer).metadata().catch(() => null);
  if (!meta || !ALLOWED_FORMATS.has(meta.format)) {
    throw new Error('Please upload a JPEG, PNG, WebP, GIF or AVIF image.');
  }
  const file = crypto.randomBytes(12).toString('hex');
  let size;
  for (const name of Object.keys(VARIANTS)) {
    const info = await writeVariant(dataDir, file, name, buffer);
    if (name === 'full') size = info;
  }
  const result = db
    .prepare('INSERT INTO images (title, file, width, height) VALUES (?,?,?,?)')
    .run(String(title || 'Image').trim().slice(0, 200), file, size.width, size.height);
  return Number(result.lastInsertRowid);
}

export async function deleteImage(db, dataDir, id) {
  const image = getImage(db, id);
  if (!image) return;
  db.prepare('DELETE FROM images WHERE id = ?').run(id);
  await Promise.all(
    Object.keys(VARIANTS).map((name) => fs.rm(path.join(dataDir, 'media', `${image.file}-${name}.webp`), { force: true })),
  );
}
