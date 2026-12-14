from django.conf import settings
from django.db import models

class Client(models.Model):
    name = models.CharField(max_length=255)
    slug = models.SlugField(max_length=100, unique=True)
    code = models.CharField(max_length=50, blank=True)
    logo_url = models.URLField(max_length=500, blank=True, null=True)
    primary_color = models.CharField(max_length=20, default="#1E3A8A")
    industry = models.CharField(max_length=100, blank=True)
    website_url = models.URLField(max_length=500, blank=True, default="")

    # Brand Hub guidelines (followed by the team and future AI tools)
    secondary_color = models.CharField(max_length=20, blank=True, default="")
    color_palette = models.CharField(max_length=255, blank=True, default="", help_text="Comma-separated hex codes")
    moto = models.CharField(max_length=255, blank=True, default="", verbose_name="Brand MOTO")
    cta = models.CharField(max_length=255, blank=True, default="", verbose_name="Call to Action (CTA)")
    brand_values = models.TextField(blank=True, default="")
    guidelines = models.TextField(blank=True, default="")

    # Contract Deliverables Quota
    target_creatives = models.PositiveIntegerField(default=15)
    target_reels = models.PositiveIntegerField(default=10)
    target_stories = models.PositiveIntegerField(default=30)
    special_notes = models.TextField(blank=True, null=True)

    # Onboarding: business details
    about = models.TextField(blank=True, default="")
    location = models.CharField(max_length=255, blank=True, default="")
    contact_name = models.CharField(max_length=150, blank=True, default="")
    contact_email = models.EmailField(max_length=254, blank=True, default="")
    contact_phone = models.CharField(max_length=15, blank=True, default="")
    contract_start = models.DateField(null=True, blank=True)
    contract_end = models.DateField(null=True, blank=True)

    # Onboarding: audience, goals and brand rules
    target_audience = models.TextField(blank=True, default="")
    goals = models.TextField(blank=True, default="")
    tone_of_voice = models.CharField(max_length=255, blank=True, default="", help_text="Comma-separated, e.g. Warm, Local")
    fonts = models.CharField(max_length=255, blank=True, default="")
    dos = models.TextField(blank=True, default="")
    donts = models.TextField(blank=True, default="")

    # Onboarding: posting plan (time is IST)
    posting_days = models.CharField(max_length=40, blank=True, default="", help_text="Comma-separated, e.g. MON,WED,FRI")
    posting_time = models.TimeField(null=True, blank=True)

    # Onboarding: team (Team Lead = a MANAGER user)
    team_lead = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="led_clients"
    )
    team_members = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="assigned_clients")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class ClientDeliverable(models.Model):
    """How many items of one format a client gets per month on one platform (e.g. Instagram Reel x 10)."""

    PLATFORM_CHOICES = [
        ("INSTAGRAM", "Instagram"),
        ("FACEBOOK", "Facebook"),
        ("YOUTUBE", "YouTube"),
        ("LINKEDIN", "LinkedIn"),
        ("PINTEREST", "Pinterest"),
    ]
    FORMAT_CHOICES = [
        ("POST", "Post"),
        ("CAROUSEL", "Carousel"),
        ("REEL", "Reel"),
        ("STORY", "Story"),
        ("VIDEO", "Video"),
        ("SHORT", "Short"),
    ]

    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="deliverables")
    platform = models.CharField(max_length=20, choices=PLATFORM_CHOICES)
    format = models.CharField(max_length=20, choices=FORMAT_CHOICES)
    count_per_month = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["client_id", "platform", "format"]
        constraints = [
            models.UniqueConstraint(fields=["client", "platform", "format"], name="uniq_client_platform_format"),
        ]

    def __str__(self):
        return f"{self.client} - {self.platform} {self.format} x{self.count_per_month}"
