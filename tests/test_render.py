"""Render demo hosting: admin bootstrap, media serving and hostname handling."""

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import override_settings
from django.urls import clear_url_caches

from tests.test_settings import PROD_ENV, STRONG_KEY, run_check


@pytest.mark.django_db
def test_ensure_superuser_creates_then_updates(monkeypatch):
    monkeypatch.setenv("DJANGO_SUPERUSER_USERNAME", "demo")
    monkeypatch.setenv("DJANGO_SUPERUSER_PASSWORD", "first-pass-123")
    call_command("ensure_superuser", verbosity=0)
    monkeypatch.setenv("DJANGO_SUPERUSER_PASSWORD", "second-pass-456")
    call_command("ensure_superuser", verbosity=0)

    user = get_user_model().objects.get(username="demo")
    assert user.is_superuser and user.is_staff
    assert user.check_password("second-pass-456")


@pytest.mark.django_db
def test_ensure_superuser_skips_without_env(monkeypatch):
    monkeypatch.delenv("DJANGO_SUPERUSER_USERNAME", raising=False)
    monkeypatch.delenv("DJANGO_SUPERUSER_PASSWORD", raising=False)
    call_command("ensure_superuser", verbosity=0)
    assert not get_user_model().objects.exists()


@pytest.fixture
def media_file(tmp_path):
    (tmp_path / "hello.txt").write_text("hi", encoding="utf-8")
    return tmp_path


def _reload_urls():
    import importlib

    import config.urls

    clear_url_caches()
    importlib.reload(config.urls)


@pytest.mark.django_db
def test_media_served_only_when_enabled(client, media_file):
    try:
        with override_settings(SERVE_MEDIA=True, MEDIA_ROOT=media_file):
            _reload_urls()
            assert client.get("/media/hello.txt").status_code == 200
        with override_settings(SERVE_MEDIA=False, MEDIA_ROOT=media_file):
            _reload_urls()
            assert client.get("/media/hello.txt").status_code == 404
    finally:
        _reload_urls()


def test_render_hostname_satisfies_prod_checks():
    env = {
        **PROD_ENV,
        "ALLOWED_HOSTS": "",
        "SECRET_KEY": STRONG_KEY,
        "RENDER_EXTERNAL_HOSTNAME": "demo.onrender.com",
    }
    result = run_check(env, "--deploy", "--fail-level", "WARNING")
    assert result.returncode == 0, result.stdout + result.stderr
