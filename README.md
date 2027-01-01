# ServiceKit: Vehicle Services Website Template

A reusable website with its own admin panel for service businesses. **Node.js (Express), Nunjucks templates, SQLite, plain
CSS and JavaScript**, with no build step. Three demo sites are included: **ShineWorks** (`carwash`), **FreshNest** (`home-cleaning`)
and **RoadReady** (`mobile-mechanic`, for urgent call-outs).

| I want to... | Read |
|---|---|
| run or change the code | this page, then [ARCHITECTURE](docs/ARCHITECTURE.md) |
| fill a website with content in the admin | [ADMIN_GUIDE](docs/ADMIN_GUIDE.md) |
| put a website online | [HOSTING](docs/HOSTING.md) and [BACKUPS](docs/BACKUPS.md) |
| know why it is built this way, and what is left | [PROJECT_CONTEXT](docs/PROJECT_CONTEXT.md), [DESIGN](docs/DESIGN.md), [ISSUES](docs/ISSUES.md), [ROADMAP](docs/ROADMAP.md) |

## Quick start
You need Node.js 24 or newer (`node --version`) and nothing else: no database server, no build.

```
npm install
npm run seed
npm run create-admin -- admin "a-long-password"
npm run dev
```
Website: http://127.0.0.1:8000/ · Admin: http://127.0.0.1:8000/admin · Stop with Ctrl+C.

- `seed` fills an empty database with the demo content and never overwrites your edits. Options: `--whatsapp 8801XXXXXXXXX`,
  `--phone`, `--email`, `--no-images`, and `--sample-enquiries` (made-up enquiries for a demonstration).
- `create-admin` also resets a forgotten password. Passwords need 10 or more characters.
- `dev` restarts when server code changes. Without a `.env` you are signed out at every restart; to avoid that, copy
  `.env.example` to `sites/carwash/.env` and fill in `SESSION_SECRET`.

## Sites
Each business has one folder, and all folders look the same:
```
sites/<name>/
  site.json             starting content: settings, lists, pages, photos     in git
  images/, CREDITS.md   demo photos and where they come from                in git
  sample-packages.pdf   sample price list                                   in git
  .env                  port, secrets, email                                private
  data/                 live database (site.sqlite3) and uploads (media/)   private
  backups/              made by `npm run backup`                            private
```
`site.json` is only read by `seed`. After that the content lives in `data/` and is changed in the admin.

**Commands** work on `carwash` unless you add `--site <name>` (or set the `SITE` variable, as on a server):

| Command | Does |
|---|---|
| `npm run dev -- --site home-cleaning` | runs the site (`npm start`: without restarts, for servers) |
| `npm run seed -- --site home-cleaning` | fills an empty database |
| `npm run create-admin -- admin "a-long-password" --site home-cleaning` | adds an admin or resets a password |
| `npm run backup -- --site home-cleaning` | saves database and photos |
| `npm run restore -- latest --site home-cleaning` | puts a backup back (stop the app first) |
| `npm run sample-pdf -- --site home-cleaning` | rebuilds the sample price list from `site.json` |

To run two sites at once, give each its own `PORT` in its `.env`.

**Make a new site** from any existing one:
```
npm run create-site -- city-mechanic --preset mobile-mechanic --business "City Mechanic" --whatsapp 8801XXXXXXXXX --phone "+880..."
npm run create-admin -- admin "a-long-password" --site city-mechanic
npm run dev -- --site city-mechanic
```
The first command makes the folder, `.env` (next free port, new secret), database and sample price list, and prints the address.
Everything else is then done in the admin.

## Project layout
```
src/core/              any service business: app, admin, pages, settings, search, enquiries,
                       common sections (blocks.js) and templates (views/)
src/vehicle_services/  services, packages and extras: sections, templates, packages PDF
src/vertical.js        chooses the business type
src/site.js            finds the site a command works on; makes new sites
sites/<name>/          one folder per site
public/                css/, js/, fonts/ and icons, served as they are
scripts/               the commands above
test/                  node:test suite
```

## Working on it
Run `npm test` before you commit, and check visual changes in a real browser: the tests do not run browser JavaScript.

| To... | Do this |
|---|---|
| change the look | edit `src/core/views/` and `public/css/site/` (joined into `/css/site.css` by `src/core/styles.js`). Use the variables at the top of `base.css`, never fixed colours |
| add a section type | an entry in `src/core/blocks.js` and a template `src/core/views/blocks/<type>.html`, or both under `src/vehicle_services/`. The admin form appears by itself |
| add a shared list | describe it like `SERVICES` in `src/vehicle_services/blocks.js` and use it in a block with `items(...)` |
| add a setting or wording | a field in `src/core/settings.js`, then `settings.<name>` in a template. Visible words use `wording(...)` |
| add a font | WOFF2 files in `public/fonts/` and the name in `WEIGHTS` (`src/core/theme.js`). Open licences only |
| add a feature icon | a `<symbol>` in `public/icons.svg` and its name in `FEATURE_ICONS` (`src/core/blocks.js`) |
| change the database | append to `MIGRATIONS` in `src/core/db.js`; never edit a shipped one |

Project rules (escaping, layers, security) are in [CLAUDE.md](CLAUDE.md); they apply to people too.

## Configuration
Environment variables or `sites/<name>/.env`; variables win. All of them are explained in [`.env.example`](.env.example).
Production needs `NODE_ENV=production`, a `SESSION_SECRET` of 32+ characters, `TRUST_PROXY=1` behind nginx, and `SITE_URL`.

## Good to know
- **Older checkouts** kept the database in `data/`: stop the app and move that folder to `sites/carwash/data/`.
- The earlier Django version is on the `django-stack` branch.
