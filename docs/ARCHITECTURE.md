# Architecture

One Express process serving server-rendered HTML, with its own small admin. One deployment per client business.

## Request flow
- `GET /<slug>` (`src/routes/public.js`): load the page row, render `views/page.html`, which includes
  `views/blocks/<type>.html` for each block in the page body.
- `GET /theme.css`: the three theme colours as CSS variables.
- `GET /search`: searches published pages (`src/search.js`); HTML, or JSON for the instant results.
- `GET /packages.pdf` and `/<slug>/packages.pdf`: price list built from the page's packages (`src/packages-pdf.js`).
- `POST /enquiry`: same-origin check, honeypot, rate limit, validation, save, email, redirect back.
- `/admin/*` (`src/routes/admin.js`): session sign-in, CSRF token, dashboard, pages, settings, images, enquiries.
  `POST /admin/preview` renders unsaved edits for the live preview and never writes to the database.

## Data (`src/db.js`)
| Table | Holds |
|---|---|
| `settings` | One JSON document, shaped by `SETTINGS_GROUPS` in `src/settings.js` |
| `pages` | One row per page; `body` is a JSON list of `{type, value}` blocks; the homepage has slug `''` |
| `images` | Title and base file name; resized WebP files live in `data/media/` |
| `enquiries`, `users`, `sessions` | As named |

## Schema-driven admin
`src/blocks.js` and `src/settings.js` describe fields. `public/js/admin.js` builds forms from that description and
posts JSON; the server keeps only known keys and validates them (`cleanFields`). A new field needs no admin code.

## Limits
No page history, scheduled publishing, nested pages, user roles, image focal point or redirects.
Saving a published page changes the live site at once. Login and enquiry rate limits are in memory, so they are
per process: run one process, or move them to a shared store.

Open issues are in `ISSUES.md`.
