# Architecture (current → target)

## Principles
1. **Three layers.** Core platform (any service business) → vertical template (vehicle services) →
   site configuration (one business: brand, content, theme). Code lives in layers 1–2; layer 3 is **data**
   (DB content + a seed/fixture + a theme preset), not code.
2. **Admins compose, developers build blocks.** Every visual section is a StreamField block with its own
   template, fields and sensible defaults. No raw HTML/CSS/JS fields.
3. **Structured, reusable content lives in snippets.** Services, packages, testimonials, locations and FAQs
   are snippets (edited once, shown in many blocks/pages). Blocks reference them, either "all" or a hand-picked list.
4. **Server-rendered, cache-friendly, progressive enhancement.** HTML works without JS; JS only adds motion and interactivity.
5. **Per-site settings** (`BaseSiteSetting`) for everything business-specific, so one deployment *can* host several sites.

## Target app layout
```
config/                      settings (base/dev/prod/test), urls, wsgi/asgi
core/                        LAYER 1 — reusable for any service business
  models/settings.py         ThemeSettings, BrandSettings, ContactSettings, SEOSettings, NavigationSettings
  models/snippets.py         Testimonial, FAQ, (Menu if not in settings)
  blocks/                    one module per block family; each block has Meta.template
    layout.py                Hero, TextMedia, CTA, Stats, Features, LogoStrip, Spacer
    media.py                 Gallery, BeforeAfter, Video
    social.py                Testimonials, FAQ
    forms.py                 EnquiryFormBlock
    registry.py              BASE_BLOCKS: the shared list composed by page types
  pages.py                   BasePage (SEO/OG mixin), FlexiblePage, LegalPage, BlogIndex/BlogPost (later)
  forms.py, views.py         Enquiry form handling (validation, honeypot, rate limit, notify)
  enquiries/                 Enquiry model + ModelViewSet (status, filters, CSV export)
  templatetags/core_tags.py  whatsapp_url, phone_link, menu, theme_css, json_ld
  templates/core/            base.html, partials/, blocks/, pages/, 404.html, 500.html
  static/core/               css/ (tokens.css, base.css, components/*.css), js/ (modules), fonts/
vehicle_services/            LAYER 2 — vehicle vertical
  models.py                  Service, ServiceCategory, Package(+features, add-ons), Location(hours, map),
                             VehicleType (sedan/SUV/bike…, optional price matrix)
  blocks.py                  ServicesGrid, PricingTable, PackageCompare, LocationsBlock,
                             EmergencyBar (call-now), CoverageArea, ProcessSteps
  pages.py                   ServiceIndexPage, ServiceDetailPage, PricingPage, LocationPage
  templates/vehicle_services/
sites/carwash/               LAYER 3 — data only
  fixtures/ or seed command  demo pages, snippets, settings, images
  theme_preset.json          colours/fonts/radius for "ShineWorks"
```
Migration path: the existing `home` app becomes `core`. Since there is no production data yet, the
simplest route is to reset migrations rather than migrate data. Confirm with the user before
deleting `db.sqlite3`.

## Page tree (car wash reference)
```
Root
└── HomePage (FlexiblePage w/ hero)        "/"
    ├── About (FlexiblePage)
    ├── Services (ServiceIndexPage)  → ServiceDetailPage × n (or rendered from Service snippets via routable URLs)
    ├── Pricing (PricingPage)
    ├── Gallery (FlexiblePage w/ Gallery + BeforeAfter)
    ├── Locations (LocationPage)
    ├── Contact (FlexiblePage w/ EnquiryFormBlock + map)
    ├── FAQ (FlexiblePage w/ FAQ block)
    └── Privacy / Terms (LegalPage)
```
Use `subpage_types`/`parent_page_types` to keep the tree sane, but leave `FlexiblePage` allowed nearly everywhere
so admins can "add new pages" freely.

