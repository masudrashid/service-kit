# Known issues (review of the ChatGPT-generated starter, 2026-12-22)

> **Note:** written for the earlier Django/Wagtail version. Goals still apply; file, framework and command references do not.
> See `ARCHITECTURE.md` for the current Node.js app.

How these were found: a read of every source file, `manage.py check`, `check --deploy` with prod settings,
`makemigrations --check` (no drift), and runtime probes with the Django test client against a **copy** of
`db.sqlite3`. "Verified" means reproduced at runtime.

Severity: **P0** blocks use or is a security hole · **P1** wrong behaviour / clear gap vs requirements · **P2** quality.
Mark items `✅ fixed (…)` when done; don't delete them.

**Phase 1 notes (2026-12-22):** the user's local `db.sqlite3` also had a corrupted page tree (root `numchild`=4, actual 1),
left by earlier failed `seed_demo` runs that had no transaction. The new `seed_demo` repairs it automatically.
Wagtail was upgraded 6.4 → 7.4 LTS (6.4 had no security support left). BUG-05 is partly done: the hero `secondary_label` is now rendered.

**Demo 1 polish (branch `demo-1`)** partly fixed BUG-04, BUG-05, PERF-01, PERF-03 and A11Y-01, as follows:
- Real demo photos.
- Lazy images with width/height and WebP renditions; the hero uses `fetchpriority`.
- Gallery lightbox.
- Sticky header.
- Brand letter, title and meta description come from settings; the social links render; the hero counter and proof badges are gone.
- SVG WhatsApp icon; image titles are used as alt text; minimum font sizes were raised.

## P0 — blockers

| ID | Issue | Where | Fix |
|---|---|---|---|
| BUG-01 ✅ fixed (Phase 1) | **`seed_demo` crashes on a fresh install** (verified): `ValidationError: slug 'home' already in use`. Wagtail's initial migration creates a "Welcome to your new Wagtail site!" page with slug `home` under root. So the README quick-start never produces the demo site, and the user's current DB still serves the 211-byte Welcome page. | `home/management/commands/seed_demo.py:11-55` | Make the seed idempotent: add HomePage under root with a unique slug (or move the Welcome page's children and delete it, refreshing `root` afterwards — treebeard's cached `numchild` breaks `add_child` otherwise), point the default `Site` at it, and also seed `BusinessSettings` (WhatsApp, phone) and demo images. |
| SEC-01 ✅ fixed (Phase 1) | **Production would run with DEBUG=True.** `wsgi.py`/`asgi.py`/`manage.py` default to `config.settings.dev`. | `config/wsgi.py:3`, `config/asgi.py:3` | Default wsgi/asgi to `config.settings.prod`, or require the env var explicitly. |
| SEC-02 ✅ fixed (Phase 1) | **Open redirect + unvalidated input** in the enquiry view (verified): an empty POST is saved (`name=''`, `phone=''`), then redirects to any `Referer`, e.g. `https://evil.example.com/phish#contact`. | `home/views.py:7-17` | Use a Django `Form`/`ModelForm` with validation; redirect only when `url_has_allowed_host_and_scheme()` passes; add a honeypot field and rate limiting; show errors inline. |
| SEC-03 ✅ fixed (Phase 1) | `SECRET_KEY` silently falls back to `"dev-only-change-me"`; prod lacks HSTS/SSL redirect (`check --deploy`: W004, W008, W009). | `config/settings/base.py:8`, `prod.py` | In prod, raise if `SECRET_KEY` is unset; set `SECURE_SSL_REDIRECT`, `SECURE_HSTS_SECONDS` (start small), `ALLOWED_HOSTS`/`CSRF_TRUSTED_ORIGINS` from env. |
| SEC-04 ✅ fixed (Phase 1) | Theme colours are free-text `CharField`s injected into an inline `<style>`. An editor can write arbitrary CSS (e.g. `red;} body{display:none`). | `home/models.py:146-148`, `templates/base.html:14-20` | Hex `RegexValidator` + a colour-picker widget (`<input type="color">`). |

## P1 — bugs and requirement gaps

