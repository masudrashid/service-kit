#!/usr/bin/env bash
# Render start step: make sure the DB is ready, create the admin user, then serve.
set -o errexit -o pipefail
. "$(dirname "$0")/render-env.sh"

python manage.py migrate --noinput
python manage.py seed_demo --hostname "${RENDER_EXTERNAL_HOSTNAME:-localhost}" \
  --whatsapp "${DEMO_WHATSAPP:-}" --phone "${DEMO_PHONE:-}" --email "${DEMO_EMAIL:-}"
python manage.py ensure_superuser
exec gunicorn config.wsgi:application --bind "0.0.0.0:${PORT:-10000}" \
  --workers "${WEB_CONCURRENCY:-2}" --timeout 60 --access-logfile -
