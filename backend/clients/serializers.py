import re

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers

from .models import Client, ClientDeliverable

HEX_COLOR_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")

TEXT_FIELDS = (
    "name", "code", "industry", "moto", "cta", "brand_values", "guidelines",
    "special_notes", "color_palette", "primary_color", "secondary_color",
)


class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = [
            "id", "name", "slug", "code", "industry", "website_url", "logo_url",
            "primary_color", "secondary_color", "color_palette",
            "moto", "cta", "brand_values", "guidelines",
            "target_creatives", "target_reels", "target_stories", "special_notes",
            "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def to_internal_value(self, data):
        # Safe strip: only strip values that are actual strings
        if hasattr(data, "copy"):
            data = data.copy()
            for field in TEXT_FIELDS:
                value = data.get(field)
                if isinstance(value, str):
                    data[field] = value.strip()
        return super().to_internal_value(data)

    def _validate_hex(self, value, allow_blank):
        value = (value or "").strip()
        if not value and allow_blank:
            return ""
        if not HEX_COLOR_RE.match(value):
            raise serializers.ValidationError("Enter a valid hex color, e.g. #1E3A8A.")
        return value.upper()

    def validate_primary_color(self, value):
        return self._validate_hex(value, allow_blank=False)

    def validate_secondary_color(self, value):
        return self._validate_hex(value, allow_blank=True)

    def validate_color_palette(self, value):
        parts = [p.strip() for p in (value or "").split(",") if p.strip()]
        return ", ".join(self._validate_hex(p, allow_blank=False) for p in parts)


# ---------------------------------------------------------------------------
# Onboarding (one call saves client + deliverables + team + client login)
# ---------------------------------------------------------------------------

User = get_user_model()

WEEK_DAYS = ("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN")
REEL_FORMATS = ("REEL", "SHORT")
STORY_FORMATS = ("STORY",)

ONBOARD_TEXT_FIELDS = TEXT_FIELDS + (
    "about", "location", "contact_name", "contact_email", "contact_phone",
    "target_audience", "goals", "fonts", "dos", "donts", "website_url", "logo_url",
)


def _clean_list(value):
    """Accept a list or a comma string; return a list of stripped, non-empty strings."""
    if value is None:
        return []
    if isinstance(value, str):
        value = value.split(",")
    if not isinstance(value, (list, tuple)):
        raise serializers.ValidationError("Send a list of values.")
    out = []
    for item in value:
        if not isinstance(item, str):
            raise serializers.ValidationError("Each value must be text.")
        item = item.strip()
        if item and item not in out:
            out.append(item)
    return out


def _user_brief(user):
    if user is None:
        return None
    name = f"{user.first_name} {user.last_name}".strip() or user.username
    return {"id": user.id, "name": name, "role": user.role}


class DeliverableSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClientDeliverable
        fields = ["platform", "format", "count_per_month"]

    def validate_count_per_month(self, value):
        if value > 500:
            raise serializers.ValidationError("Count per month cannot be more than 500.")
        return value


class ClientLoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate_username(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("Username is required.")
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def validate(self, attrs):
        validate_password(attrs["password"], user=User(username=attrs["username"]))
        return attrs


class ClientOnboardSerializer(ClientSerializer):
    """Full onboarding form. Lists (tone_of_voice, posting_days) go in and out as JSON lists."""

    slug = serializers.SlugField(max_length=100, required=False)
    tone_of_voice = serializers.JSONField(required=False)
    posting_days = serializers.JSONField(required=False)
    posting_time = serializers.TimeField(required=False, allow_null=True, format="%H:%M")
    deliverables = DeliverableSerializer(many=True, required=False)
    team_lead = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.ROLE_MANAGER, is_active=True),
        required=False, allow_null=True,
        error_messages={"does_not_exist": "Team Lead must be an active manager."},
    )
    team_members = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role__in=(User.ROLE_MANAGER, User.ROLE_EMPLOYEE), is_active=True),
        many=True, required=False,
        error_messages={"does_not_exist": "Each team member must be an active team user."},
    )
    client_login = ClientLoginSerializer(required=False, write_only=True)

    class Meta(ClientSerializer.Meta):
        fields = ClientSerializer.Meta.fields + [
            "about", "location", "contact_name", "contact_email", "contact_phone",
            "contract_start", "contract_end",
            "target_audience", "goals", "tone_of_voice", "fonts", "dos", "donts",
            "posting_days", "posting_time",
            "deliverables", "team_lead", "team_members", "client_login",
        ]

    def to_internal_value(self, data):
        if hasattr(data, "copy"):
            data = data.copy()
            for field in ONBOARD_TEXT_FIELDS:
                value = data.get(field)
                if isinstance(value, str):
                    data[field] = value.strip()
        return super().to_internal_value(data)

    # ---- field checks ----
    def validate_slug(self, value):
        value = (value or "").strip().lower()
        clash = Client.objects.filter(slug=value)
        if self.instance is not None:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("client with this slug already exists.")
        return value

    def validate_tone_of_voice(self, value):
        items = _clean_list(value)
        if len(", ".join(items)) > 255:
            raise serializers.ValidationError("Tone of voice is too long.")
        return ", ".join(items)

    def validate_posting_days(self, value):
        days = [d.upper() for d in _clean_list(value)]
        bad = [d for d in days if d not in WEEK_DAYS]
        if bad:
            raise serializers.ValidationError(f"Unknown day(s): {', '.join(bad)}. Use MON, TUE, WED, THU, FRI, SAT, SUN.")
        return ",".join(d for d in WEEK_DAYS if d in days)  # week order, no duplicates

    def validate_contact_phone(self, value):
        value = (value or "").strip()
        if value and (not value.isdigit() or len(value) != 10):
            raise serializers.ValidationError("Enter a 10 digit mobile number.")
        return value

    def validate_deliverables(self, value):
        seen = set()
        for row in value:
            key = (row["platform"], row["format"])
            if key in seen:
                raise serializers.ValidationError(f"{row['platform']} {row['format']} is listed twice.")
            seen.add(key)
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        start = attrs.get("contract_start", getattr(self.instance, "contract_start", None))
        end = attrs.get("contract_end", getattr(self.instance, "contract_end", None))
        if start and end and end < start:
            raise serializers.ValidationError({"contract_end": "Contract end must be on or after the start date."})
        if self.instance is None and not attrs.get("slug"):
            attrs["slug"] = self._unique_slug(attrs.get("name", ""))
        if "client_login" in attrs and self.instance is not None and self.instance.users.filter(role=User.ROLE_CLIENT).exists():
            raise serializers.ValidationError({"client_login": "This client already has a portal login. Use set password instead."})
        return attrs

    def _unique_slug(self, name):
        base = slugify(name)[:90] or "client"
        slug, n = base, 2
        while Client.objects.filter(slug=slug).exists():
            slug = f"{base}-{n}"
            n += 1
        return slug

    # ---- save ----
    def _save_related(self, client, deliverables, team_members, login):
        if deliverables is not None:
            client.deliverables.all().delete()
            ClientDeliverable.objects.bulk_create(
                [ClientDeliverable(client=client, **row) for row in deliverables if row["count_per_month"] > 0]
            )
            # Keep the old quota fields in step, so the older screens still show the right numbers.
            client.target_reels = sum(r["count_per_month"] for r in deliverables if r["format"] in REEL_FORMATS)
            client.target_stories = sum(r["count_per_month"] for r in deliverables if r["format"] in STORY_FORMATS)
            client.target_creatives = sum(
                r["count_per_month"] for r in deliverables if r["format"] not in REEL_FORMATS + STORY_FORMATS
            )
            client.save(update_fields=["target_reels", "target_stories", "target_creatives", "updated_at"])
        if team_members is not None:
            client.team_members.set(team_members)
        if login:
            User.objects.create_user(
                username=login["username"], password=login["password"],
                first_name=client.name[:150], role=User.ROLE_CLIENT, client_profile=client, team_group="",
            )

    @transaction.atomic
    def create(self, validated_data):
        deliverables = validated_data.pop("deliverables", None)
        team_members = validated_data.pop("team_members", None)
        login = validated_data.pop("client_login", None)
        client = Client.objects.create(**validated_data)
        self._save_related(client, deliverables, team_members, login)
        return client

    @transaction.atomic
    def update(self, instance, validated_data):
        deliverables = validated_data.pop("deliverables", None)
        team_members = validated_data.pop("team_members", None)
        login = validated_data.pop("client_login", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        self._save_related(instance, deliverables, team_members, login)
        return instance

    # ---- output ----
    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["tone_of_voice"] = _clean_list(instance.tone_of_voice)
        data["posting_days"] = _clean_list(instance.posting_days)
        data["team_lead"] = _user_brief(instance.team_lead)
        data["team_members"] = [_user_brief(u) for u in instance.team_members.all().order_by("first_name")]
        login = instance.users.filter(role=User.ROLE_CLIENT).order_by("id").first()
        data["client_login"] = {"username": login.username, "is_active": login.is_active} if login else None
        data["deliverables_total"] = sum(d["count_per_month"] for d in data.get("deliverables", []))
        return data
