"""Tasks = every post / creative / video on a client's calendar, with the approval pipeline.

created → assigned → working → done → approval_1 (First approver) → approval_2 (Manager)
        → approval_3 (Admin, sends to client) → client_approval (Client) → posted
Any rejection → changes_requested → re-assign → assigned … (round + 1)
"""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q

from clients.models import PLATFORMS, CalendarImport, Client

User = settings.AUTH_USER_MODEL


class Stage(models.TextChoices):
    CREATED = "created", "Task created"
    ASSIGNED = "assigned", "Assigned"
    WORKING = "working", "Working"
    DONE = "done", "Task done"
    APPROVAL_1 = "approval_1", "First approval"
    APPROVAL_2 = "approval_2", "Second approval"
    APPROVAL_3 = "approval_3", "Third approval"
    CLIENT_APPROVAL = "client_approval", "Client approval"
    POSTED = "posted", "Posted"
    CHANGES = "changes_requested", "Changes requested"


PIPELINE = [Stage.CREATED, Stage.ASSIGNED, Stage.WORKING, Stage.DONE, Stage.APPROVAL_1,
            Stage.APPROVAL_2, Stage.APPROVAL_3, Stage.CLIENT_APPROVAL, Stage.POSTED]


class ContentType(models.TextChoices):
    POST = "post", "Post"
    REEL = "reel", "Reel"
    STORY = "story", "Story"
    CAROUSEL = "carousel", "Carousel"
    VIDEO = "video", "Video"
    SHORT = "short", "Short"
    BLOG = "blog", "Blog"
    BANNER = "banner", "Banner"
    OFFER = "offer", "Offer"


class Priority(models.TextChoices):
    LOW = "low", "Low"
    NORMAL = "normal", "Normal"
    HIGH = "high", "High"
    URGENT = "urgent", "Urgent"


class Task(models.Model):
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="tasks")
    calendar_import = models.ForeignKey(CalendarImport, null=True, blank=True, on_delete=models.CASCADE, related_name="tasks",
                                        help_text="Set when the task came from an Excel calendar")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, help_text="Plain text (shown with line breaks)")
    platform = models.CharField(max_length=2, choices=PLATFORMS, default="ig")
    content_type = models.CharField(max_length=10, choices=ContentType.choices, default=ContentType.POST)
    platforms = models.JSONField(default=list, blank=True)
    content_types = models.JSONField(default=list, blank=True)
    stage = models.CharField(max_length=20, choices=Stage.choices, default=Stage.CREATED, db_index=True)
    client_approved = models.BooleanField(default=False, help_text="Client approved; waiting to be posted")
    round = models.PositiveSmallIntegerField(default=1)
    priority = models.CharField(max_length=6, choices=Priority.choices, default=Priority.NORMAL)
    tags = models.JSONField(default=list, blank=True)
    post_at = models.DateTimeField(db_index=True, help_text="Go-live date/time = calendar date")
    due_at = models.DateTimeField(null=True, blank=True, db_index=True, help_text="Must be before post_at")
    estimate_minutes = models.PositiveIntegerField(null=True, blank=True)
    caption = models.TextField(blank=True)
    posted_url = models.URLField(blank=True)
    # extra columns from the Excel calendar
    sr = models.CharField(max_length=20, blank=True)
    occasion = models.CharField(max_length=120, blank=True)
    purpose = models.CharField(max_length=255, blank=True)
    visuals = models.TextField(blank=True)
    sheet_status = models.CharField(max_length=60, blank=True)
    source_row = models.PositiveIntegerField(null=True, blank=True)

    assignees = models.ManyToManyField(User, blank=True, related_name="assigned_tasks")
    teams = models.ManyToManyField("accounts.Team", blank=True, related_name="tasks")
    assigned_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="created_tasks")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    stage_changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["post_at", "id"]
        indexes = [models.Index(fields=["client", "post_at"]), models.Index(fields=["stage", "stage_changed_at"])]
        constraints = [models.CheckConstraint(condition=Q(due_at__isnull=True) | Q(due_at__lt=F("post_at")), name="task_due_before_post")]

    def __str__(self):
        return f"CRM-{self.pk} {self.title}"

    @property
    def code(self):
        return f"CRM-{1000 + self.pk}" if self.pk else "CRM-new"

    def clean(self):
        if self.due_at and self.post_at and self.due_at >= self.post_at:
            raise ValidationError({"due_at": "Due date must be before the post date."})


