// Turns the theme settings into CSS variables. The admin picks a background and two brand colours;
// every text colour is worked out from them, so any choice stays readable (WCAG AA, 4.5:1).
// Surfaces and lines are mixed from these variables in public/css/site/.

// The fonts an admin can choose, with the weights each really has. Files: public/fonts/<name>-<letters>.woff2.
const WEIGHTS = {
  'DM Sans': '100 1000',
  'Space Grotesk': '300 700',
  Inter: '100 900',
  Manrope: '200 800',
  Sora: '100 800',
  Archivo: '100 900',
  Unbounded: '200 900',
  'Playfair Display': '400 900',
  'Hind Siliguri': ['400', '500', '600', '700'], // one file per weight; also covers Bengali
};
// Browsers only load a file when the page has letters in its range. Where ranges overlap the last one wins: plain Latin.
const LETTERS = {
  'latin-ext': 'U+D,U+20,U+A0,U+100-107,U+10A-11B,U+11E-123,U+126-130,U+132-133,U+136-137,U+139-148,U+14A-151,U+154-15B,U+15E-165,U+168-17E,U+18F,U+192,U+1FC-1FD,U+218-21B,U+237,U+259,U+2C7,U+2DD,U+300-304,U+306-308,U+30A-30C,U+326-328,U+1E80-1E85,U+1E9E,U+1EF2-1EF3,U+1EF8-1EF9,U+2020,U+20A8,U+20B9-20BA,U+20BD,U+2113',
  bengali: 'U+951-952,U+964-965,U+980-9FE,U+200C-200D,U+20B9,U+25CC',
  latin: 'U+D,U+20-7E,U+A0-AC,U+AE-FF,U+131,U+152-153,U+2C6,U+2DA,U+2DC,U+300-301,U+303-304,U+308,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+2044,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215',
};
export const FONTS = Object.keys(WEIGHTS).map((name) => ({ value: name, label: name === 'Hind Siliguri' ? `${name} (English and Bengali)` : name }));

const CORNERS = { sharp: ['0px', '0px'], soft: ['6px', '4px'], round: ['18px', '24px'] };

export const PRESETS = [
  ['Night blue', '#21c7f3', '#b8ff5c', '#080d16', 'Space Grotesk', 'DM Sans', 'soft'],
  ['Fresh mint', '#2fd6a8', '#ffd166', '#08140f', 'Sora', 'Inter', 'round'],
  ['Ember', '#ff6a3d', '#ffc857', '#140b09', 'Archivo', 'Archivo', 'sharp'],
  ['Royal', '#a78bfa', '#f5c451', '#100c1c', 'Unbounded', 'Manrope', 'round'],
  ['Clean light', '#0a6cff', '#00b893', '#ffffff', 'Manrope', 'Inter', 'soft'],
  ['Warm light', '#b4532a', '#2f6f5e', '#fbf6ee', 'Playfair Display', 'DM Sans', 'sharp'],
].map(([label, primary_color, accent_color, dark_color, heading_font, body_font, corners]) => ({
  label,
  swatch: [dark_color, primary_color, accent_color],
  values: { primary_color, accent_color, dark_color, heading_font, body_font, corners },
}));

const LIGHT_INK = '#f5f7fa';
const DARK_INK = '#061019';
const channels = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, share) => toHex(channels(a).map((c, i) => c + (channels(b)[i] - c) * share));
const luminance = (hex) => {
  const [r, g, b] = channels(hex).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}
export const isDark = (settings) => contrast(LIGHT_INK, settings.dark_color) > contrast(DARK_INK, settings.dark_color);

/** The soft light or dark text colour; on mid-tones only pure white or black is readable enough. */
function inkOn(background, preferLight = contrast(LIGHT_INK, background) > contrast(DARK_INK, background)) {
  const [soft, pure] = preferLight ? [LIGHT_INK, '#ffffff'] : [DARK_INK, '#000000'];
  return [soft, pure, '#000000', '#ffffff'].find((ink) => contrast(ink, background) >= 4.5);
}

