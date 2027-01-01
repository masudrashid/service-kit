# ServiceKit: Vehicle Services Website Template

A reusable website template for vehicle-related service businesses, built with **Node.js (Express),
Nunjucks HTML templates and plain CSS/JavaScript**. No build step. It comes with three demo
sites: **ShineWorks** (`carwash`), **FreshNest** (`home-cleaning`) and **RoadReady** (`mobile-mechanic`, for urgent call-outs).

## Quick start
Requires Node.js 24 or newer.

```bash
npm install
cp .env.example sites/carwash/.env      # PowerShell: Copy-Item .env.example sites/carwash/.env
npm run seed -- --whatsapp 8801XXXXXXXXX      # demo content; the number is optional
npm run create-admin -- admin "a-long-password"
npm run dev                             # restarts when server code changes
```
- Website: http://127.0.0.1:8000/
- Admin: http://127.0.0.1:8000/admin

`npm run seed` never overwrites content you have edited. Options: `--whatsapp`, `--phone`, `--email`, `--no-images`.
For a client demonstration, `--sample-enquiries` fills an empty inbox with made-up enquiries marked "(sample)".

## Sites
Everything about one business is in its own folder, and every site folder looks the same:
```
sites/<name>/
  site.json             starting content: settings, lists, pages, photos     in git
  images/, CREDITS.md   demo photos and where they come from                in git
  sample-packages.pdf   sample price list                                   in git
  .env                  port, secrets, email                                private
  data/                 live database (site.sqlite3) and uploads (media/)   private
  backups/              made by `npm run backup`                            private
```
Every command takes `--site <name>`; without it, `carwash` is used. On a server, set the `SITE` variable instead.
```
npm run dev          -- --site home-cleaning
npm run seed         -- --site home-cleaning
npm run create-admin -- admin "a-long-password" --site home-cleaning
npm run backup       -- --site home-cleaning
npm run restore      -- latest --site home-cleaning
npm run sample-pdf   -- --site home-cleaning
```
To run two sites at once, give each its own `PORT` in its `.env`.

**Add a site:** one command makes the folder, `.env` (with its own port and secret), database and sample price list:
```
npm run create-site -- rahim-auto --preset mobile-mechanic --business "Rahim Auto" --whatsapp 8801XXXXXXXXX --phone "+880..."
```
Any folder in `sites/` can be the preset. Then run `create-admin` for it, and change texts, prices and photos in the admin.

**One page or several:** Brand & settings > Navigation > "Pages of the website". With "One page", visitors only see the homepage
and every link leads to the matching section there (`src/core/layout.js`). Nothing is deleted, so you can switch at any time.
Pages that must stay, such as the privacy policy, have "Keep this page..." ticked in their page details (`own_page`).

**Older checkouts** kept the database in `data/`: stop the app and move that folder to `sites/carwash/data/`.

## What the admin can change
- **Dashboard:** enquiry totals, enquiries per day and the latest messages.
- **Pages:** with a live preview beside the form (on screens 1200px and wider). Create, edit, preview, publish and delete. Each page is a list of sections (hero, text, text with
  photo or video, services, pricing, features, steps, numbers, before/after slider, gallery, testimonials, FAQ, locations, areas, call to action, enquiry form) that can be added, reordered and removed.
- **Content:** services, packages, testimonials, FAQs and locations. Enter each once; page sections show the whole list or
  chosen items. Saving updates every page, the search and the price list at once. Items can be hidden instead of deleted.
- **Settings:** brand (name, logos, tab icon), theme (ready-made looks, colours, fonts, corners, motion), WhatsApp,
  contact details, opening hours, social links, menus, search engine texts, features on or off, and all fixed wording.
- **Photos:** drag-and-drop upload, and delete. Uploads are converted to resized WebP files.
- **Enquiries:** status and private notes, filter, search, reply by WhatsApp, phone or email, CSV download, and delete.

There is one admin role. There are no revisions or saved drafts of an already published page.

