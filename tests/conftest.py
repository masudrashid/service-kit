import pytest
from django.core.cache import cache
from django.core.management import call_command


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def seeded(db):
    """A fresh install (including Wagtail's default Welcome page) after running seed_demo."""
    call_command("seed_demo", "--whatsapp", "8801700000000", "--email", "owner@example.com", verbosity=0)
