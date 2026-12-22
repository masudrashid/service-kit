import re
from urllib.parse import unquote

import pytest
from wagtail.models import Site

from home.models import BusinessSettings, HomePage
from home.templatetags.home_tags import css_color, whatsapp_url


def test_whatsapp_url():
    assert whatsapp_url("", "hi") == ""
    assert (
        whatsapp_url("+880 1700-000000", "Hi there & more")
        == "https://wa.me/8801700000000?text=Hi%20there%20%26%20more"
    )


def test_css_color_rejects_injection():
    assert css_color("#21c7f3", "#000000") == "#21c7f3"
    assert css_color("red;} body{display:none", "#000000") == "#000000"


@pytest.mark.django_db
def test_homepage_has_unique_contact_id(client, seeded):
    html = client.get("/").content.decode()
    assert html.count('id="contact"') == 1


@pytest.mark.django_db
def test_custom_service_whatsapp_message_not_mangled(client, seeded):
    home = HomePage.objects.get()
    services = next(b for b in home.body if b.block_type == "services")
    services.value["services"][0]["whatsapp_message"] = "CUSTOM MSG"
    home.save()

    html = client.get("/").content.decode()
    texts = [unquote(t) for t in re.findall(r'wa\.me/\d+\?text=([^"]+)"', html)]
    assert "CUSTOM MSG" in texts
    assert any(t.startswith("Hello! I'm interested in Interior detailing") for t in texts)


@pytest.mark.django_db
def test_whatsapp_hidden_without_number(client, db):
    from django.core.management import call_command

    call_command("seed_demo", "--no-images", verbosity=0)
    html = client.get("/").content.decode()
    assert "wa.me" not in html


@pytest.mark.django_db
def test_theme_color_validation(seeded):
    from django.core.exceptions import ValidationError

    business = BusinessSettings.for_site(Site.objects.get(is_default_site=True))
    business.primary_color = "red;} body{display:none"
    with pytest.raises(ValidationError):
        business.full_clean()


def test_accent_headline_splits_and_escapes():
    from home.templatetags.home_tags import accent_headline

    assert (
        accent_headline("A cleaner car. A better drive.") == "A cleaner car.<br><span>A better drive.</span>"
    )
    assert accent_headline("One line only") == "One line only"
    assert "<script>" not in accent_headline("Hi. <script>x</script>")


@pytest.mark.django_db
def test_homepage_renders_demo_photos(client, seeded):
    html = client.get("/").content.decode()
    assert 'fetchpriority="high"' in html
    assert html.count('loading="lazy"') >= 9  # 3 service + 6 gallery images
    assert "SUV covered in snow foam" in html  # gallery alt text comes from the image title
