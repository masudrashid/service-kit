# Design system and front-end guidelines

> This is the design target. What isn't built yet is in `ISSUES.md` and `ROADMAP.md`.

## Direction
**Dark, premium, high-energy**: a wet-gloss night-detailing studio, not a cheap discount car wash. The dark theme is the
default; a light preset must also look good, because other clients will pick it. Everything visual is driven by
design tokens that the admin Theme settings can override.

## What to borrow from arabwood.ae (inspiration, not a copy)
Observed on the homepage (text-level analysis; exact fonts/colours could not be extracted):
- **Section rhythm:** Hero → About teaser → "Why us" (4 features) → Services teaser → Featured projects →
  Stats row → Testimonials (3) → closing WhatsApp/quote CTA → 4-column footer. The car wash home should follow
  a similar narrative: Hero → Services → Why us → Packages → Before/After gallery → Stats → Testimonials → CTA/booking.
- **Two-line headlines with an accented second line** ("Crafted by Nature. *Perfected by Experts.*"),
  with a small eyebrow label above each section heading. → Our Hero/section headings get an `accent_line` field
  rendered in `--primary` (or italic in a light preset).
- **Numbered navigation** (Home 01 … Contact 08) in a full-screen overlay/drawer, with "Request a quote" and
  WhatsApp kept visible in the header. → Mobile menu as a numbered overlay.
- **Proof in the hero:** a location caption + a big stat ("20+ Years"). → Hero `stat` and `caption` fields.
- **Scroll-driven showcase** (their 3D cabinet "explode view"). → Our equivalent is the **before/after drag slider**
  and an optional scroll-scrubbed hero (e.g. a car image that goes from dusty to glossy on scroll). Keep it light.
- Count-up stats, filterable portfolio with lightbox, text links with arrows ("All services →"), floating WhatsApp.

Do **not** copy their copy, images, logo or exact layout.

## Tokens (CSS custom properties)
Target set. Today the CSS uses `--primary --accent --dark --ink …`, listed at the top of `public/css/site/base.css`. The theme
settings fill them through `src/core/theme.js`, which also picks text colours with enough contrast.
```
Colour   --c-primary --c-accent --c-bg --c-surface --c-surface-2 --c-text --c-muted --c-line --c-on-primary --c-on-accent
         Derive surfaces/lines from bg + text with color-mix() so ONE admin change re-themes everything:
         --c-surface: color-mix(in oklab, var(--c-bg) 92%, var(--c-text));
Type     --font-display --font-body; fluid scale --fs-xs … --fs-hero using clamp(); min body 15px, min UI text 12px
Space    --space-1 … --space-10 (4px base), --section-y: clamp(72px, 10vw, 128px)
Shape    --radius (0 / 6px / 16px from the "radius" setting), --shadow-glow (primary-tinted)
Motion   --ease-out: cubic-bezier(.2,.8,.2,1); --dur-1 150ms, --dur-2 300ms, --dur-3 600ms
```
No component may use a raw hex colour. Exceptions: WhatsApp green, shadows, and the photo viewer, which is always dark.

## Fonts
Fonts are WOFF2 files in `public/fonts/` (Latin, Latin extended, Bengali), never loaded from another company. `theme.js` writes
their `@font-face` rules into `/theme.css` and preloads the two chosen ones. Text in the hero must not be rewritten by
scripts: it delays the largest contentful paint.
Curated admin list (pairs): Space Grotesk/DM Sans (current), Sora/Inter, Clash-style grotesk alternatives under
an open licence (e.g. Unbounded/Manrope), Archivo/Archivo Narrow. Licence must be OFL or equivalent.

## "Flashy" toolkit (ranked by impact per KB)
1. Big full-bleed hero photography with gradient shade + glossy highlights (CSS only).
2. Scroll reveal (fade/slide-up, staggered) via **IntersectionObserver** + CSS classes, ~1 KB JS.
3. Count-up stats (IntersectionObserver), ~0.5 KB.
4. Before/after drag slider (`<input type="range">` + clip-path), ~1 KB, keyboard-accessible.
5. Hover micro-interactions: card lift, image zoom, glow border in `--c-primary`, magnetic CTA (optional).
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
WCAG 2.2 AA: contrast ≥ 4.5:1 for body text, visible `:focus-visible` ring in `--c-accent`, skip link, landmark
roles, real `<button>`s, `aria-expanded`/`aria-controls` on the menu, SVG icons with `aria-hidden` + text labels,
form labels and error messages linked with `aria-describedby`, minimum touch target 44px.

## Component inventory (front-end)
Header (transparent → solid on scroll, sticky optional) · Mobile overlay menu (numbered) · Buttons
(primary/ghost/dark/accent, icon-right arrow) · Eyebrow · Section head (eyebrow + 2-line heading + intro) ·
Service card · Price card (featured) · Stat · Feature tile · Testimonial card/carousel · Gallery grid + lightbox ·
Before/after slider · FAQ accordion · CTA band · Enquiry form · Location card + lazy map · Footer (4 columns) ·
WhatsApp float · Emergency call bar (vehicle vertical) · Toast messages (auto-dismiss).
