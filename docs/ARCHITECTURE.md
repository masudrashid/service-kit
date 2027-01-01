# Architecture

One Express process serving server-rendered HTML, with its own small admin. One deployment per client business.

## Layers
| Folder | Holds | May use |
|---|---|---|
| `src/core/` | Anything a service business needs | core only |
| `src/vehicle_services/` | Services, packages and extras blocks, their templates, packages PDF | core |
| `sites/<name>/` | One business: `site.json`, `images/`, sample PDF, and the private `.env`, `data/`, `backups/` | no code |

`src/site.js` picks the site (`--site`, else `SITE`, else `carwash`) and loads its `.env`.
`src/vertical.js` picks the business type and hands its `{ blocks, views, styles, routes, wording }` to `createApp`.
A block entry also says how it appears elsewhere (icon, anchor, search entries, hero ticker), so core has no
special cases. `test/layers.test.js` checks this and runs core with a made-up gardening business.
The website's CSS is in `public/css/site/` (core) and `src/vehicle_services/styles.css`. `src/core/styles.js` joins the files,
in a fixed order, into the one file browsers load: `/css/site.css`. There is no build step.

## Request flow
- `GET /<slug>` (`src/core/routes/public.js`): load the page row, render `src/core/views/page.html`, which includes
  `blocks/<type>.html` (from either layer's `views/`) for each block in the page body.
- `GET /theme.css`: the theme settings as CSS variables and the chosen fonts (`src/core/theme.js`). `GET /favicon.png`: the tab icon.
- `GET /sitemap.xml`, `/robots.txt`, canonical links and structured data: `src/core/seo.js`. They use `SITE_URL`, or the address of the request.
- Errors: `views/error.html`, with the menu; plain text if even that cannot be drawn.
- `GET /search`: searches published pages (`src/core/search.js`); HTML, or JSON for the instant results.
- `GET /packages.pdf` and `/<slug>/packages.pdf`: price list built from the page's packages (`src/vehicle_services/packages-pdf.js`).
- `POST /enquiry`: same-origin check, honeypot, rate limit, validation, save, email, redirect back.
- `/admin/*` (`src/core/routes/admin.js`): session sign-in, CSRF token, dashboard, pages, shared content, settings, images, enquiries.
  `POST /admin/preview` renders unsaved edits for the live preview and never writes to the database.

## One page or several (`src/core/layout.js`)
`siteLayout()` lists the pages hidden by the "One page" setting and rewrites every `url` field that points at one, in settings, sections
and shared items. Hidden addresses redirect (302) to their section: the card that links to the page, else the section with the page's
name, else the first section type both pages have. Anything that renders public links must use the settings it returns.

## What the third site taught us
The mobile mechanic (urgent call-outs) needed these code changes; everything else was content:
- a call bar on every page and a call button in the hero (settings and hero field, off by default)
- the "Areas we cover" section
- the one-page layout, with service pages kept for search engines

## Data (`src/core/db.js`)
| Table | Holds |
|---|---|
| `settings` | One JSON document, shaped by `SETTINGS_GROUPS` in `src/core/settings.js` |
| `pages` | One row per page; `own_page` keeps it in the one-page layout; `body` is a JSON list of `{type, value}` blocks; the homepage has slug `''` |
| `items` | Shared content: one row per service, package, extra, testimonial, FAQ or location, as JSON, with its order and visibility |
| `images` | Title and base file name; resized WebP files live in the site's `data/media/` |
| `enquiries`, `users`, `sessions` | As named |

## Shared content (`src/core/content.js`)
Services, packages, extras, testimonials, FAQs and locations are entered once under **Content** and shown by any page.
- A **collection** describes one kind of item. Blocks use it with `items('<field>', COLLECTION)` in their fields; the admin
  then has a list for it without more code.
- In a page body the field holds only `{ show: 'all' | 'chosen', ids }`. `resolveBody()` in `blocks.js` replaces it with the
  visible items, so templates, `search`, `ticker` and the PDF work with plain lists. Anything that renders a page needs it.
- Sections with nothing to show are left out. Saving a list is live at once on every page; there is no preview for it.
- Migration 3 moved the lists that used to be inside pages. Equal items on several pages became one.

## Schema-driven admin
The `blocks.js` files and `src/core/settings.js` describe fields. `public/js/admin.js` builds forms from that description and
posts JSON; the server keeps only known keys and validates them (`cleanFields`). A new field needs no admin code.
Content saved before a field existed gets that field's default when it is read (`withDefaults`), so adding a field needs no
migration. Renaming or restructuring one does.

## Lively sections
`public/js/site.js` adds the movement; without it every section still shows its content. Numbers count up once, and not with
reduced motion, motion "off" or in the preview. The before/after slider is a range input. A video is a link until it is
played: `videoEmbed()` accepts only YouTube and Vimeo, and the CSP in `app.js` allows only those two players.

## Limits
No page history, scheduled publishing, nested pages, user roles, image focal point or custom redirects.
Saving a published page changes the live site at once. Login and enquiry rate limits are in memory, so they are
per process: run one process, or move them to a shared store.

Open issues are in `ISSUES.md`.
