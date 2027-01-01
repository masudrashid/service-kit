// The website's stylesheet is written as small files and sent as one, so the browser makes a single request.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.js';

/** In this order: when two rules are equally specific, the later file wins. */
const FILES = ['base', 'header', 'hero', 'sections', 'form', 'footer', 'search'].map((name) =>
  path.join(ROOT, 'public/css/site', `${name}.css`),
);
const MOTION = path.join(ROOT, 'public/css/site/motion.css'); // last, because it switches animations off

/** `own` is the business type's stylesheet, if it has one. */
export function siteStyles(own, production) {
  const read = () => [...FILES, own, MOTION].filter(Boolean).map((file) => fs.readFileSync(file, 'utf8')).join('\n');
  const ready = production && read();
  return (req, res) => {
    res.set('Cache-Control', `public, max-age=${production ? 3600 : 0}`);
    res.type('css').send(ready || read()); // while developing, edits show on the next page load
  };
}
