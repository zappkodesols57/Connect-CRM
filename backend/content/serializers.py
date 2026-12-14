from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import serializers

from clients.models import Client

from .models import CalendarItem, CreativeVersion, ItemActivity, MonthlyCalendar
from .workflow import ACTIONS, BULK_ACTIONS, allowed_actions

User = get_user_model()

ITEM_TEXT_FIELDS = (
    "special_day", "content_pillar", "brand", "content", "visual_brief", "reel_bytes_script",
    "caption", "hashtags", "suggestion", "scheduled_time", "day_of_week",
)


def user_brief(user):
    if user is None:
        return None
    name = f"{user.first_name} {user.last_name}".strip() or user.username
    return {"id": user.id, "name": name, "role": user.role}


class ItemActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = ItemActivity
        fields = '__all__'
        read_only_fields = ['user', 'created_at']


class CommentSerializer(serializers.ModelSerializer):
    """A chat message on one item (GET/POST /items/<id>/comments/). Workflow events come in the same list."""

    text = serializers.CharField(source="comment_text", max_length=5000, trim_whitespace=True)
    user = serializers.SerializerMethodField()
    visibility = serializers.ChoiceField(choices=ItemActivity.VISIBILITY_CHOICES, default=ItemActivity.VISIBILITY_INTERNAL)

    class Meta:
        model = ItemActivity
        fields = ["id", "item", "visibility", "action", "text", "attachment_url", "user", "created_at"]
        read_only_fields = ["id", "item", "action", "user", "created_at"]

    def get_user(self, obj):
        return user_brief(obj.user)

    def validate_attachment_url(self, value):
        value = (value or "").strip()
        if value and not value.lower().startswith(("http://", "https://")):
            raise serializers.ValidationError("Attachment must be an http or https link.")
        return value


