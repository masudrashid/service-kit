export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
export const WHATSAPP_NUMBER = /^[1-9][0-9]{7,14}$/;
export const SCHEMA_TYPE = /^[A-Z][A-Za-z]{2,40}$/;
export const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

/** The player address for a YouTube or Vimeo link, or '' for anything else. app.js allows only these two players. */
export function videoEmbed(value) {
  if (!URL.canParse(value)) return '';
  const { protocol, hostname, pathname, searchParams } = new URL(value);
  if (protocol !== 'https:') return '';
  const host = hostname.replace(/^(www|m)\./, '');
  const [first, second] = pathname.split('/').filter(Boolean);
  if (host === 'youtu.be' || host === 'youtube.com') {
    const id = host === 'youtu.be' ? first : first === 'watch' ? searchParams.get('v') : ['shorts', 'embed', 'live'].includes(first) && second;
    return /^[\w-]{11}$/.test(id || '') ? `https://www.youtube-nocookie.com/embed/${id}` : '';
  }
  if (host === 'vimeo.com' && /^\d+$/.test(first)) {
    return `https://player.vimeo.com/video/${first}${/^\w+$/.test(second ?? '') ? `?h=${second}` : ''}`; // unlisted videos have a second part
  }
  return '';
}

/** Links an admin may enter. Blocks `javascript:`, `data:` and protocol-relative URLs. */
export function isSafeUrl(value) {
  return /^(#|\/(?![/\\])|https?:\/\/|mailto:|tel:)/i.test(value) && !/[\s<>"]/.test(value);
}
