from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import SocialAccount, SocialMonthlyMetric

IST = ZoneInfo("Asia/Kolkata")


def ist_display(dt):
    """Format a datetime as DD/MM/YYYY hh:mm AM/PM in IST."""
    return dt.astimezone(IST).strftime("%d/%m/%Y %I:%M %p") if dt else None


def full_name(user):
    if not user:
        return None
    name = f"{user.first_name or ''} {user.last_name or ''}".strip()
    return name or user.username


def percent(actual, target):
    return round(actual * 100 / target, 1) if target else None


class TeamMemberSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = get_user_model()
        fields = ["id", "name", "designation", "team_group"]

    def get_name(self, obj):
        return full_name(obj)


class SocialAccountSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    assigned_to_name = serializers.SerializerMethodField()

    class Meta:
        model = SocialAccount
        fields = [
            "id", "client", "client_name", "platform", "handle", "profile_url",
            "assigned_to", "assigned_to_name", "is_active", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def get_assigned_to_name(self, obj):
        return full_name(obj.assigned_to)

    def validate_handle(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("Handle is required.")
        return value

    def validate_assigned_to(self, user):
        if user and getattr(user, "role", None) not in ("MANAGER", "EMPLOYEE"):
            raise serializers.ValidationError("Assign a team member (manager or employee).")
        return user


class SocialMonthlyMetricSerializer(serializers.ModelSerializer):
    # Account details flattened so one call gives the full card
    client = serializers.IntegerField(source="account.client_id", read_only=True)
    platform = serializers.CharField(source="account.platform", read_only=True)
    handle = serializers.CharField(source="account.handle", read_only=True)
    assigned_to_name = serializers.SerializerMethodField()

    net_gain = serializers.SerializerMethodField()
    follower_target_pct = serializers.SerializerMethodField()
    reach_target_pct = serializers.SerializerMethodField()
    updated_at_display = serializers.SerializerMethodField()

    class Meta:
        model = SocialMonthlyMetric
        fields = [
            "id", "account", "client", "platform", "handle", "assigned_to_name",
            "month", "year",
            "target_followers", "target_reach",
            "starting_followers", "followers", "following", "actual_reach", "views", "notes",
            "net_gain", "follower_target_pct", "reach_target_pct",
            "updated_at", "updated_at_display",
        ]
        read_only_fields = ["id", "updated_at"]
        # starting_followers may be left out: it is filled from last month
        extra_kwargs = {"starting_followers": {"required": False}}

    def get_assigned_to_name(self, obj):
        return full_name(obj.account.assigned_to)

    def get_net_gain(self, obj):
        return obj.followers - obj.starting_followers

    def get_follower_target_pct(self, obj):
        return percent(obj.followers, obj.target_followers)

    def get_reach_target_pct(self, obj):
        return percent(obj.actual_reach, obj.target_reach)

    def get_updated_at_display(self, obj):
        return ist_display(obj.updated_at)

    def validate_notes(self, value):
        return (value or "").strip()

    def validate(self, attrs):
        account = attrs.get("account") or getattr(self.instance, "account", None)
        # YouTube has subscribers only, no "following" count
        if account and account.platform == "YOUTUBE":
            attrs["following"] = None
        return attrs

    def create(self, validated_data):
        if "starting_followers" not in validated_data:
            validated_data["starting_followers"] = self._previous_month_followers(validated_data)
        return super().create(validated_data)

    @staticmethod
    def _previous_month_followers(data):
        month, year = data["month"], data["year"]
        prev_month, prev_year = (12, year - 1) if month == 1 else (month - 1, year)
        prev = SocialMonthlyMetric.objects.filter(
            account=data["account"], month=prev_month, year=prev_year
        ).first()
        return prev.followers if prev else data.get("followers", 0)