## Settings models (admin → Settings)
| Setting | Fields |
|---|---|
| **Brand** | business name, tagline, logo (light/dark variants), favicon, OG default image |
| **Theme** | preset (dropdown) + overrides: primary, accent, background, surface, text (validated hex, colour widget); heading font / body font (curated list of self-hosted fonts); radius (sharp/soft/round); button style; mode (dark/light); motion level (off/subtle/full) |
| **Contact** | phone(s), WhatsApp number + default message, email, address, map embed URL/coords, opening hours, social links (repeatable: platform + URL) |
| **Navigation** | header menu (orderable items: page or URL, label, optional children, CTA flag), header CTA button, footer columns (heading + links), sticky header on/off, emergency call bar on/off |
| **SEO** | default meta description, title suffix, analytics ID, Google Search Console verification, JSON-LD business type (`AutoWash`, `AutoRepair`, …) |
| **Features** | toggles: WhatsApp float, booking form, blog, emergency bar, language switcher |

Theme → CSS: render one `<style>:root{--…}</style>` in `<head>` from a template tag that **only** outputs
validated values. Cache the rendered string per site (invalidate on settings save).

## Block catalogue (target)
Every block: `Meta.template`, `Meta.icon`, a `preview_value` (Wagtail ≥6 block previews) and optional
`anchor_id` + `theme_variant` (default / inverted / accent background) fields, so admins can vary rhythm without CSS.

| Block | Notes |
|---|---|
| Hero | variants: full-bleed image, video loop (muted, poster, ≤2 MB), split; eyebrow, 2-line headline with accent line, CTAs (repeatable), proof badges (repeatable), optional stat |
| ServicesGrid | source: all / category / chosen Service snippets; card style; show price; WhatsApp CTA |
| PricingTable / PackageCompare | from Package snippets; featured flag; add-ons; vehicle-type tabs |
| Stats | repeatable number + suffix + label; count-up animation |
| Features / WhyUs | icon (curated SVG set) + title + text |
| ProcessSteps | numbered "how it works" (book → drop off → shine) |
| Gallery | images with alt/captions, categories for filtering, lightbox |
| BeforeAfter | two images + drag slider |
| Testimonials | from snippets; carousel or grid; rating |
| FAQ | from snippets or inline; `<details>` accordion + FAQPage JSON-LD |
| CTA band | headline, text, buttons, background image |
| TextMedia | rich text + image, left/right |
| EnquiryForm | services dropdown from snippets, preferred date/time, vehicle type |
| Locations / Map | from Location snippets; lazy map (click-to-load iframe) |
| EmergencyBar | vehicle-vertical; "Call now / 24/7" sticky bar (mobile-mechanic/towing archetype) |

## Enquiries / booking
`Enquiry` model: name, phone, email, service (FK, nullable) + free text, vehicle type, preferred date/time,
message, source page, status (`new/contacted/booked/done/spam`), internal notes, created_at, ip_hash.
Flow: validated form → save → email notification (and optional webhook) → success message → optional
"continue on WhatsApp" prefilled link. Admin: `ModelViewSet` list with filters, search, CSV export, status edit only.
Decided scope: enquiry form + WhatsApp only. Real slot-based scheduling is a later optional module
(`booking/`); don't build it unless the user asks.

## Caching and performance architecture
- Template fragment caching of header/footer/menu keyed by site + settings version; `wagtail-cache` or a
  CDN in front for anonymous pages. The CSRF token in the form means either a per-page cache bypass, or loading
  the form's CSRF via a tiny endpoint, or Wagtail's `{% wagtailcache %}` approach. Decide when adding page caching.
- Images: Wagtail renditions in AVIF/WebP via `{% picture %}` / `{% srcset_image %}`; set
  `WAGTAILIMAGES_FORMAT_CONVERSIONS`; pre-generate renditions on upload if needed.
- Static: WhiteNoise with compressed manifest storage (or S3 + CloudFront); media on S3 via `django-storages`.

## Testing strategy
- `pytest` + `pytest-django` + `wagtail.test.utils` (`WagtailPageTestCase`, `assertPageIsRenderable`, `assertCanCreateAt`).
- Smoke test: seed command runs on an empty DB, and every seeded page returns 200.
- Block tests: each block renders with its `preview_value` and with empty optional fields.
- Form tests: validation, honeypot, open-redirect guard, notification sent.
- Settings tests: invalid colour is rejected; theme CSS contains only validated values.
- Optional: Playwright + Lighthouse CI for perf budgets (see DESIGN.md).
