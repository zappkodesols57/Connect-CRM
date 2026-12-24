"""Team chat: Admin, Manager and Employees only. Client users are completely excluded."""
from django.conf import settings
from django.db import models

User = settings.AUTH_USER_MODEL


class ChatChannel(models.Model):
    class Kind(models.TextChoices):
        GENERAL = "general", "General"
        CLIENT = "client", "Client channel"
        DM = "dm", "Direct message"

    name = models.CharField(max_length=80)
    kind = models.CharField(max_length=7, choices=Kind.choices, default=Kind.GENERAL)
    client = models.OneToOneField("clients.Client", null=True, blank=True, on_delete=models.CASCADE, related_name="chat_channel")
    members = models.ManyToManyField(User, blank=True, related_name="chat_channels",
                                     help_text="DMs only. General = every internal user; client channel = that client's team + staff")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["kind", "name"]

    def __str__(self):
        return f"#{self.name}"


def chat_path(instance, filename):
    return f"chat/{instance.channel_id}/{filename}"


class ChatMessage(models.Model):
    channel = models.ForeignKey(ChatChannel, on_delete=models.CASCADE, related_name="messages")
    author = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    body = models.TextField(blank=True)
    attachment = models.FileField(upload_to=chat_path, blank=True)
    attachment_name = models.CharField(max_length=255, blank=True)
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="replies")
    mentions = models.ManyToManyField(User, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "id"]


class ChatReaction(models.Model):
    message = models.ForeignKey(ChatMessage, on_delete=models.CASCADE, related_name="reactions")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="+")
    emoji = models.CharField(max_length=8)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        constraints = [models.UniqueConstraint(fields=["message", "user", "emoji"], name="one_reaction_per_emoji")]


class ChatRead(models.Model):
    channel = models.ForeignKey(ChatChannel, on_delete=models.CASCADE, related_name="reads")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="+")
    last_read_at = models.DateTimeField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["channel", "user"], name="one_read_marker")]
