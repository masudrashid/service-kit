"""Create the ShineWorks car wash demo: homepage, default Site, business settings and demo photos.

Safe to run repeatedly: it only creates what is missing and never overwrites edited content.
Demo photos live in home/demo_assets/carwash/ (free Pexels photos, see CREDITS.md there).
"""

from pathlib import Path

from django.core.files.images import ImageFile
from django.core.management.base import BaseCommand
from django.db import transaction
from wagtail.images.models import Image
from wagtail.models import Page, Site

from home.models import BusinessSettings, HomePage

DEMO_TAG = "demo"
ASSET_DIR = Path(__file__).resolve().parents[2] / "demo_assets" / "carwash"

# (asset file, image title, legacy title). The legacy title matches the generated placeholder art
# that earlier versions of this command created; such images get the real photo swapped in.
HERO_IMAGE = ("hero-foam-bay.jpg", "Snow foam wash in the detailing bay", "Demo hero")
SERVICE_IMAGES = [
    ("service-exterior.jpg", "Exterior foam wash", "Demo service exterior"),
    ("service-interior.jpg", "Interior detailing", "Demo service interior"),
    ("service-detailing.jpg", "Machine polishing", "Demo service detailing"),
]
GALLERY_IMAGES = [
    ("gallery-snow-foam-suv.jpg", "SUV covered in snow foam", "Demo gallery 1"),
    ("gallery-foam-glass.jpg", "Foam on glass and mirror", "Demo gallery 2"),
    ("gallery-final-dry.jpg", "Final dry on a white sports car", "Demo gallery 3"),
    ("gallery-wheel-rinse.jpg", "Wheel and tyre foam rinse", "Demo gallery 4"),
    ("gallery-machine-polish.jpg", "Machine polish on the bonnet", "Demo gallery 5"),
    ("gallery-wash-tunnel.jpg", "Car in the wash tunnel", "Demo gallery 6"),
]


def _attach_file(image: Image, asset: str) -> None:
    path = ASSET_DIR / asset
    with path.open("rb") as fh:
        image.file = ImageFile(fh, name=asset)
        image.file_size = None
        image.file_hash = ""
        image.focal_point_x = image.focal_point_y = None
        image.focal_point_width = image.focal_point_height = None
        image.save()


def get_or_create_image(asset, title, legacy_title) -> tuple[Image, bool]:
    """Return (image, changed). Reuses an image by title; upgrades old generated placeholders."""
    existing = Image.objects.filter(title=title).first()
    if existing:
        return existing, False
    legacy = Image.objects.filter(title=legacy_title, tags__name=DEMO_TAG).first()
    if legacy:
        legacy.renditions.all().delete()
        legacy.title = title
        _attach_file(legacy, asset)
        return legacy, True
    image = Image(title=title)
    _attach_file(image, asset)
    image.tags.add(DEMO_TAG)
    return image, True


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
                    {
                        "quote": "Booked on WhatsApp in two minutes. The interior smells and looks brand new.",
                        "customer": "Weekly regular",
                        "detail": "Interior detailing",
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
    help = "Create the demo homepage, default site, business settings and demo photos (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--whatsapp", default="", help="WhatsApp number, digits only (e.g. 8801XXXXXXXXX)."
        )
        parser.add_argument("--phone", default="", help="Business phone number to show on the site.")
        parser.add_argument(
            "--email", default="", help="Business email (also receives enquiry notifications)."
        )
        parser.add_argument("--hostname", default="localhost", help="Hostname for the default Wagtail Site.")
        parser.add_argument("--no-images", action="store_true", help="Skip importing the demo photos.")

    @transaction.atomic
    def handle(self, *args, **options):
        root = Page.get_first_root_node()
        self.repair_root(root)
        self.remove_default_welcome_page(root)
        root = Page.get_first_root_node()  # re-read: treebeard caches numchild/paths on the instance

        home = HomePage.objects.first()
        # Import photos for a new homepage, or to upgrade placeholders from an older seed; otherwise leave
        # the image library alone.
        images = None
        if not options["no_images"] and (home is None or Image.objects.filter(tags__name=DEMO_TAG).exists()):
            images = self.import_images()

        if home is None:
            home = self.create_homepage(root, images)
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

    def import_images(self):
        changed = 0

        def load(spec):
            nonlocal changed
            image, was_changed = get_or_create_image(*spec)
            changed += was_changed
            return image

        hero = load(HERO_IMAGE)
        services = [load(spec) for spec in SERVICE_IMAGES]
        gallery = [load(spec) for spec in GALLERY_IMAGES]
        if changed:
            self.stdout.write(self.style.SUCCESS(f"Imported {changed} demo photo(s)."))
        return hero, services, gallery

    def create_homepage(self, root, images) -> HomePage:
        hero, services, gallery = images or (None, [None, None, None], [])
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
