from django.urls import reverse
from wagtail import hooks
from wagtail.admin.menu import MenuItem


@hooks.register("register_admin_menu_item")
def register_enquiries_menu():
    return MenuItem("Enquiries", reverse("wagtailsnippets_home_enquiry:list"), icon_name="mail", order=800)
