from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import CustomUser


@admin.register(CustomUser)
class CustomUserAdmin(UserAdmin):
    """Lets the superuser manage roles and reset passwords from /django-admin/."""

    list_display = ("username", "first_name", "last_name", "role", "mobile_number", "client_profile", "is_active")
    list_filter = ("role", "is_active", "is_staff")
    search_fields = ("username", "first_name", "last_name", "email", "mobile_number")
    fieldsets = UserAdmin.fieldsets + (
        ("Connect CRM", {
            "fields": ("role", "mobile_number", "designation", "team_group", "avatar_color",
                       "can_assign_tasks", "client_profile"),
        }),
    )
