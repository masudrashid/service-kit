from django import forms
from django.core.validators import RegexValidator
from django.db import models
from wagtail import blocks
from wagtail.admin.panels import FieldPanel, MultiFieldPanel
from wagtail.contrib.settings.models import BaseSiteSetting, register_setting
from wagtail.fields import StreamField
from wagtail.images.blocks import ImageChooserBlock
from wagtail.models import Page
from wagtail.snippets.models import register_snippet


class HeroBlock(blocks.StructBlock):
    eyebrow = blocks.CharBlock(required=False, default="PREMIUM CAR CARE")
    title = blocks.CharBlock(default="A cleaner car. A better drive.")
    description = blocks.TextBlock(
        default="Give your vehicle the care it deserves with expert washing, detailing and protection."
    )
    image = ImageChooserBlock(required=False)
    primary_label = blocks.CharBlock(default="Explore services")
    primary_url = blocks.CharBlock(default="#services")
    secondary_label = blocks.CharBlock(required=False, default="Chat on WhatsApp")

    class Meta:
        icon = "image"
        label = "Hero banner"


class TextSectionBlock(blocks.StructBlock):
    eyebrow = blocks.CharBlock(required=False)
    title = blocks.CharBlock()
    body = blocks.RichTextBlock()

    class Meta:
        icon = "doc-full"
        label = "Text section"


class ServiceItemBlock(blocks.StructBlock):
    title = blocks.CharBlock()
    description = blocks.TextBlock()
    price = blocks.CharBlock(required=False, help_text="Example: From ৳499")
    image = ImageChooserBlock(required=False)
    whatsapp_message = blocks.CharBlock(required=False, help_text="Optional custom WhatsApp enquiry message.")

    class Meta:
        icon = "pick"
        label = "Service card"


class ServicesBlock(blocks.StructBlock):
    eyebrow = blocks.CharBlock(required=False, default="WHAT WE DO")
    title = blocks.CharBlock(default="Care for every detail.")
    intro = blocks.TextBlock(required=False)
    services = blocks.ListBlock(ServiceItemBlock(), min_num=1)

    class Meta:
        icon = "list-ul"
        label = "Services grid"


class PackageItemBlock(blocks.StructBlock):
    name = blocks.CharBlock()
    price = blocks.CharBlock()
    description = blocks.TextBlock(required=False)
    features = blocks.ListBlock(blocks.CharBlock())
    featured = blocks.BooleanBlock(required=False, default=False)

    class Meta:
        icon = "tag"
        label = "Pricing package"


class PricingBlock(blocks.StructBlock):
    eyebrow = blocks.CharBlock(required=False, default="SIMPLE, HONEST PRICING")
    title = blocks.CharBlock(default="Choose your shine.")
    packages = blocks.ListBlock(PackageItemBlock(), min_num=1)

    class Meta:
        icon = "table"
        label = "Pricing packages"


class GalleryBlock(blocks.StructBlock):
    eyebrow = blocks.CharBlock(required=False, default="THE FINISH")
    title = blocks.CharBlock(default="The shine speaks for itself.")
    images = blocks.ListBlock(ImageChooserBlock(), min_num=1)

    class Meta:
        icon = "images"
        label = "Gallery"


class TestimonialItemBlock(blocks.StructBlock):
    quote = blocks.TextBlock()
    customer = blocks.CharBlock()
    detail = blocks.CharBlock(required=False)

    class Meta:
        icon = "user"
        label = "Testimonial"


class TestimonialsBlock(blocks.StructBlock):
    title = blocks.CharBlock(default="Drivers who love the difference.")
    items = blocks.ListBlock(TestimonialItemBlock(), min_num=1)

    class Meta:
        icon = "user"
        label = "Testimonials"


class CTASectionBlock(blocks.StructBlock):
    title = blocks.CharBlock(default="Ready to bring back the showroom shine?")
    body = blocks.TextBlock(required=False)
    button_label = blocks.CharBlock(default="Talk to our team")

    class Meta:
        icon = "placeholder"
        label = "Call to action"


