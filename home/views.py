import logging

from django.conf import settings
from django.contrib import messages
from django.core.cache import cache
from django.core.mail import send_mail
from django.shortcuts import redirect
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_POST
from wagtail.models import Site

from .forms import EnquiryForm
from .models import BusinessSettings

logger = logging.getLogger(__name__)

FORM_SESSION_KEY = "enquiry_form"
FORM_ANCHOR = "#contact"


def client_ip(request) -> str:
    if settings.TRUST_X_FORWARDED_FOR:
        forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "")


def safe_return_url(request) -> str:
    """Where to send the visitor back to: the posted `next`, else the referer, if it is on this site."""
    for candidate in (request.POST.get("next", ""), request.META.get("HTTP_REFERER", "")):
        if candidate and url_has_allowed_host_and_scheme(
            candidate, allowed_hosts={request.get_host()}, require_https=request.is_secure()
        ):
            return candidate.split("#", 1)[0]
    return "/"


def rate_limited(request) -> bool:
    key = f"enquiry-rate:{client_ip(request)}"
    cache.add(key, 0, timeout=settings.ENQUIRY_RATE_WINDOW)
    try:
        count = cache.incr(key)
    except ValueError:  # key expired between add() and incr()
        cache.set(key, 1, timeout=settings.ENQUIRY_RATE_WINDOW)
        count = 1
    return count > settings.ENQUIRY_RATE_LIMIT


def notify(request, enquiry) -> None:
    site = Site.find_for_request(request)
    business = BusinessSettings.for_site(site) if site else None
    recipients = list(settings.ENQUIRY_NOTIFICATION_EMAILS)
    if business and business.email and business.email not in recipients:
        recipients.append(business.email)
    if not recipients:
        return
    body = "\n".join(
        [
            f"Name: {enquiry.name}",
            f"Phone: {enquiry.phone}",
            f"Email: {enquiry.email or '-'}",
            f"Service: {enquiry.service or '-'}",
            "",
            enquiry.message or "(no message)",
        ]
    )
    try:
        send_mail(f"New enquiry from {enquiry.name}", body, None, recipients)
    except Exception:  # an email outage must never lose the enquiry or break the page
        logger.exception("Failed to send enquiry notification for enquiry %s", enquiry.pk)


@require_POST
def enquiry(request):
    return_url = safe_return_url(request)
    form = EnquiryForm(request.POST)

    if form.is_spam():
        # Pretend success so bots learn nothing.
        messages.success(request, "Thanks! Your request has been received. We'll get back to you soon.")
        return redirect(return_url + FORM_ANCHOR)

    if rate_limited(request):
        messages.error(request, "Too many requests. Please try again later or contact us on WhatsApp.")
        return redirect(return_url + FORM_ANCHOR)

    if not form.is_valid():
        # Keep what they typed and the errors, and show them on the page they came from.
        data = request.POST.dict()
        data.pop("csrfmiddlewaretoken", None)
        request.session[FORM_SESSION_KEY] = {"data": data}
        messages.error(request, "Please check the highlighted fields and try again.")
        return redirect(return_url + FORM_ANCHOR)

    enquiry_obj = form.save()
    notify(request, enquiry_obj)
    messages.success(request, "Thanks! Your request has been received. We'll get back to you soon.")
    return redirect(return_url + FORM_ANCHOR)
