# Architecture

One Express process serving server-rendered HTML, with its own small admin. One deployment per client business.

## Layers
| Folder | Holds | May use |
|---|---|---|
| `src/core/` | Anything a service business needs | core only |
| `src/vehicle_services/` | Services and packages blocks, their templates, packages PDF | core |
| `sites/<name>/` | One business: `site.json`, `images/`, sample PDF, and the private `.env`, `data/`, `backups/` | no code |

`src/site.js` picks the site (`--site`, else `SITE`, else `carwash`) and loads its `.env`.
`src/vertical.js` picks the business type and hands its `{ blocks, views, routes, wording }` to `createApp`.
A block entry also says how it appears elsewhere (icon, anchor, search entries, hero ticker), so core has no
special cases. `test/layers.test.js` checks this and runs core with a made-up gardening business.
CSS for all blocks is still in one file, `public/css/site.css`.

## Request flow
- `GET /<slug>` (`src/core/routes/public.js`): load the page row, render `src/core/views/page.html`, which includes
  `blocks/<type>.html` (from either layer's `views/`) for each block in the page body.
- `GET /theme.css`: the theme settings as CSS variables (`src/core/theme.js`). `GET /favicon.png`: the tab icon.
- `GET /search`: searches published pages (`src/core/search.js`); HTML, or JSON for the instant results.
- `GET /packages.pdf` and `/<slug>/packages.pdf`: price list built from the page's packages (`src/vehicle_services/packages-pdf.js`).
- `POST /enquiry`: same-origin check, honeypot, rate limit, validation, save, email, redirect back.
- `/admin/*` (`src/core/routes/admin.js`): session sign-in, CSRF token, dashboard, pages, settings, images, enquiries.
  `POST /admin/preview` renders unsaved edits for the live preview and never writes to the database.

## Data (`src/core/db.js`)
| Table | Holds |
|---|---|
| `settings` | One JSON document, shaped by `SETTINGS_GROUPS` in `src/core/settings.js` |
| `pages` | One row per page; `body` is a JSON list of `{type, value}` blocks; the homepage has slug `''` |
| `images` | Title and base file name; resized WebP files live in the site's `data/media/` |
| `enquiries`, `users`, `sessions` | As named |

## Schema-driven admin
The `blocks.js` files and `src/core/settings.js` describe fields. `public/js/admin.js` builds forms from that description and
posts JSON; the server keeps only known keys and validates them (`cleanFields`). A new field needs no admin code.
Content saved before a field existed gets that field's default when it is read (`withDefaults`), so adding a field needs no
migration. Renaming or restructuring one does.

## Limits
No page history, scheduled publishing, nested pages, user roles, image focal point or redirects.
Saving a published page changes the live site at once. Login and enquiry rate limits are in memory, so they are
per process: run one process, or move them to a shared store.

Open issues are in `ISSUES.md`.
