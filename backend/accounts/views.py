from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.db.models import Q
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from clients.models import Client

from .access import IsAdminRole, IsInternal, is_staff_role
from .models import Designation, Profile, Role, Team
from .serial import me_payload, user_brief

User = get_user_model()


class LoginThrottle(AnonRateThrottle):
    scope = "login"


@api_view(["GET"])
@permission_classes([AllowAny])
@ensure_csrf_cookie
def csrf(request):
    """Sets the csrftoken cookie for the SPA."""
    return Response({"csrfToken": get_token(request)})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def login_view(request):
    # DRF skips CSRF for anonymous users; enforce it so login can't be forged cross-site.
    SessionAuthentication().enforce_csrf(request)
    ident = str(request.data.get("username", "")).strip()
    password = str(request.data.get("password", ""))
    if not ident or not password:
        raise ValidationError({"username": "Enter your username or email and password."})
    username = ident
    if "@" in ident:
        u = User.objects.filter(email__iexact=ident).first()
        username = u.username if u else ident
    user = authenticate(request, username=username, password=password)
    if not user or not user.is_active:
        return Response({"detail": "Wrong username or password."}, status=status.HTTP_400_BAD_REQUEST)
    if user.profile.role == Role.CLIENT and user.profile.client and not user.profile.client.is_active:
        return Response({"detail": "This client workspace is discontinued."}, status=status.HTTP_400_BAD_REQUEST)
    login(request, user)
    if request.data.get("remember") in (False, "false", "0"):
        request.session.set_expiry(0)
    return Response(me_payload(user))


@api_view(["POST"])
def logout_view(request):
    logout(request)
    return Response({"ok": True})


@api_view(["GET", "PATCH"])
def me(request):
    if request.method == "PATCH":
        p = request.user.profile
        fields = []
        if "snowEnabled" in request.data:
            p.snow_enabled = bool(request.data["snowEnabled"])
            fields.append("snow_enabled")
        if "winterPopupSeen" in request.data:
            p.winter_popup_seen = bool(request.data["winterPopupSeen"])
            fields.append("winter_popup_seen")
        if fields:
            p.save(update_fields=fields)
    return Response(me_payload(request.user))


def user_row(u):
    data = user_brief(u)
    p = u.profile
    data.update({"username": u.username, "email": u.email, "isActive": u.is_active, "isFirstApprover": p.first_approver,
                 "isSecondApprover": p.is_second_approver, "isThirdApprover": p.is_third_approver,
                 "canOnboardClient": p.can_onboard_client, "canAddCalendarHistory": p.can_add_calendar_history,
                 "designationId": p.designation_id, "teamId": p.team_id, "teamName": p.team.name if p.team else None, "clientId": p.client_id,
                 "clients": list(u.member_clients.values_list("id", flat=True))})
    return data


class UsersView(APIView):
    """GET: internal users (filter ?role=employee&client=ID). POST (Admin): create a user."""
    permission_classes = [IsInternal]

    def get(self, request):
        qs = User.objects.select_related("profile__designation", "profile__team", "profile__client").filter(is_active=True)
        role = request.query_params.get("role")
        if role:
            qs = qs.filter(profile__role=role)
        else:
            qs = qs.exclude(profile__role=Role.CLIENT)
        if request.query_params.get("client"):
            # people who work on this client: its members + team lead + Admins/Managers (for @mentions)
            cid = request.query_params["client"]
            qs = qs.filter(Q(member_clients=cid) | Q(led_clients=cid) | Q(profile__role__in=[Role.ADMIN, Role.MANAGER])).distinct()
        return Response([user_row(u) for u in qs.order_by("first_name", "username")])

    @transaction.atomic
    def post(self, request):
        if not IsAdminRole().has_permission(request, self):
            return Response({"detail": "Only Admin can add users."}, status=403)
        d = request.data
        username = str(d.get("username", "")).strip()
        if not username or User.objects.filter(username__iexact=username).exists():
            raise ValidationError({"username": "Choose a unique username."})
        import re
        if not (re.search(r"[A-Za-z]", username) and re.search(r"[0-9]", username)):
            raise ValidationError({"username": "Username must include both letters and numbers."})
        role = d.get("role", Role.EMPLOYEE)
        if role not in Role.values:
            raise ValidationError({"role": "Unknown role."})
        password = str(d.get("password", ""))
        validate_password(password)
        first, _, last = str(d.get("name", "")).strip().partition(" ")
        u = User.objects.create_user(username=username, email=str(d.get("email", "")).strip(), password=password,
                                     first_name=first, last_name=last)
        _apply_profile(u.profile, d)
        return Response(user_row(u), status=201)


