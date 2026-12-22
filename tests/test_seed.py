import pytest
from django.core.management import call_command
from wagtail.models import Page, Site

from home.models import BusinessSettings, HomePage


@pytest.mark.django_db
def test_seed_on_fresh_install_replaces_welcome_page(client):
    assert Page.objects.filter(depth=2, slug="home").exists()  # Wagtail's Welcome page

    call_command("seed_demo", verbosity=0)

    home = HomePage.objects.get()
    site = Site.objects.get(is_default_site=True)
    assert site.root_page_id == home.pk
    assert home.live
    assert not Page.objects.filter(depth=2).exclude(pk=home.pk).exists()
    response = client.get("/")
    assert response.status_code == 200
    assert b"A cleaner car" in response.content


@pytest.mark.django_db
def test_seed_is_idempotent():
    call_command("seed_demo", verbosity=0)
    call_command("seed_demo", verbosity=0)
    assert HomePage.objects.count() == 1
    assert Site.objects.filter(is_default_site=True).count() == 1


@pytest.mark.django_db
def test_seed_repairs_corrupted_root_numchild():
    root = Page.get_first_root_node()
    Page.objects.filter(pk=root.pk).update(numchild=3)  # what failed runs left behind

    call_command("seed_demo", "--no-images", verbosity=0)

    assert HomePage.objects.count() == 1
    root = Page.get_first_root_node()
    assert root.numchild == root.get_children().count()


@pytest.mark.django_db
def test_seed_sets_settings_without_overwriting():
    call_command("seed_demo", "--whatsapp", "8801700000000", verbosity=0)
    site = Site.objects.get(is_default_site=True)
    business = BusinessSettings.for_site(site)
    assert business.whatsapp_number == "8801700000000"

    business.whatsapp_number = "8801811111111"
    business.save()
    call_command("seed_demo", "--whatsapp", "8801700000000", verbosity=0)
    business.refresh_from_db()
    assert business.whatsapp_number == "8801811111111"
