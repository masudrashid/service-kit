# Roadmap / way forward

The ChatGPT starter is a reasonable **seed**, but it is about 15% of the requirement: 2 page types, 7 blocks,
3 colours, hardcoded menus, no motion, and a broken first-run. Recommendation: **keep it server-rendered with
no build step, fix the blockers, then restructure into core / vehicle_services / site-config before adding
features.** Restructuring now is cheap because there is no production data.

**Stack change (2026-12-29):** the project moved from Django + Wagtail to **Node.js (Express, Nunjucks, SQLite)** with its
own small admin. The phases are unchanged; only stack-specific steps were reworded. "✅ Node" marks steps the Node version
already covers. **Status (2027-01-01):** phases 0 to 5 and 7 are built; phase 6 is next. Phases 0, 1 and Demo 1 were done on Django (kept on the `django-stack` branch) and carried over.

Work in phases; each ends with a runnable site and passing tests. Issue IDs refer to `ISSUES.md`.

## Phase 0 — Foundations ✅ done 2026-12-22
- `git init`, first commit of the starter as-is (baseline), `.gitattributes`, `.editorconfig`.
- `package.json` with a lock file (pinned versions), Node.js 24+.
- Test suite with Node's built-in runner; GitHub Actions CI. A linter is still to do (TOOL-01).
- **Done when:** `npm test` passes in CI.

## Demo hosting on Render ✅ ready 2026-12-22
This uses the free Render plan via `render.yaml`. It is a self-resetting SQLite demo (HOSTING.md > Render).
Not confirmed yet: the first Render deploy of the Node version. The visitor's IP address is read through `TRUST_PROXY` (the number
of proxies in front), so a client can no longer spoof it.

## Demo 1 — first client demo ✅ done 2026-12-22
The demo uses real car wash photos (free Pexels stock, in `sites/carwash/images/`, imported by `npm run seed`). It also adds:
- A two-line accent headline and hero entrance animation.
- A service marquee.
- Reveal-on-scroll and a bento gallery with a lightbox.
- A sticky header, an SVG WhatsApp icon and a favicon.
- Fixes for invisible dark buttons.

These changes are in the per-block templates in `src/core/views/blocks/` and `src/vehicle_services/views/blocks/`.

## Phase 1 — Fix blockers ✅ done 2026-12-22
BUG-01 (idempotent seed that also seeds settings and demo images), SEC-01..04, BUG-02, BUG-03, BUG-06,
CODE-02/03, README update.
- **Done when:** a fresh clone → `npm install` → `npm run seed` → `npm run dev` shows the full demo homepage;
  production refuses to start with a weak `SESSION_SECRET`; tests cover the enquiry form and the redirect guard.

## Phase 2 — Restructure to the target architecture (1–2 days)
- Split `src/` into `core/` (any service business) and `vehicle_services/` (this vertical), each with its own blocks and templates. ✅ Node
- One template per block (`views/blocks/<type>.html`); shared block registry (`src/core/blocks.js`); SEO fields on every page. ✅ Node
- Template helpers: `whatsappUrl`, `/theme.css`, menus from settings. ✅ Node
- **Done when:** the homepage renders identically through block templates; no if/else block chains remain. ✅ Node

## Phase 3 — Admin control (2–3 days) ← the core user requirement
- Brand / Theme / Contact / Navigation / SEO / Features settings (validated colours, colour widget, font list,
  presets, favicon, logo variants). ✅ Node
- Menu management (header + footer columns, CTA), social links repeatable. ✅ Node
- Reusable content, edited once and shown on many pages: Service, Package, Testimonial, FAQ, Location. ✅ Node
- Enquiry inbox: status, filters, CSV export; search and email notification. ✅ Node
- Remove every hardcoded string listed in BUG-04/05. ✅ Node
- **Done when:** an admin can rebrand the site completely (name, logo, colours, fonts, menus, every headline)
  without touching code, and preview before publishing (live preview ✅ Node).

