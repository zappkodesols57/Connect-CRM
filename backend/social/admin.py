from django.contrib import admin

from .models import SocialAccount, SocialMonthlyMetric


@admin.register(SocialAccount)
class SocialAccountAdmin(admin.ModelAdmin):
    list_display = ("client", "platform", "handle", "assigned_to", "is_active")
    list_filter = ("platform", "is_active")
    search_fields = ("handle", "client__name")


@admin.register(SocialMonthlyMetric)
class SocialMonthlyMetricAdmin(admin.ModelAdmin):
    list_display = ("account", "month", "year", "followers", "target_followers", "actual_reach", "target_reach")
    list_filter = ("year", "month", "account__platform")
