import re

from django import forms

from .models import Enquiry

PHONE_ALLOWED = re.compile(r"^\+?[0-9 ()\-.]{7,25}$")


class EnquiryForm(forms.ModelForm):
    # Honeypot: hidden from people with CSS; bots that fill every field get silently dropped.
    website = forms.CharField(required=False, label="Leave this field empty")

    class Meta:
        model = Enquiry
        fields = ["name", "phone", "email", "service", "message"]
        widgets = {"message": forms.Textarea(attrs={"rows": 3})}

    def clean_name(self):
        name = self.cleaned_data["name"].strip()
        if len(name) < 2:
            raise forms.ValidationError("Please enter your name.")
        return name

    def clean_phone(self):
        phone = self.cleaned_data["phone"].strip()
        digits = re.sub(r"\D", "", phone)
        if not PHONE_ALLOWED.match(phone) or not 7 <= len(digits) <= 15:
            raise forms.ValidationError("Please enter a valid phone number, e.g. +880 1712 345678.")
        return phone

    def clean_message(self):
        return self.cleaned_data["message"].strip()[:2000]

    def is_spam(self) -> bool:
        return bool(self.data.get("website"))
