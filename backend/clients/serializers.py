import re

from rest_framework import serializers

from .models import Client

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
