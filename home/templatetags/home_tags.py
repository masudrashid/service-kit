import re
from urllib.parse import quote

from django import template
from django.utils.html import conditional_escape, format_html

from home.forms import EnquiryForm

register = template.Library()

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


@register.simple_tag
def whatsapp_url(number, message=""):
    """`https://wa.me/<digits>?text=<message>`, or "" when no valid number is configured."""
    digits = re.sub(r"\D", "", str(number or ""))
    if not digits:
        return ""
    url = f"https://wa.me/{digits}"
    if message:
        url += "?text=" + quote(str(message), safe="")
    return url


@register.simple_tag
def service_enquiry_message(service_title, custom_message=""):
    """Custom per-service WhatsApp text if set, else a default that names the service."""
    if custom_message:
        return custom_message
    return f"Hello! I'm interested in {service_title}. Could you please share details and pricing?"


@register.filter
def css_color(value, fallback="#000000"):
    """Only ever emit a #RRGGBB value into CSS (defence in depth on top of model validation)."""
    value = str(value or "")
    return value if HEX.match(value) else fallback


@register.simple_tag(takes_context=True)
def enquiry_form(context):
    """The enquiry form; re-populated with data and errors after a failed submission (one-shot)."""
    request = context.get("request")
    stashed = request.session.pop("enquiry_form", None) if request is not None else None
    if not stashed:
        return EnquiryForm()
    form = EnquiryForm(data=stashed.get("data", {}))
    form.is_valid()  # recompute errors for display
    return form


HEADLINE_SPLIT = re.compile(r"^(.+?[.!?])\s+(\S.*)$", re.DOTALL)


@register.filter
def accent_headline(value):
    """Two-line headline: 'A cleaner car. A better drive.' -> 'A cleaner car.<br><span>A better drive.</span>'.

    Splits after the first sentence; the second part gets the accent style. Text is escaped.
    """
    text = str(value or "")
    match = HEADLINE_SPLIT.match(text)
    if not match:
        return conditional_escape(text)
    return format_html("{}<br><span>{}</span>", match.group(1), match.group(2))
