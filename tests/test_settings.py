import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
PROD_ENV = {"DJANGO_SETTINGS_MODULE": "config.settings.prod", "ALLOWED_HOSTS": "example.com"}
STRONG_KEY = "k" * 20 + "0123456789abcdefghijklmnopqrstuvwxyz!@#$%"


def run_check(env, *args):
    return subprocess.run(  # noqa: S603
        [sys.executable, "manage.py", "check", *args],
        env={**os.environ, **env},
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )


@pytest.mark.parametrize("module", ["wsgi", "asgi"])
def test_server_entrypoints_default_to_prod(module):
    source = (ROOT / "config" / f"{module}.py").read_text(encoding="utf-8")
    assert '"config.settings.prod"' in source


def test_prod_refuses_missing_secret_key():
    result = run_check({**PROD_ENV, "SECRET_KEY": ""})
    assert result.returncode != 0
    assert "SECRET_KEY must be set" in result.stderr


def test_prod_refuses_placeholder_hosts():
    result = run_check({**PROD_ENV, "SECRET_KEY": STRONG_KEY, "ALLOWED_HOSTS": "127.0.0.1,localhost"})
    assert result.returncode != 0
    assert "ALLOWED_HOSTS" in result.stderr


def test_prod_deploy_check_clean():
    result = run_check({**PROD_ENV, "SECRET_KEY": STRONG_KEY}, "--deploy", "--fail-level", "WARNING")
    assert result.returncode == 0, result.stdout + result.stderr
