import pytest
from django.core import mail
from django.urls import reverse

from home.models import Enquiry

VALID = {"name": "Alex Morgan", "phone": "+880 1712 345678", "email": "", "service": "Full detailing"}


def test_enquiry_url_is_not_doubled():
    assert reverse("enquiry") == "/enquiry/"


@pytest.mark.django_db
def test_get_not_allowed(client):
    assert client.get(reverse("enquiry")).status_code == 405


@pytest.mark.django_db
def test_valid_enquiry_saved_and_notified(client, seeded, settings):
    settings.ENQUIRY_NOTIFICATION_EMAILS = ["ops@example.com"]
    response = client.post(reverse("enquiry"), {**VALID, "next": "/"})
    assert response.status_code == 302
    assert response["Location"] == "/#contact"
    assert Enquiry.objects.get().name == "Alex Morgan"
    assert len(mail.outbox) == 1
    assert set(mail.outbox[0].to) == {"ops@example.com", "owner@example.com"}


@pytest.mark.django_db
@pytest.mark.parametrize(
    "data",
    [
        {"name": "", "phone": ""},
        {"name": "Alex", "phone": "abc"},
        {"name": "Alex", "phone": "123"},
        {"name": "Alex", "phone": "+880 1712 345678", "email": "not-an-email"},
    ],
)
def test_invalid_enquiry_rejected_and_errors_shown(client, seeded, data):
    response = client.post(reverse("enquiry"), {**data, "next": "/"}, follow=True)
    assert Enquiry.objects.count() == 0
    assert b"field-error" in response.content
    assert b"Please check the highlighted fields" in response.content


@pytest.mark.django_db
def test_invalid_enquiry_keeps_typed_values(client, seeded):
    response = client.post(
        reverse("enquiry"), {"name": "Alex Morgan", "phone": "x", "next": "/"}, follow=True
    )
    assert b'value="Alex Morgan"' in response.content


@pytest.mark.django_db
@pytest.mark.parametrize(
    "referer",
    ["https://evil.example.com/phish", "//evil.example.com/", "javascript:alert(1)"],
)
def test_no_open_redirect(client, referer):
    response = client.post(reverse("enquiry"), VALID, HTTP_REFERER=referer)
    assert response["Location"] == "/#contact"


@pytest.mark.django_db
def test_redirect_back_to_same_site_page_strips_fragment(client):
    response = client.post(reverse("enquiry"), {**VALID, "next": "/about/#team"})
    assert response["Location"] == "/about/#contact"


@pytest.mark.django_db
def test_honeypot_drops_silently(client):
    response = client.post(reverse("enquiry"), {**VALID, "website": "http://spam.example"})
    assert response.status_code == 302
    assert Enquiry.objects.count() == 0


@pytest.mark.django_db
def test_rate_limit(client, settings):
    settings.ENQUIRY_RATE_LIMIT = 2
    for _ in range(3):
        client.post(reverse("enquiry"), VALID)
    assert Enquiry.objects.count() == 2


@pytest.mark.django_db
def test_email_failure_does_not_lose_enquiry(client, seeded, settings, monkeypatch):
    def boom(*args, **kwargs):
        raise ConnectionError("SMTP down")

    monkeypatch.setattr("home.views.send_mail", boom)
    response = client.post(reverse("enquiry"), VALID)
    assert response.status_code == 302
    assert Enquiry.objects.count() == 1
