# CLAUDE.md — ServiceKit: Vehicle Services Website Template (Car Wash reference build)

Setup and layout are in `README.md`. Deeper context: `docs/PROJECT_CONTEXT.md` (goal, decisions),
`docs/ARCHITECTURE.md` (how the app is put together), `docs/DESIGN.md`, `docs/ISSUES.md`, `docs/ROADMAP.md`.
The last three were written for the earlier Django/Wagtail version: the goals still apply, file and
framework references do not.

## Stack
Node.js 24+ (ES modules), Express 5, Nunjucks, SQLite via `node:sqlite`, plain CSS and vanilla JS.
**No build step and no TypeScript** unless the user decides otherwise. The Django version is in git history
(`main` before the Node conversion).

## Commands
```
npm run dev      npm test      npm run seed      npm run create-admin -- <user> <password>
```

## Rules
- **Admins edit content, not code.** No raw-HTML fields; never let admins inject CSS/JS. Colours are validated
  as `#RRGGBB`, links with `isSafeUrl`.
- **Escaping:** Nunjucks autoescapes. Do not use `| safe`; `richText` and `accentHeadline` escape before adding tags.
  In `public/js/admin.js` use `textContent`/`value`, never `innerHTML`.
- **No hardcoded business content in templates.** Use settings or block fields.
- **One block = one entry in `src/blocks.js` + one template.** Every block works on every page.
- **Every admin POST** goes through the CSRF and sign-in checks in `src/routes/admin.js`.
- **Schema changes** are new entries in `MIGRATIONS` (`src/db.js`); never edit a shipped one.
- CSP blocks inline scripts and styles (except `style="--d:n"` attributes). Put code in `public/`.
- Below-the-fold images get `loading="lazy"` and width/height. Respect `prefers-reduced-motion`; motion only hides
  content under `html.js`. Text is never below 12px in new work.
- WhatsApp links go through `whatsappUrl()`; numbers are digits only, international format.
- `data/` holds the live database and uploads. Don't delete or reseed it without asking.
- **Booking = enquiry form + WhatsApp only.** No slot scheduling unless the user asks.
- Before finishing: `npm test`, and check UI changes in a real browser (tests do not run browser JavaScript).