| ID | Issue | Where | Fix |
|---|---|---|---|
| BUG-02 ✅ fixed (Phase 1) | Duplicate `id="contact"` on the homepage (verified: 2). Footer and contact section both claim it. | `base.html:45`, `home_page.html:48` | Remove the id from the footer; give the footer contact block its own id. |
| BUG-03 ✅ fixed (Phase 1) | Custom per-service WhatsApp message gets mangled (verified): `"CUSTOM MSG"` renders as `"CUSTOM MSGExterior wash. Could you please share…"`. The filter chain `default` → `add` → `add` runs left to right. | `home_page.html:27` | Build the message in a template tag or `{% if service.whatsapp_message %}…{% else %}…{% endif %}`. Better: a `whatsapp_url` template tag used everywhere. |
| BUG-04 | Hardcoded content admins can't change: hero proof badges, hero counter `01 / 04`, "KIND WORDS", "YOUR NEXT DRIVE STARTS HERE", contact section copy, meta description ("…with ShineWorks"), `<title>` suffix "ShineWorks Car Care", `SHINEWORKS /` breadcrumb, logo letter `S`, nav and footer links. | `base.html`, `home_page.html`, `standard_page.html` | Move into block fields / settings / menu snippet. |
| BUG-05 | Unused/unrendered fields: `HeroBlock.secondary_label` (label hardcoded "WhatsApp us"), `instagram_url`, `facebook_url`, `HomePage.intro`, Wagtail `seo_title`/`search_description`. Logo not used in the footer. | models + templates | Render them or remove them. |
| BUG-06 ✅ fixed (Phase 1) | Enquiry endpoint is `/enquiry/enquiry/` (prefix included twice). | `config/urls.py:13`, `home/urls.py:3` | Use `path("", …)` in `home/urls.py`. |
| BUG-07 | `StandardPage` renders a reduced copy of the blocks (services lose image/price/WhatsApp; gallery loses header and links). Block HTML is duplicated across templates. | `templates/home/standard_page.html` | Per-block templates + `{% include_block %}`; one shared block list. |
| BUG-08 | Enquiry admin: registered as an editable snippet (admins can create/edit customer submissions); `list_display`/`search_fields` on the model are ignored by Wagtail 6 (they belong on a `SnippetViewSet`); shows in both "Snippets" and a custom "Enquiries" menu. No status (new/contacted/booked), no email notification, no CSV export. | `home/models.py:168-184`, `home/wagtail_hooks.py` | Use a `ModelViewSet`/`SnippetViewSet` with read-only form, `list_filter`, `list_export`, a status field, and an email notification on create. |
| GAP-01 | **No menu management.** Header/footer nav is hardcoded anchor links. Requirement: admins manage menus. | `base.html:34-36, 49` | Navigation setting/snippet with orderable items (page link or URL, label, children). |
| GAP-02 | **Theming is only 3 colours.** No fonts, favicon, light/dark mode, radius, button style or presets. Many colours are hardcoded hex values in CSS (`#111c2a`, `#0e1724`, `#061019`…), so changing `--dark` leaves panels mismatched. | `static/css/site.css` | Derive all surfaces from tokens (`color-mix()`); add a ThemeSettings model; see `DESIGN.md`. |
| GAP-03 | Only 2 page types and 7 blocks. Missing: About, Services index/detail, Pricing, Gallery (filterable, before/after), Locations (hours/map), Contact/Booking, FAQ, Blog, legal pages; blocks for stats, features/why-us, before/after slider, FAQ, logos, map, booking form, video. | `home/models.py` | See ARCHITECTURE.md block catalogue. |
| GAP-04 | Contact form is hardwired into the homepage template (can't be moved, removed or put on other pages). | `home_page.html:48-59` | Make it a `BookingFormBlock`. |
| GAP-05 | No custom 404/500 templates (verified: default 404). No sitemap, robots.txt, Open Graph tags or LocalBusiness/AutoWash JSON-LD. | — | `wagtail.contrib.sitemaps`, templates, SEO partial. |
| GAP-06 | Production static/media not configured: no WhiteNoise/`STORAGES`, no S3, no email backend, no logging, no caching. | settings | See ROADMAP Phase 6. |

## P2 — quality

| ID | Issue |
|---|---|
| PERF-01 | No `loading="lazy"`, `width`/`height`, `srcset` or WebP/AVIF renditions (verified: 0 lazy images). The gallery "View" link opens the same 800×650 crop instead of a larger image or lightbox. |
| PERF-02 | Google Fonts loaded render-blocking from a third party. Self-host 2 WOFF2 files with `font-display: swap` and preload the display font. |
| PERF-03 | Hero image has no `fetchpriority="high"`/preload; header is `position:absolute` (not sticky), which is fine for perf but loses the CTA on scroll. |
| A11Y-01 | Font sizes of 9–11px in many components; menu toggle lacks `aria-controls`; emoji/glyph icons (`☰ ◉ ✦ ↗`) instead of SVGs with labels; gallery and hero images have empty or generic alt text; no skip link; no visible `:focus-visible` styles. |
| A11Y-02 | Contrast: `--muted #9aa5b5` on panels is OK, but `#657183` at 10px in the footer fails WCAG AA. |
| CODE-01 ✅ fixed (Phase 1) | Unused imports in `home/models.py` (`forms`, `slugify`, `ParentalManyToManyField`, `InlinePanel`, `Image`). Everything lives in a single app named `home`. |
| CODE-02 ✅ fixed (Phase 1) | `DEBUG` read from `.env` in `base.py`, then overridden in `dev.py`/`prod.py`, which is confusing. `WAGTAILADMIN_BASE_URL` is hardcoded to localhost. |
| CODE-03 ✅ fixed (Phase 1) | README tells users to run `makemigrations home` although the migration is committed. Remove it, so fresh installs don't create divergent migrations. |
| CODE-04 ✅ fixed (Phase 1) | `requirements.txt` pins `wagtail<7.0`; Wagtail 7.x is the current LTS line. No lock file, no dev requirements (ruff, pytest). |
| TOOL-01 ◐ partly fixed (Phase 0: git, ruff, pytest, CI, .editorconfig; Dockerfile still to do) | No git repo, tests, linter, formatter, CI, Dockerfile or `.editorconfig`. |
| UX-01 ✅ fixed (Phase 1) | Messages redirect appends `#contact` blindly (double fragment if the referer already has one); the success toast never auto-dismisses. |
| UX-02 | No motion at all, so the "flashy" requirement isn't met yet: no scroll reveals, counters, before/after slider or hero animation. |

## What is already good (keep)
- Django 5.2 LTS + Wagtail is the right fit for "admins edit everything, safely" with built-in preview, revisions, workflow, image library and permissions.
- StreamField page-builder approach, `BaseSiteSetting` for per-site business config (multi-site-ready).
- No frontend build step; small CSS (~13 KB) and JS (<1 KB).
- Dark, high-contrast visual direction with CSS variables already in place.
- WhatsApp-first contact flow, which suits the market.
- Settings split (base/dev/prod), `.env` config, Postgres switch.
