# Roadmap

Rewritten 2026-12-29 for the Node.js app. The earlier Django plan is in git history. IDs refer to `ISSUES.md`.
Each phase ends with a runnable site and passing tests.

## Done
- **Foundations:** git, tests (`npm test`), CI on Node 24 and 26, Render demo config.
- **Conversion to Node.js:** same public design and demo content; one template per block; every block works on every page.
- **Admin:** dashboard, pages with live preview, photos, enquiries (search, reply), brand, colours, menus, SEO title and
  description, password.
- **Visitor features:** enquiry form, WhatsApp links, packages PDF, site search, 404 page.
- **Motion:** hero entrance, reveal on scroll, service marquee, gallery lightbox, reduced-motion support.

## Next 1: release the Node version
- Merge `node-stack` into `main`. Render deploys `main`, so this replaces the Django demo if it is live there.
- Check the first Render deploy (it has not been tried yet), including sign-in and the enquiry form over HTTPS.
- **Done when:** the public demo URL runs the Node version and CI is green.

## Next 2: admin control
- Enquiries: status (new / contacted / booked) and CSV export (BUG-08).
- Remaining fixed wording into settings (BUG-04). Theme: fonts, favicon, panel colours derived from the theme (GAP-02).
- Editor role without access to settings (ADM-02). Page history or undo (ADM-01).
- **Done when:** an admin can rebrand the site completely without touching code.

## Next 3: complete car wash site
- Blocks: stats, features / why us, before-and-after slider, FAQ, locations with hours and map (GAP-03).
- Demo pages: About, Services, Pricing, Gallery, Contact, FAQ, Privacy and terms.
- SEO: sitemap, robots.txt, Open Graph, `AutoWash` structured data (GAP-05).
- Performance and accessibility: PERF-01, PERF-02, A11Y-01, A11Y-02.
- **Done when:** the pages listed in `PROJECT_CONTEXT.md` exist and are editable, and Lighthouse mobile is at least
  90 for performance and 95 for accessibility.

## Next 4: production on AWS EC2
- nginx (HTTPS) in front of the app, systemd service, SES email, deploy guide, optional Dockerfile (TOOL-01).
- Scheduled backups with a tested restore (OPS-01). Decide SQLite or PostgreSQL first (see `PROJECT_CONTEXT.md`).
- **Done when:** a staging site runs over HTTPS and a restore from backup has been tested.

## Next 5: prove it is reusable
- Build a second site (for example Mobile Mechanic, emergency style) from data only: theme preset, seed content, and new
  emergency bar and coverage area blocks. Anything that needs other code changes is a gap to fix.
- Turn the seed script into "new site from a preset".

## Later / optional
Slot booking (deferred by decision) · Bengali interface text · blog · online payments · several sites in one
deployment (deferred by decision).
