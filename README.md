# ShineWorks — Vehicle Services Website Template

A reusable, CMS-driven Car Wash website starter built with Django, Wagtail, PostgreSQL-ready settings, and custom responsive CSS.

## Included
- Public Car Wash homepage and editable CMS pages
- Wagtail admin for pages, content blocks, images, and site settings
- Editable hero, service cards, pricing/packages, gallery, testimonials, contact details
- Configurable floating WhatsApp button and service-specific enquiry links
- Configurable branding colors, logo, phone, email, address, social links and WhatsApp number
- Responsive layouts and lightweight CSS/JavaScript (no frontend build step required)
- SQLite by default for quick local development; PostgreSQL configuration supported

## Requirements
- Python 3.11+
- pip
- Optional: PostgreSQL 14+ for production-like local setup

## Quick start (Windows PowerShell)
```powershell
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py makemigrations home
python manage.py migrate
python manage.py seed_demo
python manage.py createsuperuser
python manage.py runserver
```
Open:
- Website: http://127.0.0.1:8000/
- Admin: http://127.0.0.1:8000/admin/

## Quick start (Linux/macOS)
```bash
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
python manage.py makemigrations home
python manage.py migrate
python manage.py seed_demo
python manage.py createsuperuser
python manage.py runserver
```

## First-time content setup
1. Sign in at `/admin/`.
2. Open **Settings → Site settings** and edit the business name, WhatsApp number, phone, email, address, and theme colors.
3. Open **Pages** and edit the homepage. The homepage uses editable StreamField sections.
4. Add service pages or ordinary pages using the Wagtail page explorer.
5. Upload images through the Wagtail image library and select them in page fields/blocks.
6. Add your own WhatsApp number in international format, digits only, e.g. `8801XXXXXXXXX`. Do not include `+`, spaces or hyphens.

## WhatsApp behaviour
- Floating WhatsApp button appears on all public pages.
- Number and default greeting are editable in Site settings.
- Service cards can provide their own pre-filled enquiry text.
- If no WhatsApp number is configured, the floating button is hidden.
- WhatsApp links open `https://wa.me/<number>?text=<encoded-message>`.

## PostgreSQL (optional)
Set these in `.env`:
```env
DB_ENGINE=postgres
DB_NAME=carwash
DB_USER=postgres
DB_PASSWORD=your-password
DB_HOST=127.0.0.1
DB_PORT=5432
```
Then run migrations. Install `psycopg[binary]` (included in requirements).

## Production checklist
- Set `DEBUG=False` and a strong `SECRET_KEY`.
- Set `ALLOWED_HOSTS` to your domain.
- Configure HTTPS and secure cookies at your reverse proxy.
- Use PostgreSQL and persistent media storage (S3-compatible storage recommended).
- Run `python manage.py collectstatic`.
- Configure backups for database and uploaded media.
- Review Wagtail user permissions and create non-superuser editor accounts.
- Configure email delivery for form notifications.
- Replace demo imagery/content and add legally appropriate privacy/terms pages.

## Project structure
```text
config/                 Django project settings and URLs
home/                   Homepage, content blocks, snippets, settings
templates/              Public website templates
static/css/             Responsive visual system
static/js/              Lightweight interactions
media/                  Local development uploads (created at runtime)
manage.py
requirements.txt
.env.example
```

## Notes
This is a runnable starter, not a hosted deployment. The project uses editable Wagtail content rather than allowing arbitrary HTML editing, which is safer and easier to maintain. A booking request form is included as an enquiry capture starting point; production email/CRM delivery must be configured for your environment.