## Phase 4 — Design system and "flashy" front end (3–4 days)
- Token-based CSS split into files (✅ Node); light + dark presets (✅ Node); self-hosted fonts (✅ Node).
- Block catalogue (full list in ARCHITECTURE.md on the `django-stack` branch): Stats, Features, ProcessSteps, BeforeAfter, Gallery+lightbox, FAQ,
  TextMedia, Hero variants, EnquiryForm block, Locations/map. ✅ Node (no video loop in the hero, no embedded map)
- Motion toolkit (DESIGN.md): reveals (✅ Node), count-ups (✅ Node), before/after (✅ Node), header transitions (✅ Node), reduced-motion support (✅ Node).
- Responsive images (`srcset` ✅ Node, AVIF left out: 3 KB smaller per photo, twice the files; WebP and lazy loading ✅ Node), a11y fixes (A11Y-01/02). ✅ Node
- **Done when:** Lighthouse mobile ≥ 90 perf / ≥ 95 a11y on the seeded homepage (✅ Node: 99 and 100 measured locally, 2027-01-01); the design review against
  arabwood-style rhythm passes (user sign-off).

## Phase 5 — Car Wash site complete (2 days)
- Page types: Services index/detail, Pricing (package compare, vehicle-type tabs, add-ons), Gallery, Locations,
  Contact, FAQ, About, Legal; custom 404/500. ✅ Node
- SEO: OG tags, sitemap, robots.txt, `AutoWash` LocalBusiness JSON-LD, FAQPage JSON-LD. ✅ Node
- Real demo photography (licensed or client-supplied) and polished copy.
- **Done when:** all pages from PROJECT_CONTEXT.md exist and are editable; the user accepts the demo.

## Phase 6 — Production readiness (1–2 days)
- **AWS** (decided): SQLite on the server (decided; when to move to PostgreSQL is in PROJECT_CONTEXT.md), media on the
  server's disk or in S3, CloudFront CDN, SES email, CloudWatch logging, Sentry (optional), CDN caching, daily
  `npm run backup` copied to a versioned S3 bucket (BACKUPS.md). Secrets in SSM Parameter Store / Secrets Manager.
- Compute: **EC2** (decided). nginx (TLS via Let's Encrypt or an ALB + ACM) → the Node app (systemd);
  set `NODE_ENV=production` and `TRUST_PROXY=1`. Decide instance size per client cost.
- Dockerfile, deploy docs (✅ Node: HOSTING.md, not yet tried on a real server); infra as code (CDK/Terraform) so a new client stack
  is one command.
- Editor roles (the Node admin has a single role today): "Editor" group with no settings/users access; "Site admin" group.
- **Done when:** deployed to a staging URL over HTTPS; the backup/restore procedure has been tested.

## Phase 7 — Prove reusability (1–2 days)
- Create a second site config (e.g. **Mobile Mechanic**, emergency archetype) using only data:
  a theme preset, seed content and the EmergencyBar/CoverageArea blocks (✅ Node: built and tested, demo removed on 2027-01-01; what it needed is in ARCHITECTURE.md). Note any code changes it needed; each one is a
  template-abstraction gap to fix.
- Package "new site" as one command: `npm run create-site -- <name> --preset carwash`. ✅ Node

## Later / optional
Slot-based booking with availability and SMS/WhatsApp confirmations (deferred by decision) · Bengali localisation ·
Blog · Online payments (bKash/SSLCommerz/Stripe) · Multi-site single deployment (deferred by decision) · Client-facing
template gallery/marketing site for selling the templates.

## Immediate next step suggestion
**Phase 6:** put one site on a staging address with HOSTING.md, rehearse a restore there, then add the Editor role. Also open: the user's sign-off on
the design and the demo (phases 4 and 5), real client photos, and the first Render deploy of the Node version.
