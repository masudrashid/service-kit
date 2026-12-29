# Roadmap / way forward

> **Note:** written for the earlier Django/Wagtail version. Goals still apply; file, framework and command references do not.
> See `ARCHITECTURE.md` for the current Node.js app.

The ChatGPT starter is a reasonable **seed**, but it is about 15% of the requirement: 2 page types, 7 blocks,
3 colours, hardcoded menus, no motion, and a broken first-run. Recommendation: **keep the stack (Django 5.2 +
Wagtail, server-rendered, no build step), fix the blockers, then restructure into core / vehicle_services /
site-config before adding features.** Restructuring now is cheap because there is no production data.

Work in phases; each ends with a runnable site and passing tests. Issue IDs refer to `ISSUES.md`.

## Phase 0 — Foundations ✅ done 2026-12-22
- `git init`, first commit of the starter as-is (baseline), `.gitattributes`, `.editorconfig`.
- `requirements/base.txt`, `dev.txt` (ruff, pytest, pytest-django, coverage), pinned versions.
- Upgrade to the current Wagtail LTS (7.x) while the codebase is tiny (CODE-04).
- ruff config, pytest config, a smoke test; optional pre-commit + GitHub Actions CI.
- **Done when:** `pytest` passes in CI; `ruff check` is clean.

## Demo hosting on Render ✅ ready 2026-12-22
This uses the free Render plan via `render.yaml`. It is a self-resetting SQLite demo (README > Demo hosting on Render).
Left for Phase 6: `client_ip` trusts the leftmost X-Forwarded-For entry, which a client can spoof. On EC2, read the entry
added by nginx instead.

## Demo 1 — first client demo ✅ done 2026-12-22
The demo uses real car wash photos (free Pexels stock, in `home/demo_assets/carwash/`, imported by `seed_demo`, which also upgrades
old placeholder images in place). It also adds:
- A two-line accent headline and hero entrance animation.
- A service marquee.
- Reveal-on-scroll and a bento gallery with a lightbox.
- A sticky header, an SVG WhatsApp icon and a favicon.
- Fixes for invisible dark buttons.

These changes are still in the `home/` templates; Phase 2 moves them into per-block templates.

## Phase 1 — Fix blockers ✅ done 2026-12-22
BUG-01 (idempotent seed that also seeds settings and demo images), SEC-01..04, BUG-02, BUG-03, BUG-06,
CODE-02/03, README update.
- **Done when:** a fresh clone → `migrate` → `seed_demo` → `runserver` shows the full demo homepage;
  `check --deploy` with prod settings has no warnings; tests cover the enquiry form and the redirect guard.

## Phase 2 — Restructure to the target architecture (1–2 days)
- Create `core/` and `vehicle_services/` (see ARCHITECTURE.md); move `home` → `core`; reset migrations (confirm first).
- Per-block templates + `{% include_block %}`; shared block registry; `BasePage` with SEO fields.
- Template tags: `whatsapp_url`, `theme_css`, `menu`.
- **Done when:** the homepage renders identically through block templates; no if/elif block chains remain.

## Phase 3 — Admin control (2–3 days) ← the core user requirement
- Brand / Theme / Contact / Navigation / SEO / Features settings (validated colours, colour widget, font list,
  presets, favicon, logo variants).
- Menu management (header + footer columns, CTA), social links repeatable.
- Snippets: Service, Package, Testimonial, FAQ, Location.
- Enquiry inbox: `ModelViewSet`, status, filters, CSV export, email notification.
- Remove every hardcoded string listed in BUG-04/05.
- **Done when:** an admin can rebrand the site completely (name, logo, colours, fonts, menus, every headline)
  without touching code, and preview before publishing.

## Phase 4 — Design system and "flashy" front end (3–4 days)
- Token-based CSS split into files; light + dark presets; self-hosted fonts.
- Block catalogue from ARCHITECTURE.md: Stats, Features, ProcessSteps, BeforeAfter, Gallery+lightbox, FAQ,
  TextMedia, Hero variants, EnquiryForm block, Locations/map.
- Motion toolkit (DESIGN.md): reveals, count-ups, before/after, header transitions, reduced-motion support.
- Responsive images (`{% picture %}`, AVIF/WebP, lazy loading), a11y fixes (A11Y-01/02).
- **Done when:** Lighthouse mobile ≥ 90 perf / ≥ 95 a11y on the seeded homepage; the design review against
  arabwood-style rhythm passes (user sign-off).

## Phase 5 — Car Wash site complete (2 days)
- Page types: Services index/detail, Pricing (package compare, vehicle-type tabs, add-ons), Gallery, Locations,
  Contact, FAQ, About, Legal; custom 404/500.
- SEO: OG tags, sitemap, robots.txt, `AutoWash` LocalBusiness JSON-LD, FAQPage JSON-LD.
- Real demo photography (licensed or client-supplied) and polished copy.
- **Done when:** all pages from PROJECT_CONTEXT.md exist and are editable; the user accepts the demo.

## Phase 6 — Production readiness (1–2 days)
- **AWS** (decided): RDS PostgreSQL, S3 media via `django-storages` (+ static via WhiteNoise or S3),
  CloudFront CDN, SES email, CloudWatch logging, Sentry (optional), caching (fragment + CDN), RDS snapshots +
  S3 versioning for backups. Secrets in SSM Parameter Store / Secrets Manager.
- Compute: **EC2** (decided). nginx (TLS via Let's Encrypt or an ALB + ACM) → gunicorn (systemd);
  set `TRUST_X_FORWARDED_FOR=True`. Decide instance size and RDS vs on-instance Postgres per client cost.
- Dockerfile + compose (web + db), gunicorn, deploy docs; infra as code (CDK/Terraform) so a new client stack
  is one command.
- Editor roles: "Editor" group with no settings/users access; "Site admin" group.
- **Done when:** deployed to a staging URL over HTTPS; `check --deploy` is clean; the backup/restore procedure has been tested.

## Phase 7 — Prove reusability (1–2 days)
- Create a second site config (e.g. **Mobile Mechanic**, emergency archetype) using only data:
  a theme preset, seed content and the EmergencyBar/CoverageArea blocks. Note any code changes it needed; each one is a
  template-abstraction gap to fix.
- Package "new site" as one command: `python manage.py create_site --preset mobile_mechanic`.

## Later / optional
Slot-based booking with availability and SMS/WhatsApp confirmations (deferred by decision) · Bengali localisation (wagtail-localize) ·
Blog · Online payments (bKash/SSLCommerz/Stripe) · Multi-site single deployment (deferred by decision) · Client-facing
template gallery/marketing site for selling the templates.

## Immediate next step suggestion
Start with **Phase 0 + Phase 1** in one session: git init, Wagtail LTS upgrade, fix the seed command and
the P0 security items, and add the first tests. That makes the project runnable for anyone in five commands.
