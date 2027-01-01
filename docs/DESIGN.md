# Design system and front-end guidelines

> This is the design target. What isn't built yet is in `ISSUES.md` and `ROADMAP.md`.

## Direction
**Dark, premium, high-energy**: a wet-gloss night-detailing studio, not a cheap discount car wash. The dark theme is the
default; a light preset must also look good, because other clients will pick it. Everything visual is driven by
design tokens that the admin Theme settings can override.

## What to borrow from arabwood.ae (inspiration, not a copy)
Borrow the ideas below; do **not** copy their text, images, logo or exact layout.
- **Section rhythm:** hero, about, why us, services, work, numbers, testimonials, closing call to action, four-column footer.
- **Two-line headlines** with an accented second line and a small label above. Here the second sentence of a title is accented automatically.
- **Numbered full-screen menu** on phones, with the quote button and WhatsApp always visible.
- **Proof in the hero:** a few big numbers below the buttons.
- **Scroll-driven showcase:** our version is the **before/after slider**. A scroll-scrubbed hero (dusty to glossy car) is optional; keep it light.
- Numbers that count up, a gallery with a photo viewer, text links with arrows, a floating WhatsApp button.

## Tokens (CSS variables)
The full list is at the top of `public/css/site/base.css`: `--primary --accent --dark --ink --muted --panel --line --font --display --radius ...`.
The theme settings fill them through `src/core/theme.js`, which also picks text colours with enough contrast. Surfaces and lines are mixed from
the main colours, so **one change in the admin re-themes everything**. Text sizes use `clamp()`; text is never below 12px.

No component may use a raw hex colour. Exceptions: WhatsApp green, shadows, and the photo viewer, which is always dark.

## Fonts
Fonts are WOFF2 files in `public/fonts/` (Latin, Latin extended, Bengali), never loaded from another company. `theme.js` writes
their `@font-face` rules into `/theme.css` and preloads the two chosen ones. Text in the hero must not be rewritten by
scripts: it delays the largest contentful paint.
The admin offers a curated list (`WEIGHTS` in `theme.js`). Licences must be OFL or equivalent.

## "Flashy" toolkit (ranked by impact per KB)
1. Big full-bleed hero photography with gradient shade + glossy highlights (CSS only).
2. Scroll reveal (fade/slide-up, staggered) via **IntersectionObserver** + CSS classes, ~1 KB JS.
3. Count-up stats (IntersectionObserver), ~0.5 KB.
4. Before/after drag slider (`<input type="range">` + clip-path), ~1 KB, keyboard-accessible.
5. Hover micro-interactions: card lift, image zoom, glow border in `--primary`, magnetic CTA (optional).
6. Animated gradient/"water sheen" sweep across headings or buttons (CSS keyframes).
7. Marquee/ticker of services or brands (CSS only).
8. Optional hero video loop: muted, `playsinline`, poster image, ≤2 MB, disabled on `Save-Data`/reduced motion.
9. GSAP/ScrollTrigger **only** if a specific scroll-scrubbed effect needs it; load it lazily on pages that use it.

Always: wrap motion in `@media (prefers-reduced-motion: no-preference)`; honour the admin "motion level" setting
via a `data-motion` attribute on `<html>`.

## Performance budget (mobile, mid-tier device, 4G)
| Metric | Budget |
|---|---|
| LCP | < 2.0 s |
| CLS | < 0.05 (explicit width/height on all images) |
| INP | < 200 ms |
| CSS | < 30 KB gzipped, one file (inline critical CSS later if needed) |
| JS | < 15 KB gzipped without GSAP; all `defer`/module |
| Hero image | AVIF/WebP, ≤ 180 KB at 1280w, `fetchpriority="high"`, never lazy |
| Fonts | ≤ 2 families, ≤ 4 files |
| Lighthouse | ≥ 90 performance, ≥ 95 accessibility/SEO/best practices |

## Images
- `src/core/images.js` converts every upload to WebP in fixed sizes (`VARIANTS`); templates use `imageUrl(image, 'card')`.
  Phones get `hero-phone` and `medium`. To add a size, also list it in `REBUILDABLE`: older photos and backups lack it,
  and the app makes it from `full` when it starts.
- The photo's description in the admin is its alt text; decorative images get `alt=""`.
- Crops centre on the most detailed area automatically; the lightbox loads the larger `full` size.
- Give admins guidance through a field's `help` text in `src/core/blocks.js`.

## Accessibility baseline
WCAG 2.2 AA: contrast ≥ 4.5:1 for body text, visible `:focus-visible` ring in `--accent`, skip link, landmark
roles, real `<button>`s, `aria-expanded`/`aria-controls` on the menu, SVG icons with `aria-hidden` + text labels,
form labels and error messages linked with `aria-describedby`, minimum touch target 44px.