## Search
The magnifier in the header searches published pages: services, packages, prices and text sections (`src/core/search.js`).
Results appear while typing; `/search?q=...` is the same search as a page. It can be turned off under
**Brand & settings > Features**.

## Packages PDF
The pricing section has a download button that serves `/packages.pdf` (or `/<page>/packages.pdf`), built from the
packages in the admin by `src/vehicle_services/packages-pdf.js`. Clear the button label in the admin to hide it.
Each site has a sample, such as [the car wash one](sites/carwash/sample-packages.pdf); `npm run sample-pdf` rebuilds it from
`site.json`.

## Project layout
```
src/core/              any service business: app, admin, pages, settings, search, enquiries,
                       common sections (blocks.js) and templates (views/)
src/vehicle_services/  this business type: services and packages sections, their templates, packages PDF
src/vertical.js        chooses the business type
src/site.js            finds the site a command works on and loads its .env
sites/<name>/          one folder per site (see "Sites")
public/         css/ and js/, served as they are
scripts/        create-site.js, seed.js, create-admin.js, backup.js, restore.js, sample-pdf.js
assets/fonts/   font embedded in the PDF (Hind Siliguri, Open Font License)
test/           node:test suite
```

## Working on it
- **Change the look:** edit `src/core/views/` and the files in `public/css/site/`. They are sent to the browser as one
  file, `/css/site.css`, in the order set in `src/core/styles.js`. Colours come from the admin via `/theme.css`.
- **Add a section type:** add an entry to `src/core/blocks.js` and a template `src/core/views/blocks/<type>.html`,
  or the same two files under `src/vehicle_services/` if only vehicle businesses need it.
  The admin form is generated from the entry.
- **Add a page:** Admin > Pages, then add it to a menu in Brand & settings. Service cards link to a page through the
  "Page with more details" field of the service. `site.json` holds the pages a new site starts with.
- **Add an icon for features:** a `<symbol>` in `public/icons.svg` and its name in `FEATURE_ICONS` (`src/core/blocks.js`).
- **Add a shared list:** describe it like `SERVICES` in `src/vehicle_services/blocks.js` and use it in a block with
  `items(...)`. It then appears under Content by itself.
- **Add a setting:** add a field in `src/core/settings.js`, then use `settings.<name>` in a template. Visible words in
  core templates are settings too (`wording(...)`), so every site can change or translate them.
- **Add a font:** put its WOFF2 files in `public/fonts/` and its name in `WEIGHTS` (`src/core/theme.js`). Open licences only.
- **Use theme colours:** take the CSS variables listed at the top of `public/css/site/base.css`, never fixed colours.
- **Change the database:** append a migration to `MIGRATIONS` in `src/core/db.js`.
- **Test:** `npm test`.

## Configuration
Environment variables or `sites/<name>/.env`; see [`.env.example`](.env.example). Variables win over the file. Production needs `NODE_ENV=production`
and a `SESSION_SECRET` of 32+ characters. Behind nginx or a load balancer also set `TRUST_PROXY=1`, or
sign-in cannot set its secure cookie. Set `SITE_URL` to the public address: search engines get it in the sitemap and links.

## Demo hosting on Render (free)
`render.yaml` builds a self-resetting demo from the `main` branch: content and demo photos are created at build
time, and admin edits are lost when the service restarts or sleeps. In Render choose **New > Blueprint** and fill
in `ADMIN_USERNAME`, `ADMIN_PASSWORD` (the admin is public, so use a strong one) and optionally `DEMO_WHATSAPP`.
A service created for the earlier Django version may need to be recreated, because the runtime changed.

## Production (AWS EC2)
nginx (HTTPS) in front of `npm start`, kept running by systemd or similar. Schedule `npm run backup` and copy the result off the server:
see [docs/BACKUPS.md](docs/BACKUPS.md).
The database is SQLite, which suits one server per client business. Moving to PostgreSQL would mean changing
the queries in `src/`.
