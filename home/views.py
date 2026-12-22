from django.contrib import messages
from django.shortcuts import redirect
from django.views.decorators.http import require_POST

from .models import Enquiry


@require_POST
def enquiry(request):
    Enquiry.objects.create(
        name=request.POST.get("name", "").strip(),
        phone=request.POST.get("phone", "").strip(),
        email=request.POST.get("email", "").strip(),
        service=request.POST.get("service", "").strip(),
        message=request.POST.get("message", "").strip(),
    )
    messages.success(request, "Thanks! Your request has been received. We'll get back to you soon.")
    return redirect(request.META.get("HTTP_REFERER", "/") + "#contact")