class HomePage(Page):
    intro = models.CharField(max_length=250, blank=True)
    body = StreamField(
        [
            ("hero", HeroBlock()),
            ("text", TextSectionBlock()),
            ("services", ServicesBlock()),
            ("pricing", PricingBlock()),
            ("gallery", GalleryBlock()),
            ("testimonials", TestimonialsBlock()),
            ("cta", CTASectionBlock()),
        ],
        use_json_field=True,
        blank=True,
    )

    content_panels = Page.content_panels + [
        FieldPanel("intro"),
        FieldPanel("body"),
    ]

    subpage_types = ["home.StandardPage"]
    parent_page_types = ["wagtailcore.Page"]

    class Meta:
        verbose_name = "Home page"


class StandardPage(Page):
    intro = models.CharField(max_length=250, blank=True)
    body = StreamField(
        [
            ("text", TextSectionBlock()),
            ("services", ServicesBlock()),
            ("gallery", GalleryBlock()),
            ("cta", CTASectionBlock()),
        ],
        use_json_field=True,
        blank=True,
    )
    content_panels = Page.content_panels + [FieldPanel("intro"), FieldPanel("body")]
    parent_page_types = ["home.HomePage", "home.StandardPage"]


hex_color_validator = RegexValidator(
    regex=r"^#[0-9a-fA-F]{6}$",
    message="Enter a colour as #RRGGBB, for example #21c7f3.",
)
whatsapp_number_validator = RegexValidator(
    regex=r"^[1-9][0-9]{7,14}$",
    message="Digits only, in international format without + or spaces, for example 8801712345678.",
)
COLOR_WIDGET = forms.TextInput(attrs={"type": "color"})


@register_setting
class BusinessSettings(BaseSiteSetting):
    business_name = models.CharField(max_length=120, default="ShineWorks")
    tagline = models.CharField(max_length=180, default="Premium car care, made effortless.")
    logo = models.ForeignKey(
        "wagtailimages.Image", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    whatsapp_number = models.CharField(
        max_length=30,
        blank=True,
        validators=[whatsapp_number_validator],
        help_text="International format, digits only. Example: 8801XXXXXXXXX",
    )
    whatsapp_message = models.CharField(
        max_length=250, default="Hello! I'd like to know more about your car wash services."
    )
    phone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=250, blank=True)
    primary_color = models.CharField(max_length=7, default="#21c7f3", validators=[hex_color_validator])
    accent_color = models.CharField(max_length=7, default="#b8ff5c", validators=[hex_color_validator])
    dark_color = models.CharField(max_length=7, default="#080d16", validators=[hex_color_validator])
    instagram_url = models.URLField(blank=True)
    facebook_url = models.URLField(blank=True)

    panels = [
        MultiFieldPanel(
            [FieldPanel("business_name"), FieldPanel("tagline"), FieldPanel("logo")], heading="Brand"
        ),
        MultiFieldPanel(
            [
                FieldPanel("primary_color", widget=COLOR_WIDGET),
                FieldPanel("accent_color", widget=COLOR_WIDGET),
                FieldPanel("dark_color", widget=COLOR_WIDGET),
            ],
            heading="Theme colors",
        ),
        MultiFieldPanel(
            [FieldPanel("whatsapp_number"), FieldPanel("whatsapp_message")], heading="WhatsApp enquiries"
        ),
        MultiFieldPanel(
            [
                FieldPanel("phone"),
                FieldPanel("email"),
                FieldPanel("address"),
                FieldPanel("instagram_url"),
                FieldPanel("facebook_url"),
            ],
            heading="Contact and social",
        ),
    ]


@register_snippet
class Enquiry(models.Model):
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=40)
    email = models.EmailField(blank=True)
    service = models.CharField(max_length=120, blank=True)
    message = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    panels = [
        FieldPanel("name"),
        FieldPanel("phone"),
        FieldPanel("email"),
        FieldPanel("service"),
        FieldPanel("message"),
    ]
    list_display = ["name", "phone", "service", "created_at"]
    search_fields = ["name", "phone", "service"]
    ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} — {self.service or 'General enquiry'}"
