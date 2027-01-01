// Turns the theme settings into CSS variables. The admin picks a background and two brand colours;
// every text colour is worked out from them, so any choice stays readable (WCAG AA, 4.5:1).
// Surfaces and lines are mixed from these variables in public/css/site.css.

// Google Fonts names and the weights each font really has.
const WEIGHTS = {
  'DM Sans': '400;500;600;700;800',
  'Space Grotesk': '400;500;600;700',
  Inter: '400;500;600;700;800',
  Manrope: '400;500;600;700;800',
  Sora: '400;500;600;700;800',
  Archivo: '400;500;600;700;800',
  Unbounded: '400;500;600;700;800',
  'Playfair Display': '400;500;600;700;800',
  'Hind Siliguri': '400;500;600;700', // also covers Bengali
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
  // The strongest tint site.css uses behind text (the highlighted package and the call-to-action band).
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

export function fontsUrl(settings) {
  const names = [...new Set([settings.body_font, settings.heading_font])].filter((name) => Object.hasOwn(WEIGHTS, name));
  const families = names.map((name) => `family=${name.replaceAll(' ', '+')}:wght@${WEIGHTS[name]}`);
  return `https://fonts.googleapis.com/css2?${families.join('&')}&display=swap`;
}

/** The logo that suits the background; either one is used when only one is set. */
export const siteLogo = (settings, images, onDark = isDark(settings)) =>
  images.get(onDark ? settings.logo_light : settings.logo) ?? images.get(settings.logo) ?? images.get(settings.logo_light);
