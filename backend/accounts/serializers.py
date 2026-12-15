from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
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


TEAM_MEMBER_ROLES = (User.ROLE_MANAGER, User.ROLE_EMPLOYEE)


def _clean(value):
    return (value or "").strip()


class TeamMemberAdminSerializer(serializers.ModelSerializer):
    """Agency team member (MANAGER / EMPLOYEE). ADMIN creates and edits; the team logs in with mobile number.

    The password is set only when creating; later changes go through users/<id>/set-password/.
    """

    name = serializers.SerializerMethodField()
    password = serializers.CharField(
        max_length=128, trim_whitespace=False, write_only=True, required=False, style={"input_type": "password"}
    )
    role = serializers.ChoiceField(choices=TEAM_MEMBER_ROLES, default=User.ROLE_EMPLOYEE)
    email = serializers.EmailField(required=False, allow_blank=True, max_length=254)

    class Meta:
        model = User
        fields = [
            "id", "username", "name", "first_name", "last_name", "email", "mobile_number",
            "designation", "team_group", "role", "can_assign_tasks", "is_active", "avatar_color",
            "date_joined", "password",
        ]
        read_only_fields = ["id", "username", "name", "date_joined"]
        extra_kwargs = {"first_name": {"required": True}}

    def get_name(self, obj):
        return f"{obj.first_name or ''} {obj.last_name or ''}".strip() or obj.username

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, "copy") else dict(data)
        for key in ("first_name", "last_name", "email", "mobile_number", "designation", "team_group"):
            if isinstance(data.get(key), str):
                data[key] = data[key].strip()
        return super().to_internal_value(data)

    def _others(self):
        qs = User.objects.all()
        return qs.exclude(pk=self.instance.pk) if self.instance else qs

    def validate_first_name(self, value):
        value = _clean(value)
        if not value:
            raise serializers.ValidationError("First name is required.")
        return value

    def validate_mobile_number(self, value):
        digits = "".join(ch for ch in _clean(value) if ch.isdigit())
        if self.instance and digits == self.instance.mobile_number:
            return digits  # unchanged (older numbers may not be 10 digits)
        if len(digits) != 10:
            raise serializers.ValidationError("Enter a 10 digit mobile number.")
        if self._others().filter(mobile_number=digits).exists():
            raise serializers.ValidationError("This mobile number is already registered.")
        return digits

    def validate_email(self, value):
        value = _clean(value).lower()
        if value and self._others().filter(Q(email__iexact=value) | Q(username__iexact=value)).exists():
            raise serializers.ValidationError("This email is already registered.")
        return value

    def validate(self, attrs):
        if self.instance is None:
            if not attrs.get("mobile_number"):
                raise serializers.ValidationError({"mobile_number": "Mobile number is required."})
            password = attrs.get("password") or ""
            if not password:
                raise serializers.ValidationError({"password": "Password is required."})
            try:
                validate_password(password, user=User(username=attrs.get("email") or attrs["mobile_number"]))
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"password": list(exc.messages)})
        else:
            attrs.pop("password", None)  # password changes go through set-password
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        username = validated_data.get("email") or f"team{validated_data['mobile_number']}"
        if User.objects.filter(username__iexact=username).exists():
            username = f"team{validated_data['mobile_number']}"
        return User.objects.create_user(username=username, password=password, **validated_data)
