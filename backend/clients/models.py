from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

User = settings.AUTH_USER_MODEL

PLATFORMS = [("ig", "Instagram"), ("fb", "Facebook"), ("yt", "YouTube"), ("gb", "Google Business"), ("wb", "Website"), ("li", "LinkedIn"), ("pi", "Pinterest")]
CONTENT_TYPES = [
    ("post", "Post"), ("carousel", "Carousel"), ("story", "Story"), ("reel", "Reel"),
    ("video", "Video"), ("short", "Short"), ("offer", "Offer"), ("blog", "Blog"), ("banner", "Banner"),
]
WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
COLORS = ["#4F46E5", "#0E7490", "#9A3412", "#1E7E34", "#9F1239", "#3E4784", "#B54708", "#5925DC"]


class Client(models.Model):
    class ApprovalRule(models.TextChoices):
        ALL = "all", "Every creative"
        VIDEO = "video", "Reels & videos only"
        NONE = "none", "No client approval"

    name = models.CharField(max_length=160, unique=True)
    color = models.CharField(max_length=9, default="#4F46E5")
    logo = models.FileField(upload_to="logos/", blank=True)
    industry = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=80, blank=True, default="Maharashtra")
    website = models.URLField(blank=True)
    locations = models.CharField(max_length=255, blank=True)
    contact_name = models.CharField(max_length=120, blank=True)
    contact_email = models.EmailField(blank=True)
    contact_number = models.CharField(max_length=20, blank=True, default="")
    contact_phone = models.CharField(max_length=20, blank=True)  # WhatsApp
    contract_start = models.DateField(null=True, blank=True)
    contract_end = models.DateField(null=True, blank=True)
    handles = models.JSONField(default=dict, blank=True)
    platforms = models.JSONField(default=list, blank=True, help_text='e.g. ["ig","fb"]')
    teams = models.ManyToManyField("accounts.Team", blank=True, related_name="clients")
    posting_days = models.JSONField(default=list, blank=True)
    posting_time = models.TimeField(null=True, blank=True)
    approval_rule = models.CharField(max_length=6, choices=ApprovalRule.choices, default=ApprovalRule.ALL)
    about = models.TextField(blank=True)
    audience = models.TextField(blank=True)
    goals = models.TextField(blank=True)
    tone = models.JSONField(default=list, blank=True)
    brand_colors = models.JSONField(default=list, blank=True)
    secondary_color = models.CharField(max_length=20, blank=True, default="")
    moto = models.CharField(max_length=255, blank=True, default="")
    cta = models.CharField(max_length=255, blank=True, default="")
    brand_values = models.TextField(blank=True, default="")
    guidelines = models.TextField(blank=True, default="")
    special_notes = models.TextField(blank=True, default="")
    fonts = models.CharField(max_length=160, blank=True)
    dos = models.TextField(blank=True)
    donts = models.TextField(blank=True)
    team_lead = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="led_clients",
                                  help_text="Usually a First approver")
    approving_manager = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="approving_clients")
    members = models.ManyToManyField(User, blank=True, related_name="member_clients",
                                     help_text="Employees who work on this client")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    @property
    def initials(self):
        return "".join(w[0] for w in self.name.split()[:2]).upper() or "?"

    def save(self, *args, **kwargs):
        if not self.pk and self.color == "#4F46E5":
            self.color = COLORS[Client.objects.count() % len(COLORS)]
        super().save(*args, **kwargs)


def import_upload_path(instance, filename):
    return f"imports/{instance.client_id}/{instance.year}-{instance.month:02d}/{filename}"


class CalendarImport(models.Model):
    """One monthly Excel calendar per client. Re-importing the same month replaces it."""
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="calendar_imports")
    year = models.PositiveSmallIntegerField(validators=[MinValueValidator(2000), MaxValueValidator(2100)])
    month = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(12)])
    file = models.FileField(upload_to=import_upload_path, blank=True)
    file_name = models.CharField(max_length=255, blank=True)
    source = models.CharField(max_length=10, choices=[("excel", "Excel"), ("generated", "Generated")], default="excel")
    title = models.CharField(max_length=255, blank=True)
    default_platform = models.CharField(max_length=2, choices=PLATFORMS, default="ig")
    item_count = models.PositiveIntegerField(default=0)
    events = models.JSONField(default=dict, blank=True, help_text='Occasions by date, {"2026-12-25": "X-mass"}')
    columns = models.JSONField(default=dict, blank=True)
    warnings = models.JSONField(default=list, blank=True)
    imported_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    imported_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-year", "-month"]
        constraints = [models.UniqueConstraint(fields=["client", "year", "month"], name="one_calendar_per_client_month")]

    def __str__(self):
        return f"{self.client} · {self.year}-{self.month:02d}"

    @property
    def month_key(self):
        return f"{self.year}-{self.month:02d}"


class ClientDeliverable(models.Model):
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="deliverables")
    platform = models.CharField(max_length=2, choices=PLATFORMS)
    content_type = models.CharField(max_length=10, choices=CONTENT_TYPES)
    per_month = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["platform", "content_type"]
        constraints = [models.UniqueConstraint(fields=["client", "platform", "content_type"], name="one_quota_per_platform_type")]

    def __str__(self):
        return f"{self.client} · {self.platform} {self.content_type} ({self.per_month}/mo)"


def client_file_upload_path(instance, filename):
    return f"clients/{instance.client_id}/files/{filename}"


class ClientFile(models.Model):
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="files")
    file = models.FileField(upload_to=client_file_upload_path)
    name = models.CharField(max_length=255)
    size = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.client} · {self.name}"


class IndustryEvent(models.Model):
    """DB-stored social media days & festivals by industry, shown automatically on client calendars."""
    industry = models.CharField(max_length=80, db_index=True, help_text='Industry name or "All" for universal days')
    month = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(12)])
    day = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(31)])
    title = models.CharField(max_length=120)
    kind = models.CharField(max_length=20, choices=[("day", "Social Media Day"), ("festival", "Festival")], default="day")

    class Meta:
        ordering = ["month", "day", "title"]
        constraints = [models.UniqueConstraint(fields=["industry", "month", "day", "title"], name="unique_industry_event")]

    def __str__(self):
        return f"{self.industry} · {self.month:02d}-{self.day:02d} · {self.title}"
