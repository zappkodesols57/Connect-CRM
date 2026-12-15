from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class SocialAccount(models.Model):
    """One social media profile of a client (e.g. Instagram @brand)."""

    PLATFORM_CHOICES = [
        ("FACEBOOK", "Facebook"),
        ("INSTAGRAM", "Instagram"),
        ("LINKEDIN", "LinkedIn"),
        ("PINTEREST", "Pinterest"),
        ("YOUTUBE", "YouTube"),
    ]

    client = models.ForeignKey("clients.Client", on_delete=models.CASCADE, related_name="social_accounts")
    platform = models.CharField(max_length=20, choices=PLATFORM_CHOICES)
    handle = models.CharField(max_length=150)
    profile_url = models.URLField(max_length=500, blank=True, default="")
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="social_accounts",
        help_text="Team member responsible for this account",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "social_account"
        ordering = ["client__name", "platform"]
        constraints = [
            models.UniqueConstraint(fields=["client", "platform", "handle"], name="uniq_social_account_handle"),
        ]

    def __str__(self):
        return f"{self.client} - {self.get_platform_display()} {self.handle}"


class SocialMonthlyMetric(models.Model):
    """Client targets vs actual numbers of one social account for one month."""

    account = models.ForeignKey(SocialAccount, on_delete=models.CASCADE, related_name="metrics")
    month = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(12)])
    year = models.PositiveSmallIntegerField(validators=[MinValueValidator(2000), MaxValueValidator(2100)])

    # Targets given by the client
    target_followers = models.PositiveIntegerField(default=0)
    target_reach = models.PositiveIntegerField(default=0)

    # Actual numbers (entered manually by the team)
    starting_followers = models.PositiveIntegerField(default=0, help_text="Followers at month start")
    followers = models.PositiveIntegerField(default=0, help_text="Current followers / subscribers")
    following = models.PositiveIntegerField(null=True, blank=True, help_text="Not applicable for YouTube")
    actual_reach = models.PositiveIntegerField(default=0)
    views = models.PositiveIntegerField(null=True, blank=True, help_text="Views / impressions where applicable")
    notes = models.TextField(blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "social_monthly_metric"
        ordering = ["-year", "-month", "account__platform"]
        constraints = [
            models.UniqueConstraint(fields=["account", "month", "year"], name="uniq_social_metric_month"),
        ]

    def __str__(self):
        return f"{self.account} {self.month:02d}/{self.year}"