/** The colour itself if it can be read as text on both surfaces, otherwise moved towards the text colour until it can. */
function asText(color, surfaces, ink) {
  for (let share = 0; share < 1; share += 0.05) {
    const candidate = mix(color, ink, share);
    if (surfaces.every((surface) => contrast(candidate, surface) >= 4.5)) return candidate;
  }
  return ink;
}

export function themeVars(settings) {
  const { primary_color: primary, accent_color: accent, dark_color: background } = settings;
  const ink = inkOn(background);
  const dark = isDark(settings);
  // The strongest tint the stylesheet uses behind text (the highlighted package and the call-to-action band).
  const surfaces = [background, mix(background, primary, dark ? 0.22 : 0.12)];
  const [radius, radiusSmall] = CORNERS[settings.corners] ?? CORNERS.soft;
  return {
    '--primary': primary,
    '--accent': accent,
    '--dark': background,
    '--ink': ink,
    '--muted': asText(mix(background, ink, 0.62), surfaces, ink),
    '--on-primary': inkOn(primary),
    '--on-accent': inkOn(accent),
    '--primary-text': asText(primary, surfaces, ink),
    '--accent-text': asText(accent, surfaces, ink),
    '--error': asText('#ff8a8a', surfaces, ink),
    '--tint': dark ? '22%' : '12%',
    '--deep': dark ? mix(background, '#000000', 0.35) : mix(background, ink, 0.05),
    '--font': `"${settings.body_font}", "Hind Siliguri", sans-serif`,
    '--display': `"${settings.heading_font}", "Hind Siliguri", sans-serif`,
    '--radius': radius,
    '--radius-small': radiusSmall,
  };
}

/** `--a:b;--c:d`, for /theme.css and for the style attribute of the live preview. */
export const themeStyle = (settings) => Object.entries(themeVars(settings)).map(([name, value]) => `${name}:${value}`).join(';');

const fontFile = (name, letters, weight) => `/fonts/${name.toLowerCase().replaceAll(' ', '-')}-${letters}${weight ? `-${weight}` : ''}.woff2`;
const fontFace = (name, weight, file, letters) =>
  `@font-face{font-family:"${name}";font-weight:${weight};font-display:swap;src:url(${file}) format("woff2");unicode-range:${letters}}\n`;

/** The @font-face rules for the chosen fonts, or for all of them (admin and live preview). */
export function fontFaces(settings) {
  const names = settings ? new Set([settings.body_font, settings.heading_font, 'Hind Siliguri']) : Object.keys(WEIGHTS);
  let css = '';
  for (const name of names) {
    const own = WEIGHTS[name];
    if (!own) continue;
    for (const [letters, range] of Object.entries(LETTERS)) {
      if (Array.isArray(own)) for (const weight of own) css += fontFace(name, weight, fontFile(name, letters, weight), range);
      else if (letters !== 'bengali') css += fontFace(name, own, fontFile(name, letters), range);
    }
  }
  // Last, so that a price loads one small file for its sign and not the whole Bengali font.
  for (const weight of ['400', '700']) css += fontFace('Hind Siliguri', weight, `/fonts/taka-${weight}.woff2`, 'U+09F3');
  return css;
}

/** The files nearly every page needs, to load before the stylesheet asks for them. */
export function fontPreloads(settings) {
  const files = [settings.body_font, settings.heading_font].filter((name) => Object.hasOwn(WEIGHTS, name)).map((name) =>
    (Array.isArray(WEIGHTS[name]) ? fontFile(name, 'latin', '400') : fontFile(name, 'latin')));
  return [...new Set(files)];
}

/** The logo that suits the background; either one is used when only one is set. */
export const siteLogo = (settings, images, onDark = isDark(settings)) =>
  images.get(onDark ? settings.logo_light : settings.logo) ?? images.get(settings.logo) ?? images.get(settings.logo_light);
