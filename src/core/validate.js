export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
export const WHATSAPP_NUMBER = /^[1-9][0-9]{7,14}$/;
export const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

/** Links an admin may enter. Blocks `javascript:`, `data:` and protocol-relative URLs. */
export function isSafeUrl(value) {
  return /^(#|\/(?![/\\])|https?:\/\/|mailto:|tel:)/i.test(value) && !/[\s<>"]/.test(value);
}