def _apply_profile(p: Profile, d):
    if "role" in d:
        p.role = d["role"]
    if "designationId" in d:
        p.designation = Designation.objects.filter(pk=d["designationId"]).first() if d["designationId"] else None
    if "clientId" in d:
        p.client = Client.objects.filter(pk=d["clientId"]).first() if d["clientId"] else None
    if p.role != Role.EMPLOYEE:
        p.designation = None
    if p.role != Role.CLIENT:
        p.client = None
    elif not p.client:
        raise ValidationError({"clientId": "A client user must belong to a client."})
    if "isFirstApprover" in d:
        p.is_first_approver = bool(d["isFirstApprover"])
    if "isSecondApprover" in d:
        p.is_second_approver = bool(d["isSecondApprover"])
    if "isThirdApprover" in d:
        p.is_third_approver = bool(d["isThirdApprover"])
    if "canOnboardClient" in d:
        p.can_onboard_client = bool(d["canOnboardClient"])
    if "canAddCalendarHistory" in d:
        p.can_add_calendar_history = bool(d["canAddCalendarHistory"])
    if p.role != Role.EMPLOYEE:
        p.is_first_approver = False  # Admin / Manager approve anyway; clients never
    if p.role == Role.CLIENT:
        p.is_second_approver = p.is_third_approver = p.can_onboard_client = p.can_add_calendar_history = False
    if d.get("color"):
        p.color = str(d["color"])[:9]
    p.save()
    if "clients" in d and p.role == Role.EMPLOYEE:
        p.user.member_clients.set(Client.objects.filter(pk__in=d["clients"]))


@api_view(["PATCH"])
@permission_classes([IsAdminRole])
@transaction.atomic
def user_update(request, pk):
    u = User.objects.select_related("profile").get(pk=pk)
    if "isActive" in request.data:
        if u.pk == request.user.pk and not request.data["isActive"]:
            raise ValidationError({"isActive": "You can’t deactivate yourself."})
        u.is_active = bool(request.data["isActive"])
        u.save(update_fields=["is_active"])
    if request.data.get("password"):
        pw = str(request.data["password"])
        validate_password(pw, u)
        u.set_password(pw)
        u.save(update_fields=["password"])
    _apply_profile(u.profile, request.data)
    return Response(user_row(u))


class DesignationsView(APIView):
    permission_classes = [IsInternal]

    def get(self, request):
        return Response([{"id": d.pk, "name": d.name} for d in Designation.objects.all()])

    def post(self, request):
        if not is_staff_role(request.user) or request.user.profile.role != Role.ADMIN:
            return Response({"detail": "Only Admin can add designations."}, status=403)
        name = str(request.data.get("name", "")).strip()
        if not name or Designation.objects.filter(name__iexact=name).exists():
            raise ValidationError({"name": "Enter a new designation name."})
        d = Designation.objects.create(name=name)
        return Response({"id": d.pk, "name": d.name}, status=201)


class TeamsView(APIView):
    """GET: list teams. POST (Admin): create a new team."""
    permission_classes = [IsInternal]

    def get(self, request):
        return Response([{"id": t.id, "name": t.name} for t in Team.objects.all()])

    def post(self, request):
        if not hasattr(request.user, "profile") or request.user.profile.role != Role.ADMIN:
            raise ValidationError({"detail": "Only admins can create teams."})
        name = str(request.data.get("name", "")).strip()
        if not name:
            raise ValidationError({"name": "Enter a team name."})
        t, created = Team.objects.get_or_create(name__iexact=name, defaults={"name": name})
        if not created:
            raise ValidationError({"name": "This team already exists."})
        return Response({"id": t.id, "name": t.name}, status=201)
