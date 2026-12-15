from django.contrib import admin

from .models import CalendarImport, Client


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ("name", "industry", "team_lead", "approval_rule", "is_active")
    filter_horizontal = ("members",)


@admin.register(CalendarImport)
class CalendarImportAdmin(admin.ModelAdmin):
    list_display = ("client", "year", "month", "file_name", "item_count", "imported_by", "imported_at")
