import os

from .base import *

DEBUG = True
SECRET_KEY = os.getenv("SECRET_KEY") or "dev-only-insecure-key"  # noqa: S105
EMAIL_BACKEND = os.getenv("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")
