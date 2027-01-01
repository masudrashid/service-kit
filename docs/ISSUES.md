# Known issues

Reviewed against the Node.js app on 2026-12-29. IDs from the first review (Django version, 2026-12-22) are kept so older
commits still make sense; that review's full text is on the `django-stack` branch.
Priority: **P1** clear gap against the requirements · **P2** quality. No blockers are known.

## Open

| ID | Pri | Issue | Where |
|---|---|---|---|
| GAP-03 | P1 | The demo has only a homepage. The hero cannot play a video loop: only photos can be uploaded. | `src/core/blocks.js`, `sites/carwash/site.json` |
| GAP-05 | P1 | No sitemap, robots.txt, canonical link or structured data. The 500 error page is plain text. | `src/core/views/base.html`, `src/core/app.js` |
| ADM-01 | P1 | No page history. Saving a published page goes live at once and the previous version is lost. | `src/core/pages.js` |
| ADM-02 | P2 | One admin role: everyone who signs in can change everything. | `src/core/routes/admin.js` |
| BUG-09 | P2 | "(continued)" is still fixed in English in a PDF that splits a long package. | `src/vehicle_services/packages-pdf.js` |
| UX-01 | P2 | The website's "Thanks" message stays on screen until the next page load. | `public/js/site.js` |
| OPS-02 | P2 | Rate limits are kept in memory: they reset on restart and are not shared between processes. | `src/core/routes/` |
| TOOL-01 | P2 | No linter or Dockerfile. | repo root |

## Fixed
- **First run:** BUG-01, CODE-03. `npm run seed` works on a fresh copy and is safe to repeat.
- **Security:** SEC-01 to SEC-04. Production refuses a weak session secret; the enquiry form validates input and only redirects
  within the site; theme colours must be `#RRGGBB`.
- **Pages and blocks:** BUG-02, BUG-03, BUG-06, BUG-07, GAP-04. One template per block, usable on every page, unique ids.
- **Admin control:** BUG-04, BUG-05, GAP-02, A11Y-02. Wording, fonts, presets, light themes, tab icon and logo variants are
  settings; text colours are worked out from the theme so they stay readable.
- **Blocks:** part of GAP-03. FAQ, locations, numbers, features, steps, before/after, photo or video, hero layouts.
- **Enquiries:** BUG-08. Status, notes, filters and CSV export.
- **Menus:** GAP-01. Header and footer links are edited in the settings.
- **Production basics:** GAP-06. Compression, cache headers, SMTP email. Hosting itself is on the roadmap.
- **Backups:** OPS-01. `npm run backup` and `npm run restore`; scheduling them is part of setting up each server.
- **Look and speed:** UX-02 (motion), PERF-01 (photo sizes for phones), PERF-02 (own fonts), PERF-03 (hero image priority).
- **Accessibility:** A11Y-01. Skip link, focus styles, menu button, text of at least 12px, website language.
- **Code:** CODE-01, CODE-02, CODE-04 were about the Django code and no longer apply.
