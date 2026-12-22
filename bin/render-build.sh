#!/usr/bin/env bash
# Render build step. Everything written here (static files, the SQLite DB, imported demo photos)
# is baked into the deploy, so every boot starts from the same clean demo.
set -o errexit -o pipefail
. "$(dirname "$0")/render-env.sh"

python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python manage.py collectstatic --noinput
python manage.py migrate --noinput
python manage.py seed_demo --hostname "${RENDER_EXTERNAL_HOSTNAME:-localhost}" \
  --whatsapp "${DEMO_WHATSAPP:-}" --phone "${DEMO_PHONE:-}" --email "${DEMO_EMAIL:-}"
