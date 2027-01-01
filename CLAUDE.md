# CLAUDE.md — ServiceKit: Vehicle Services Website Template (Car Wash reference build)

Setup and layout are in `README.md`. Deeper context: `docs/PROJECT_CONTEXT.md` (goal, decisions),
`docs/ARCHITECTURE.md` (how the app is put together), `docs/DESIGN.md` (design target), `docs/ISSUES.md` (open issues by
ID; update it when you fix one), `docs/ROADMAP.md` (what comes next). For people who run a site:
`docs/ADMIN_GUIDE.md` (client), `docs/HOSTING.md`. Update them when the admin or the setup changes.

## Stack
Node.js 24+ (ES modules), Express 5, Nunjucks, SQLite via `node:sqlite`, plain CSS and vanilla JS.
**No build step and no TypeScript** unless the user decides otherwise. The earlier Django version is kept on the
`django-stack` branch.

## Commands
```
npm run dev      npm test      npm run seed      npm run create-admin -- <user> <password>
npm run backup   npm run restore -- latest   (docs/BACKUPS.md)
npm run create-site -- <name> --preset mobile-mechanic
Add `-- --site <name>` to work on another site than carwash.
```

## Rules
- **Admins edit content, not code.** No raw-HTML fields; never let admins inject CSS/JS. Colours are validated
  as `#RRGGBB`, links with `isSafeUrl`.
- **Escaping:** Nunjucks autoescapes. Do not use `| safe`; `richText` and `accentHeadline` escape before adding tags.
  In `public/js/admin.js` use `textContent`/`value`, never `innerHTML`.
- **No hardcoded business content or visible wording in templates.** Use settings (`wording()` in `settings.js`) or block fields.
- **No fixed colours in the website's CSS** (`public/css/site/`, `src/vehicle_services/styles.css`). Use the variables in `base.css`; `src/core/theme.js` keeps text readable on any theme.
- **One block = one entry in `blocks.js` + one template**, in `src/core/` or `src/vehicle_services/`. Every block works on every page.
- **Shared lists** (services, FAQs, ...) are collections used through `items(...)` fields (`src/core/content.js`), never lists
  inside a block. A `list` field is only for points that belong to one section, such as steps. Render page bodies only after `resolveBody()`.
- **Layers:** `src/core/` never imports from or mentions vehicle services; demo content lives only in `sites/`.
- **Every admin POST** goes through the CSRF and sign-in checks in `src/core/routes/admin.js`.
- **Schema changes** are new entries in `MIGRATIONS` (`src/core/db.js`); never edit a shipped one.
- Load nothing from other companies (fonts, scripts, styles); a video only after the visitor presses play.
- CSP blocks inline scripts and styles (except `style="--d:n"` attributes). Put code in `public/`.
- Below-the-fold images get `loading="lazy"` and width/height. Respect `prefers-reduced-motion`; motion only hides
  content under `html.js`. Text is never below 12px in new work.
- WhatsApp links go through `whatsappUrl()`; numbers are digits only, international format.
- **One folder per site:** `sites/<name>/` holds its content, `.env`, database, backups and sample PDF, with the same file
  names in every site. No site-specific files elsewhere.
- `sites/*/data/` holds the live databases and uploads. Don't delete or reseed it without asking.
- **Public links** go through `siteLayout()` (`src/core/layout.js`), so that they work in the one-page layout too. Link fields must have type `url`.
- **Booking = enquiry form + WhatsApp only.** No slot scheduling unless the user asks.
- Before finishing: `npm test`, and check UI changes in a real browser (tests do not run browser JavaScript).