class CalendarItemSerializer(serializers.ModelSerializer):
    """One calendar slot. `assigned_to` is written as a user id and read back as {id, name, role}."""

    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role__in=("ADMIN", "MANAGER", "EMPLOYEE"), is_active=True),
        required=False, allow_null=True,
        error_messages={"does_not_exist": "Assign the item to an active team member."},
    )
    client = serializers.IntegerField(source="calendar.client_id", read_only=True)
    comment_counts = serializers.SerializerMethodField()
    latest_version = serializers.SerializerMethodField()
    allowed_actions = serializers.SerializerMethodField()
    waiting_hours = serializers.SerializerMethodField()

    class Meta:
        model = CalendarItem
        fields = [
            "id", "calendar", "client", "sr_no", "scheduled_date", "scheduled_time", "day_of_week", "special_day",
            "content_pillar", "platform", "format", "post_category", "priority", "brand",
            "content", "visual_brief", "reel_bytes_script", "caption", "hashtags", "reference_url",
            "status", "media_type", "media_url", "uploaded_asset_url", "posted_url", "suggestion",
            "assigned_to", "due_date", "status_changed_at", "waiting_hours", "allowed_actions",
            "latest_version", "comment_counts", "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "client", "status", "status_changed_at", "latest_version", "comment_counts", "created_at", "updated_at",
        ]

    def get_allowed_actions(self, obj):
        """Workflow buttons the logged-in user may press on this item right now."""
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return []
        return allowed_actions(request.user, obj)

    def get_waiting_hours(self, obj):
        since = obj.status_changed_at or obj.updated_at
        if since is None:
            return None
        return int((timezone.now() - since).total_seconds() // 3600)

    def get_latest_version(self, obj):
        versions = list(obj.versions.all())  # prefetched by the views
        if not versions:
            return None
        latest = max(versions, key=lambda v: v.version_no)
        return {"version_no": latest.version_no, "file_url": latest.file_url, "created_at": latest.created_at}

    def get_comment_counts(self, obj):
        """{"internal": n, "client": n}. A CLIENT user never learns about the internal thread (internal = null)."""
        internal = getattr(obj, "internal_total", None)
        client = getattr(obj, "client_total", None)
        if internal is None or client is None:  # not annotated: count the prefetched rows
            rows = list(obj.activities.all())
            internal = sum(1 for a in rows if a.visibility == ItemActivity.VISIBILITY_INTERNAL)
            client = len(rows) - internal
        request = self.context.get("request")
        if request is not None and getattr(request.user, "role", None) == "CLIENT":
            internal = None
        return {"internal": internal, "client": client}

    def to_internal_value(self, data):
        if hasattr(data, "copy"):
            data = data.copy()
            for field in ITEM_TEXT_FIELDS:
                value = data.get(field)
                if isinstance(value, str):
                    data[field] = value.strip()
        return super().to_internal_value(data)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["assigned_to"] = user_brief(instance.assigned_to)
        return data


class MonthlyCalendarSerializer(serializers.ModelSerializer):
    """Calendar with its items (detail, create, generate)."""

    items = CalendarItemSerializer(many=True, read_only=True)
    client_name = serializers.CharField(source="client.name", read_only=True)

    class Meta:
        model = MonthlyCalendar
        fields = '__all__'


class MonthlyCalendarListSerializer(serializers.ModelSerializer):
    """Calendar row for lists: counts instead of every item."""

    client_name = serializers.CharField(source="client.name", read_only=True)
    items_count = serializers.IntegerField(read_only=True)
    posted_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = MonthlyCalendar
        fields = [
            "id", "client", "client_name", "month", "year", "title", "status",
            "target_creatives", "target_reels", "target_stories",
            "items_count", "posted_count", "created_at", "updated_at",
        ]


class GenerateCalendarSerializer(serializers.Serializer):
    client = serializers.PrimaryKeyRelatedField(queryset=Client.objects.all())
    month = serializers.IntegerField(min_value=1, max_value=12)
    year = serializers.IntegerField(min_value=2000, max_value=2100)


class ImportCalendarSerializer(serializers.Serializer):
    """Form fields for the Excel import (multipart)."""

    file = serializers.FileField()
    sheet = serializers.CharField(max_length=100)
    client = serializers.PrimaryKeyRelatedField(queryset=Client.objects.all())
    month = serializers.IntegerField(min_value=1, max_value=12)
    year = serializers.IntegerField(min_value=2000, max_value=2100)
    platform = serializers.ChoiceField(choices=CalendarItem.PLATFORM_CHOICES, default="INSTAGRAM")
    dry_run = serializers.BooleanField(default=True)
    replace = serializers.BooleanField(default=False)
    set_deliverables = serializers.BooleanField(default=False)


class SheetListSerializer(serializers.Serializer):
    file = serializers.FileField()


class TransitionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=list(ACTIONS))
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000, trim_whitespace=True)
    posted_url = serializers.CharField(required=False, allow_blank=True, max_length=1000, trim_whitespace=True)


class BulkTransitionSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(min_value=1), min_length=1, max_length=100)
    action = serializers.ChoiceField(choices=list(BULK_ACTIONS))

    def validate_ids(self, value):
        return list(dict.fromkeys(value))  # drop repeats, keep order


class VersionSerializer(serializers.ModelSerializer):
    uploaded_by = serializers.SerializerMethodField()

    class Meta:
        model = CreativeVersion
        fields = ["id", "item", "version_no", "file_url", "note", "uploaded_by", "created_at"]
        read_only_fields = fields

    def get_uploaded_by(self, obj):
        return user_brief(obj.uploaded_by)


class ClientVersionSerializer(serializers.ModelSerializer):
    """What a CLIENT may see of a version: the file only, never the team's note or who made it."""

    class Meta:
        model = CreativeVersion
        fields = ["id", "item", "version_no", "file_url", "created_at"]
        read_only_fields = fields


class VersionCreateSerializer(serializers.Serializer):
    file_url = serializers.URLField(max_length=1000)
    note = serializers.CharField(required=False, allow_blank=True, max_length=2000, trim_whitespace=True)

    def validate_file_url(self, value):
        value = value.strip()
        if not value.lower().startswith(("http://", "https://")):
            raise serializers.ValidationError("Use an http or https link.")
        return value
