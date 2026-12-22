# Sourced by render-build.sh and render-start.sh.
# Render's generated secrets are 44 base64 chars; Django (and our prod settings) want 50+.
# Stretch it deterministically with SHA-512 (same key on every boot, so sessions survive restarts).
if [ -n "${SECRET_KEY:-}" ] && [ "${#SECRET_KEY}" -lt 50 ]; then
  SECRET_KEY="$(python -c 'import hashlib, os; print(hashlib.sha512(os.environ["SECRET_KEY"].encode()).hexdigest())')"
  export SECRET_KEY
fi
