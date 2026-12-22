"""Create the ShineWorks car wash demo: homepage, default Site, business settings and placeholder images.

Safe to run repeatedly: it only creates what is missing and never overwrites edited content.
"""

import io

from django.core.files.images import ImageFile
from django.core.management.base import BaseCommand
from django.db import transaction
from PIL import Image as PILImage
from PIL import ImageDraw, ImageFilter, ImageFont
from wagtail.images.models import Image
from wagtail.models import Page, Site

from home.models import BusinessSettings, HomePage

DEMO_TAG = "demo"

# (title, size, label) — generated placeholder art, replace with real photos in the admin.
HERO_IMAGE = ("Demo hero", (1800, 1100), "")  # no label: the hero headline sits on top
SERVICE_IMAGES = [
    ("Demo service exterior", (1200, 800), "EXTERIOR"),
    ("Demo service interior", (1200, 800), "INTERIOR"),
    ("Demo service detailing", (1200, 800), "DETAILING"),
]
GALLERY_IMAGES = [(f"Demo gallery {i}", (1200, 975), f"FINISH {i:02d}") for i in range(1, 7)]


def placeholder_jpeg(size, label, hue_shift=0) -> bytes:
    """A dark, glossy gradient with a soft glow and a label: on-brand placeholder art."""
    width, height = size
    img = PILImage.new("RGB", size)
    draw = ImageDraw.Draw(img)
    top = (8, 13, 22)
    bottom = (18 + hue_shift, 62, 85 + hue_shift // 2)
    for y in range(height):
        t = y / height
        draw.line([(0, y), (width, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    glow = PILImage.new("RGB", size, (0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    cx, cy, r = int(width * 0.68), int(height * 0.45), int(min(size) * 0.42)
    gdraw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(33, 199, 243))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=min(size) // 6))
    img = PILImage.blend(img, glow, 0.35)
    draw = ImageDraw.Draw(img)
    # A sweeping highlight line, like a reflection on paint.
    draw.arc(
        [int(-width * 0.2), int(height * 0.35), int(width * 1.2), int(height * 1.6)],
        200,
        330,
        fill=(184, 255, 92),
        width=4,
    )
    font = ImageFont.load_default(size=max(28, width // 18))
    if label:
        draw.text((int(width * 0.06), int(height * 0.78)), label, font=font, fill=(245, 247, 250))
    buffer = io.BytesIO()
    img.save(buffer, format="JPEG", quality=82, optimize=True, progressive=True)
    return buffer.getvalue()


def get_or_create_image(title, size, label, hue_shift=0) -> Image:
    existing = Image.objects.filter(title=title).first()
    if existing:
        return existing
    filename = title.lower().replace(" ", "-") + ".jpg"
    image = Image(title=title)
    image.file = ImageFile(io.BytesIO(placeholder_jpeg(size, label, hue_shift)), name=filename)
    image.save()
    image.tags.add(DEMO_TAG)
    return image


def homepage_body(hero, services, gallery):
    return [
        (
            "hero",
            {
                "eyebrow": "PREMIUM CAR CARE",
                "title": "A cleaner car. A better drive.",
                "description": "Give your vehicle the care it deserves with expert washing, detailing and protection.",
                "image": hero,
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
                        "image": services[0],
                    },
                    {
                        "title": "Interior detailing",
                        "description": "Deep interior cleaning for a fresher, more comfortable drive.",
                        "price": "From ৳1,499",
                        "image": services[1],
                    },
                    {
                        "title": "Full detailing",
                        "description": "A complete inside-and-out refresh for your vehicle.",
                        "price": "From ৳2,999",
                        "image": services[2],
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
            "gallery",
            {"eyebrow": "THE FINISH", "title": "The shine speaks for itself.", "images": gallery},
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
    ]


class Command(BaseCommand):
    help = "Create the demo homepage, default site, business settings and placeholder images (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--whatsapp", default="", help="WhatsApp number, digits only (e.g. 8801XXXXXXXXX)."
        )
        parser.add_argument("--phone", default="", help="Business phone number to show on the site.")
        parser.add_argument(
            "--email", default="", help="Business email (also receives enquiry notifications)."
        )
        parser.add_argument("--hostname", default="localhost", help="Hostname for the default Wagtail Site.")
        parser.add_argument("--no-images", action="store_true", help="Skip generating placeholder images.")

    @transaction.atomic
    def handle(self, *args, **options):
        root = Page.get_first_root_node()
        self.repair_root(root)
        self.remove_default_welcome_page(root)
        root = Page.get_first_root_node()  # re-read: treebeard caches numchild/paths on the instance

        home = HomePage.objects.first()
        if home is None:
            home = self.create_homepage(root, with_images=not options["no_images"])
            self.stdout.write(self.style.SUCCESS(f"Created demo homepage '{home.title}'."))
        else:
            self.stdout.write(f"Homepage '{home.title}' already exists; leaving its content unchanged.")

        site = Site.objects.filter(is_default_site=True).first()
        if site is None:
            site = Site.objects.create(
                hostname=options["hostname"],
                port=80,
                root_page=home,
                site_name="ShineWorks",
                is_default_site=True,
            )
            self.stdout.write(self.style.SUCCESS(f"Created default site '{site}'."))
        elif site.root_page_id != home.pk:
            site.root_page = home
            site.save(update_fields=["root_page"])
            self.stdout.write(self.style.SUCCESS(f"Pointed default site '{site}' at the homepage."))

        self.seed_settings(site, options)

    def repair_root(self, root):
        # Earlier failed runs (before this command used a transaction) left numchild out of sync,
        # which makes treebeard's add_child crash. Recount from the real rows.
        actual = root.get_children().count()
        if root.numchild != actual:
            Page.objects.filter(pk=root.pk).update(numchild=actual)
            self.stdout.write(f"Repaired page tree (root numchild {root.numchild} -> {actual}).")

    def remove_default_welcome_page(self, root):
        """Delete Wagtail's install-time 'Welcome' page (plain Page, slug 'home', no children)."""
        for page in root.get_children():
            if page.slug == "home" and page.specific_class is Page and page.numchild == 0:
                page.delete()
                self.stdout.write("Removed Wagtail's default 'Welcome' page.")

    def create_homepage(self, root, with_images: bool) -> HomePage:
        hero, services, gallery = None, [None, None, None], []
        if with_images:
            hero = get_or_create_image(*HERO_IMAGE)
            services = [get_or_create_image(*spec, hue_shift=i * 12) for i, spec in enumerate(SERVICE_IMAGES)]
            gallery = [get_or_create_image(*spec, hue_shift=i * 8) for i, spec in enumerate(GALLERY_IMAGES)]
        body = homepage_body(hero, services, gallery)
        if not gallery:
            body = [block for block in body if block[0] != "gallery"]  # gallery needs at least one image

        slug, n = "home", 1
        while root.get_children().filter(slug=slug).exists():
            n += 1
            slug = f"home-{n}"
        home = HomePage(
            title="ShineWorks Car Wash", slug=slug, intro="Premium car care, made effortless.", body=body
        )
        root.add_child(instance=home)
        home.save_revision().publish()
        return home

    def seed_settings(self, site, options):
        business = BusinessSettings.for_site(site)
        changed = []
        for field in ("whatsapp", "phone", "email"):
            model_field = "whatsapp_number" if field == "whatsapp" else field
            if options[field] and not getattr(business, model_field):
                setattr(business, model_field, options[field])
                changed.append(model_field)
        if not business.address:
            business.address = "Gulshan Avenue, Dhaka"
            changed.append("address")
        if changed or business.pk is None:
            business.full_clean(exclude=["logo", "site"])
            business.save()
            self.stdout.write(
                self.style.SUCCESS(f"Saved business settings ({', '.join(changed) or 'defaults'}).")
            )
        if not business.whatsapp_number:
            self.stdout.write(
                "Tip: no WhatsApp number set, so WhatsApp buttons are hidden. Add one in "
                "Admin > Settings > Business settings, or re-run with --whatsapp 8801XXXXXXXXX."
            )
