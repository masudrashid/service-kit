from django.core.management.base import BaseCommand
from wagtail.models import Page, Site

from home.models import HomePage


class Command(BaseCommand):
    help = "Create a starter homepage and default site settings."

    def handle(self, *args, **options):
        root = Page.get_first_root_node()
        if not HomePage.objects.exists():
            home = HomePage(
                title="ShineWorks Car Wash",
                slug="home",
                intro="Premium car care, made effortless.",
                body=[
                    (
                        "hero",
                        {
                            "eyebrow": "PREMIUM CAR CARE",
                            "title": "A cleaner car. A better drive.",
                            "description": "Give your vehicle the care it deserves with expert washing, detailing and protection.",
                            "primary_label": "Explore services",
                            "primary_url": "#services",
                            "secondary_label": "Chat on WhatsApp",
                        },
                    ),
                    (
                        "services",
                        {
                            "eyebrow": "WHAT WE DO",
                            "title": "Care for every detail.",
                            "intro": "From a quick refresh to a complete transformation, we make every arrival feel special.",
                            "services": [
                                {
                                    "title": "Exterior wash",
                                    "description": "A careful hand wash, wheel clean and streak-free finish.",
                                    "price": "From ৳499",
                                },
                                {
                                    "title": "Interior detailing",
                                    "description": "Deep interior cleaning for a fresher, more comfortable drive.",
                                    "price": "From ৳1,499",
                                },
                                {
                                    "title": "Full detailing",
                                    "description": "A complete inside-and-out refresh for your vehicle.",
                                    "price": "From ৳2,999",
                                },
                            ],
                        },
                    ),
                    (
                        "pricing",
                        {
                            "eyebrow": "SIMPLE, HONEST PRICING",
                            "title": "Choose your shine.",
                            "packages": [
                                {
                                    "name": "Essential",
                                    "price": "৳499",
                                    "description": "A quick, quality refresh.",
                                    "features": ["Exterior hand wash", "Wheel and tyre clean", "Hand dry"],
                                    "featured": False,
                                },
                                {
                                    "name": "Signature",
                                    "price": "৳1,499",
                                    "description": "Our most-loved complete clean.",
                                    "features": [
                                        "Everything in Essential",
                                        "Interior vacuum",
                                        "Dashboard cleaning",
                                        "Glass treatment",
                                    ],
                                    "featured": True,
                                },
                                {
                                    "name": "Ultimate",
                                    "price": "৳2,999",
                                    "description": "The full detailing experience.",
                                    "features": [
                                        "Everything in Signature",
                                        "Deep interior detailing",
                                        "Paint finish enhancement",
                                        "Premium protection",
                                    ],
                                    "featured": False,
                                },
                            ],
                        },
                    ),
                    (
                        "testimonials",
                        {
                            "title": "Drivers who love the difference.",
                            "items": [
                                {
                                    "quote": "The attention to detail is excellent. My car looks better than the day I bought it.",
                                    "customer": "A happy customer",
                                    "detail": "Signature package",
                                },
                                {
                                    "quote": "Friendly team, professional service and a fantastic finish.",
                                    "customer": "Returning customer",
                                    "detail": "Full detailing",
                                },
                            ],
                        },
                    ),
                    (
                        "cta",
                        {
                            "title": "Ready to bring back the showroom shine?",
                            "body": "Talk to our team and find the right care for your car.",
                            "button_label": "Get in touch",
                        },
                    ),
                ],
            )
            root.add_child(instance=home)
            home.save_revision().publish()
            Site.objects.update_or_create(
                is_default_site=True,
                defaults={
                    "hostname": "localhost",
                    "port": 8000,
                    "root_page": home,
                    "site_name": "ShineWorks",
                },
            )
            self.stdout.write(self.style.SUCCESS("Created demo homepage."))
        else:
            self.stdout.write("A homepage already exists; leaving it unchanged.")
