from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from clients.models import Client

User = get_user_model()


class MeSerializer(serializers.ModelSerializer):
    """The logged-in user, as the frontend needs it to build the session."""

    name = serializers.SerializerMethodField()
    client = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name", "name", "role",
            "mobile_number", "designation", "team_group", "avatar_color", "can_assign_tasks", "client",
        ]

    def get_name(self, obj):
        return f"{obj.first_name or ''} {obj.last_name or ''}".strip() or obj.username

    def get_client(self, obj):
        c = obj.client_profile
        return {"id": c.id, "slug": c.slug, "name": c.name} if c else None


class LoginSerializer(serializers.Serializer):
    PORTALS = ("admin", "team", "client")

    portal = serializers.ChoiceField(choices=PORTALS)
    identifier = serializers.CharField(max_length=150, trim_whitespace=True)
    password = serializers.CharField(max_length=128, trim_whitespace=False, write_only=True)


class ClientUserCreateSerializer(serializers.Serializer):
    """Admin creates the client's portal login (one user per client)."""

    client = serializers.PrimaryKeyRelatedField(queryset=Client.objects.all())
    username = serializers.CharField(max_length=150, trim_whitespace=True)
    password = serializers.CharField(max_length=128, trim_whitespace=False, write_only=True)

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

    def create(self, validated_data):
        client = validated_data["client"]
        return User.objects.create_user(
            username=validated_data["username"],
            password=validated_data["password"],
            first_name=client.name[:150],
            role=User.ROLE_CLIENT,
            client_profile=client,
            team_group="",
        )


class SetPasswordSerializer(serializers.Serializer):
    password = serializers.CharField(max_length=128, trim_whitespace=False, write_only=True)

    def validate_password(self, value):
        validate_password(value, user=self.context.get("user"))
        return value
