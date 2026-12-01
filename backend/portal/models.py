from django.conf import settings
from django.db import models


class ClientBrandProfile(models.Model):
    """Client profile with Brand Hub guidelines enforced across calendars and AI tools."""

    name = models.CharField(max_length=150, unique=True)
    industry = models.CharField(max_length=120, blank=True, default="")
    logo_url = models.URLField(blank=True, default="", help_text="Google Drive or public logo URL")
    brand_values = models.TextField(blank=True, default="")
    guidelines = models.TextField(blank=True, default="")
    color_palette = models.CharField(max_length=255, blank=True, default="", help_text="Comma-separated hex codes")
    cta = models.CharField(max_length=255, blank=True, default="", verbose_name="Call to Action (CTA)")
    moto = models.CharField(max_length=255, blank=True, default="", verbose_name="Brand MOTO")
    max_revision_limit = models.PositiveSmallIntegerField(default=3)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="portal_clients"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "portal_client_brand"
        ordering = ["-created_at"]

    def __str__(self):
        return self.name


class CalendarEntry(models.Model):
    """Content calendar entry created by Admin or Manager/Team Lead for a Client."""

    CONTENT_TYPES = [
        ("post", "Post"),
        ("reel", "Reel"),
        ("story", "Story"),
        ("carousel", "Carousel"),
    ]
    STATUS_CHOICES = [
        ("draft", "Draft"),
        ("in_review", "In Review"),
        ("approved", "Approved"),
        ("scheduled", "Scheduled"),
        ("published", "Published"),
    ]

    client = models.ForeignKey(ClientBrandProfile, on_delete=models.CASCADE, related_name="calendar_entries")
    title = models.CharField(max_length=200)
    content_type = models.CharField(max_length=20, choices=CONTENT_TYPES, default="post")
    scheduled_date = models.DateField()
    scheduled_time = models.TimeField(null=True, blank=True)
    caption = models.TextField(blank=True, default="")
    media_drive_url = models.URLField(blank=True, default="", help_text="Google Workspace / Drive media link")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft")
    revision_count = models.PositiveSmallIntegerField(default=0)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="portal_calendars"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "portal_calendar_entry"
        ordering = ["scheduled_date", "-created_at"]

    @property
    def is_revision_exceeded(self):
        return self.revision_count > self.client.max_revision_limit

    def __str__(self):
        return f"{self.client.name} — {self.title} ({self.scheduled_date:%d/%m/%Y})"


class CalendarComment(models.Model):
    """Unified thread for Admin suggestions and Team Member suggestions, requests, or queries."""

    COMMENT_TYPES = [
        ("suggestion", "Suggestion"),
        ("request", "Request"),
        ("query", "Query"),
    ]

    calendar_entry = models.ForeignKey(CalendarEntry, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="portal_comments"
    )
    comment_type = models.CharField(max_length=20, choices=COMMENT_TYPES, default="suggestion")
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "portal_calendar_comment"
        ordering = ["-created_at"]

    def __str__(self):
        return f"[{self.get_comment_type_display()}] {self.calendar_entry.title}"
