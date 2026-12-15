from django.contrib import admin

from .models import Designation, Profile


@admin.register(Designation)
class DesignationAdmin(admin.ModelAdmin):
    list_display = ("name",)


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "designation", "is_first_approver", "client")
    list_filter = ("role", "designation", "is_first_approver")
