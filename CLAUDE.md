# CLAUDE.md — ServiceKit: Vehicle Services Website Template (Car Wash reference build)

Read this first. Deeper context lives in `docs/`:

| File | Read when |
|---|---|
| [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) | You need the business goal, target niches, or why things are built this way |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Adding apps, models, blocks, page types, settings, or anything "reusable" |
| [docs/DESIGN.md](docs/DESIGN.md) | Touching templates, CSS, JS, images, animation, or performance |
| [docs/ISSUES.md](docs/ISSUES.md) | Before fixing bugs — the known-issue list with IDs (e.g. `BUG-01`) |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Deciding what to work on next; phase order and acceptance criteria |

## What this is
A **reusable, CMS-driven website template for vehicle-related service businesses** (car wash, detailing,
mobile mechanic, tyre/battery, towing). The **Car Wash** site ("ShineWorks", Bangladesh, prices in ৳) is the
first reference implementation. Admins must be able to change colours, logo, images, menus, pages, headlines
and text **without code**. The public site must look **flashy/premium and load fast** (inspiration: arabwood.ae).

Product name: **ServiceKit** (placeholder). Status: Phases 0–1 done (tooling, Wagtail 7.4 LTS, blockers fixed), plus Demo 1 polish (real photos, motion);
next is Phase 2 (restructure). See `docs/ROADMAP.md` and `docs/ISSUES.md`.

## Stack
- Python 3.11+ (local venv is 3.13), **Django 5.2 LTS**, **Wagtail 7.4 LTS** (security support to Nov 2027; next LTS 8.3 ≈ May 2027)
- Server-rendered Django templates; **plain CSS + vanilla JS, no Node build step** (deliberate — keep it that way unless the user decides otherwise)
- SQLite in dev, PostgreSQL in prod (`DB_ENGINE=postgres` in `.env`)
- Config via `.env` loaded by `python-dotenv` in `config/settings/base.py`
- **Hosting: AWS EC2** (nginx + gunicorn; RDS Postgres, S3/CloudFront, SES). **One deployment per client business.**
- **Interim demo hosting: Render free** (`render.yaml`, `bin/render-*.sh`): self-resetting SQLite demo, deploys `main`.
  WhiteNoise serves static files (prod settings only); `SERVE_MEDIA=true` makes Django serve media (demo only).
- **Booking = enquiry form + WhatsApp only.** No slot scheduling unless the user asks.
  (These decisions are recorded in `docs/PROJECT_CONTEXT.md` → Decisions.)

## Layout (current)
```
config/settings/{base,dev,prod,test}.py  manage.py → dev; wsgi/asgi → prod; pytest → test
config/urls.py                       /admin (Wagtail), /django-admin, /enquiry/, Wagtail catch-all
home/models.py                       ALL models: StreamField blocks, HomePage, StandardPage,
                                     BusinessSettings (site setting), Enquiry (snippet)
home/forms.py, home/views.py         EnquiryForm (validation, honeypot) + POST handler (safe redirect,
                                     rate limit, email notify, session-stashed errors)
home/templatetags/home_tags.py       whatsapp_url, service_enquiry_message, css_color, enquiry_form, accent_headline
home/management/commands/seed_demo.py idempotent demo seed (transactional; repairs tree; imports photos)
home/demo_assets/carwash/            demo photos (Pexels licence, CREDITS.md); replace with client photos
tests/                               pytest suite (seed, enquiry, templates, settings, smoke)
templates/base.html                  header/nav/footer/WhatsApp float, CSS vars from settings
templates/home/*.html                page templates; blocks rendered via if/elif chains
static/css/site.css, static/js/site.js
```
The target layout (`core/`, `vehicle_services/`, `sites/carwash/`) is in `docs/ARCHITECTURE.md`. Move toward it;
do not add more things to `home/`.

## Commands (Windows, from repo root)
```powershell
.venv\Scripts\Activate.ps1
pip install -r requirements/dev.txt
python manage.py runserver                 # http://127.0.0.1:8000  admin: /admin/
python manage.py migrate
python manage.py seed_demo [--whatsapp 8801XXXXXXXXX]   # idempotent
pytest                                     # full suite, ~20 s
ruff check . ; ruff format .
python manage.py makemigrations --check --dry-run
```
Git Bash: use `.venv/Scripts/python.exe -m pytest` etc. Before finishing any change, run pytest, ruff check,
ruff format --check, and the migration check (CI runs the same, plus `check --deploy` with prod settings).
Git: `main` holds released work; do phase work on a branch (e.g. `phase-2`) and commit with clear messages.

## Conventions and rules
- **Admins edit content, not code.** Never add raw-HTML blocks or let admins inject CSS/JS. Every
  admin-editable value that ends up in CSS (colours, fonts) must be validated (e.g. `#RRGGBB` regex) or chosen from a list.
- **No hardcoded business content in templates.** Strings like "ShineWorks", "01 / 04", "KIND WORDS", nav links,
  and meta descriptions belong in settings, snippets or block fields. Templates use neutral fallbacks only.
- **One block = one template.** Give each StreamField block `Meta.template` and render it with `{% include_block %}`.
  Do not copy if/elif block chains between page templates.
- **Shared block list.** Page types compose from one shared block registry, so a block works on any page.
- Settings that vary per business use `BaseSiteSetting` (per Wagtail `Site`) so multi-site stays possible.
- Every model change ships with its migration. Run `makemigrations --check` before finishing.
- Prices are free-text `CharBlock` today (e.g. "From ৳499"). If you add structured pricing, keep the currency configurable.
- WhatsApp numbers: digits only, international format (`8801XXXXXXXXX`). Links: `https://wa.me/<n>?text=<urlencoded>`.
- Performance: every `<img>` below the fold gets `loading="lazy"` and explicit width/height; use Wagtail
  `{% picture %}`/`{% srcset_image %}` with WebP/AVIF. Respect `prefers-reduced-motion`. See `docs/DESIGN.md` budgets.
- Accessibility: never let text drop below 12px, keep IDs unique, and keep the menu toggle keyboard/ARIA-correct.

## Gotchas
- In a template that `{% extends %}` another, anything **outside** a `{% block %}` never renders (including
  `{% ... as var %}` tags). Put variable-setting tags inside the block that uses them.
- Management-command output must be **ASCII**: the Windows console is cp1252, and a `→` in `self.stdout.write`
  raised UnicodeEncodeError, which rolled back the whole `seed_demo` transaction.
- treebeard caches `numchild`/paths on Page instances. Re-fetch the parent (`Page.get_first_root_node()`) after
  deleting or adding pages, and always wrap tree changes in `transaction.atomic`.
- Deleting the page a `Site` points to cascades and deletes the Site (and its BusinessSettings).
- Wagtail's install migration creates a "Welcome" page with slug `home` under root; `seed_demo` removes it.
- `DEBUG` and `SECRET_KEY` are set per settings module (dev/prod/test), not in base. `prod.py` raises if
  `SECRET_KEY` is weak or `ALLOWED_HOSTS` is the localhost default.
- `{{ x|default:"a"|add:y }}` applies `add` after `default`, which corrupts custom values. Use a template tag.
- All WhatsApp links go through `{% whatsapp_url number message as url %}`; never hand-build `wa.me` URLs.
- Theme colours reach CSS only through the `css_color` filter (plus the model's hex validator).
- Motion (hero entrance, `.reveal`) only hides content under `html.js`, so pages work without JS; all motion is off
  under `prefers-reduced-motion`. Keep that pattern.
- `db.sqlite3` in the repo folder is the user's local DB. Don't delete or reseed it without asking; test against a copy.
