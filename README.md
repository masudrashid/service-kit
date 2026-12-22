# ServiceKit: Vehicle Services Website Template

A reusable, CMS-driven website template for vehicle-related service businesses, built with Django 5.2 LTS
and Wagtail 7.4 LTS. The first reference site is **ShineWorks**, a demo car wash brand.

Project context, known issues, architecture, design guidelines and the roadmap are in [`docs/`](docs/).
Notes for AI assistants are in [`CLAUDE.md`](CLAUDE.md).

## Included
- Public car wash homepage and editable CMS pages (Wagtail StreamField sections)
- Wagtail admin for pages, content blocks, images and business settings
- Editable hero, service cards, pricing packages, gallery, testimonials and contact details
- WhatsApp float button and per-service / per-package WhatsApp enquiry links
- Validated enquiry form (honeypot, rate limit, email notification) with an admin inbox
- Theme colours (validated, colour picker), logo, phone, email, address and social links
- Lightweight CSS/JS with no frontend build step
- SQLite for local development; PostgreSQL for production

## Requirements
- Python 3.11 – 3.13
- Optional: PostgreSQL 14+

## Quick start (Windows PowerShell)
```powershell
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements/dev.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py seed_demo --whatsapp 8801XXXXXXXXX   # the WhatsApp number is optional
python manage.py createsuperuser
python manage.py runserver
```

## Quick start (Linux/macOS)
```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements/dev.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_demo --whatsapp 8801XXXXXXXXX
python manage.py createsuperuser
python manage.py runserver
```

Open:
- Website: http://127.0.0.1:8000/
- Admin: http://127.0.0.1:8000/admin/

`seed_demo` is safe to run more than once. It replaces Wagtail's default "Welcome" page, creates the demo
homepage and placeholder images, points the default site at the homepage and fills in any empty business
settings. It never overwrites content you have edited. Options: `--whatsapp`, `--phone`, `--email`,
`--hostname`, `--no-images`.

Do not run `makemigrations` as a setup step. Migrations are committed; run it only after changing models.

## Development
```bash
pytest                 # test suite (uses config.settings.test, in-memory SQLite)
ruff check .           # lint
ruff format .          # format
python manage.py makemigrations --check --dry-run   # model/migration drift
```
CI (`.github/workflows/ci.yml`) runs all of the above, plus `check --deploy` with production settings.

## Settings modules
| Module | Used by | Notes |
|---|---|---|
| `config.settings.dev` | `manage.py` (default) | DEBUG on, emails printed to the console |
| `config.settings.prod` | `wsgi.py` / `asgi.py` (default) | Refuses to start without a strong `SECRET_KEY` and real `ALLOWED_HOSTS`; HTTPS/HSTS enabled |
| `config.settings.test` | pytest | In-memory DB and storage |

All configuration is read from environment variables or `.env`. See [`.env.example`](.env.example).

## First-time content setup
1. Sign in at `/admin/`.
2. Open **Settings → Business settings** and edit the business name, WhatsApp number, phone, email,
   address and theme colours.
3. Open **Pages** and edit the homepage. Its sections are editable StreamField blocks.
4. Replace the generated demo images (tagged `demo`) with real photos in **Images**.
5. Enter WhatsApp numbers in international format, digits only, e.g. `8801XXXXXXXXX` (no `+`, spaces or hyphens).

## Enquiries
- The form validates the name and phone number and keeps what the visitor typed if there are errors.
- Notifications go to the business email from Business settings plus any addresses in `ENQUIRY_NOTIFICATION_EMAILS`.
- Spam protection: a hidden honeypot field, plus a per-IP rate limit (`ENQUIRY_RATE_LIMIT` per
  `ENQUIRY_RATE_WINDOW` seconds). Behind nginx, set `TRUST_X_FORWARDED_FOR=True`.
- Enquiries are listed in the admin under **Enquiries**.

## Demo hosting on Render (free)

The free demo uses `render.yaml` (a Render Blueprint) and the scripts in `bin/`. It is a **self-resetting demo**:
- The build step runs collectstatic, migrate and `seed_demo`, so the SQLite database and demo photos are baked into each deploy.
- Render's free disk is temporary. Admin edits last until the service restarts or sleeps (after about 15 minutes idle), then
  the site returns to the clean demo.
- The first visit after a sleep takes about a minute while the service wakes up. Open the URL before a meeting.
- Enquiries are saved and visible in the admin, but email goes to the Render log (console backend).

To deploy:
1. Push the repo to GitHub. The Blueprint deploys the `main` branch.
2. In Render, choose **New > Blueprint**, then connect the repo.
3. When prompted, fill in `DJANGO_SUPERUSER_USERNAME`, `DJANGO_SUPERUSER_PASSWORD` (use a strong one: the admin is public) and
   `DEMO_WHATSAPP` (digits, e.g. `8801XXXXXXXXX`, or leave it empty to hide WhatsApp buttons).
4. Wait for the deploy, then open `https://<service>.onrender.com/` and log in at `/admin/`.

Notes:
- `SECRET_KEY` is generated by Render. `bin/render-env.sh` stretches it to the 50+ characters Django requires.
- Optional environment variables are `DJANGO_SUPERUSER_EMAIL`, `DEMO_PHONE` and `DEMO_EMAIL`.
- Every push to `main` redeploys and resets the demo.
- `SERVE_MEDIA=true` lets Django serve uploaded images. That is fine for a demo, but not for production (use nginx or S3).

## Production
Target hosting is **AWS EC2** (nginx + gunicorn), with RDS PostgreSQL, S3/CloudFront and SES.
Step-by-step deployment docs come in Roadmap Phase 6. Minimum checklist:
- `DJANGO_SETTINGS_MODULE=config.settings.prod` (the wsgi/asgi default), a strong `SECRET_KEY`,
  `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `WAGTAILADMIN_BASE_URL`.
- Terminate HTTPS at nginx and forward `X-Forwarded-Proto`.
- PostgreSQL (`DB_ENGINE=postgres`), persistent media storage, `python manage.py collectstatic`.
- Configure SMTP/SES for enquiry notifications.
- Backups for the database and media; non-superuser editor accounts.
- Raise `SECURE_HSTS_SECONDS` to one year once HTTPS is confirmed.

## Project structure
```text
config/                 settings (base/dev/prod/test), URLs, wsgi/asgi
home/                   models, blocks, enquiry form/view, template tags, seed command
templates/              public website templates
static/css, static/js   visual system and small interactions
tests/                  pytest suite
docs/                   context, issues, architecture, design, roadmap
requirements/           base.txt (runtime), dev.txt (tests and lint)
```