class TaskEvent(models.Model):
    """Timeline: one row per stage change (and a few other important actions)."""
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="events")
    actor = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    action = models.CharField(max_length=20)  # create, assign, start, submit, approve, reject, send_to_client, client_approve, client_changes, reassign, posted, edit, import
    from_stage = models.CharField(max_length=20, blank=True)
    to_stage = models.CharField(max_length=20, blank=True)
    note = models.TextField(blank=True)
    round = models.PositiveSmallIntegerField(default=1)
    assignees_snapshot = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["created_at", "id"]


class TaskLink(models.Model):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="links")
    title = models.CharField(max_length=160, blank=True)
    url = models.URLField(max_length=1000)
    added_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


def media_path(instance, filename):
    return f"tasks/{instance.task_id}/{instance.purpose}/{filename}"


class TaskMedia(models.Model):
    class Kind(models.TextChoices):
        IMAGE = "image", "Image"
        VIDEO = "video", "Video"
        FILE = "file", "File"

    class Purpose(models.TextChoices):
        REFERENCE = "reference", "Reference"
        DELIVERABLE = "deliverable", "Submitted work"
        COMMENT = "comment", "Comment attachment"
        FEEDBACK = "feedback", "Client feedback"

    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="media")
    purpose = models.CharField(max_length=12, choices=Purpose.choices, default=Purpose.REFERENCE)
    file = models.FileField(upload_to=media_path)
    name = models.CharField(max_length=255)
    size = models.PositiveBigIntegerField(default=0)
    kind = models.CharField(max_length=5, choices=Kind.choices)
    added_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class Deliverable(models.Model):
    """Submitted work: v1, v2 … each submission is one version."""
    class Result(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="deliverables")
    version = models.PositiveSmallIntegerField()
    round = models.PositiveSmallIntegerField(default=1)
    note = models.TextField(blank=True)
    files = models.ManyToManyField(TaskMedia, blank=True, related_name="deliverables")
    links = models.JSONField(default=list, blank=True)
    submitted_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    submitted_at = models.DateTimeField(auto_now_add=True)
    result = models.CharField(max_length=8, choices=Result.choices, default=Result.PENDING)
    result_note = models.TextField(blank=True)

    class Meta:
        ordering = ["-version"]
        constraints = [models.UniqueConstraint(fields=["task", "version"], name="unique_deliverable_version")]


class TimeEntry(models.Model):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="time_entries")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="time_entries")
    started_at = models.DateTimeField()
    ended_at = models.DateTimeField(null=True, blank=True, help_text="Empty while the timer runs")
    minutes = models.PositiveIntegerField(default=0)
    note = models.CharField(max_length=255, blank=True)
    manual = models.BooleanField(default=False)

    class Meta:
        ordering = ["-started_at"]
        constraints = [models.UniqueConstraint(fields=["user"], condition=Q(ended_at__isnull=True), name="one_running_timer_per_user")]


class TaskComment(models.Model):
    """Internal comments on one task. Clients never see these."""
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    body = models.TextField()
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="replies")
    attachments = models.ManyToManyField(TaskMedia, blank=True, related_name="comments")
    mentions = models.ManyToManyField(User, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]


class ClientFeedback(models.Model):
    """What the client wrote when approving / requesting changes (visible to the client and the team)."""
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="feedback")
    author = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    approved = models.BooleanField(default=False)
    body = models.TextField(blank=True)
    attachment = models.ForeignKey(TaskMedia, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    task = models.ForeignKey(Task, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    kind = models.CharField(max_length=30)
    text = models.CharField(max_length=300)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "read_at"])]
