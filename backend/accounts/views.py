import hashlib
import re

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Q
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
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

from .access import IsAdminRole, IsInternal, is_staff_role, visible_clients
from .models import Designation, Profile, Role, Team
from .serial import me_payload, user_brief

User = get_user_model()


class LoginThrottle(AnonRateThrottle):
    scope = "login"


# After this many wrong passwords, the same person or place has to wait. Counted per account AND address,
# so nobody can lock a colleague out from somewhere else.
MAX_WRONG_LOGINS, WRONG_LOGIN_WAIT = 5, 15 * 60


def wrong_login_key(request, ident):
    # username and email of one person share one count
    match = User.objects.filter(Q(username__iexact=ident) | Q(email__iexact=ident)).order_by("-is_active", "pk").first()
    raw = f"{f'user:{match.pk}' if match else ident.lower()}|{LoginThrottle().get_ident(request)}"
    return "wrong-login:" + hashlib.sha256(raw.encode()).hexdigest()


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
    key = wrong_login_key(request, ident)
    if cache.get(key, 0) >= MAX_WRONG_LOGINS:
        return Response({"detail": "Too many wrong tries. Wait 15 minutes, then try again."}, status=status.HTTP_429_TOO_MANY_REQUESTS)
    usernames = [ident]
    if "@" in ident:
        # Several accounts can share one email (e.g. an old deactivated one): try every active match, not just the first
        matches = User.objects.filter(email__iexact=ident, is_active=True).order_by("pk")
        usernames = list(matches.values_list("username", flat=True)) or [ident]
    user = next(filter(None, (authenticate(request, username=name, password=password) for name in usernames)), None)
    if not user or not user.is_active:
        cache.add(key, 0, WRONG_LOGIN_WAIT)
        cache.incr(key)
        return Response({"detail": "Wrong username or password."}, status=status.HTTP_400_BAD_REQUEST)
    if user.profile.role == Role.CLIENT and user.profile.client and not user.profile.client.is_active:
        return Response({"detail": "This client workspace is discontinued."}, status=status.HTTP_400_BAD_REQUEST)
    cache.delete(key)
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
    data.update({"username": u.username, "email": u.email, "phone": p.phone, "isActive": u.is_active, "isFirstApprover": p.first_approver,
                 "isSecondApprover": p.is_second_approver, "isThirdApprover": p.is_third_approver,
                 "canOnboardClient": p.can_onboard_client, "canAddCalendarHistory": p.can_add_calendar_history,
                 "designationId": p.designation_id, "teamId": p.team_id, "teamName": p.team.name if p.team else None, "clientId": p.client_id,
                 "clients": list(u.member_clients.values_list("id", flat=True))})
    return data


# Left out of an employee's user list for people who are not on their clients (enforced here, not by the page)
PRIVATE_FIELDS = ("email", "isFirstApprover", "isSecondApprover", "isThirdApprover", "canOnboardClient", "canAddCalendarHistory")


def teammate_ids(user):
    """People on the same clients as this employee: members, team lead, approving manager. No Admins."""
    mine = list(visible_clients(user).values_list("pk", flat=True))
    people = User.objects.filter(Q(pk=user.pk) | Q(member_clients__in=mine) | Q(led_clients__in=mine) | Q(approving_clients__in=mine))
    return set(people.exclude(profile__role=Role.ADMIN).values_list("pk", flat=True))


# ---- checks for the Add / Edit user forms (the same rules are shown live in frontend/src/lib/userRules.ts)
PASSWORD_RE = re.compile(r"(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,128}")


def clean_name(value):
    name = " ".join(str(value or "").split())
    if not name:
        raise ValidationError({"name": "Enter the full name."})
    if len(name) > 150:
        raise ValidationError({"name": "Full name is too long."})
    return name


def clean_username(value, user=None):
    name = str(value or "").strip().lower()
    if user and name == user.username.lower():
        return user.username  # unchanged: older usernames may not follow today's rules
    if not name:
        raise ValidationError({"username": "Enter a username."})
    if len(name) > 150 or not re.fullmatch(r"[a-z0-9._-]+", name):
        raise ValidationError({"username": "Use only lowercase letters, numbers, dot, dash or underscore."})
    if not (re.search(r"[a-z]", name) and re.search(r"[0-9]", name)):
        raise ValidationError({"username": "Username must include both letters and numbers."})
    if User.objects.filter(username__iexact=name).exclude(pk=user.pk if user else None).exists():
        raise ValidationError({"username": "This username is already taken."})
    return name


def clean_email(value, user=None):
    email = str(value or "").strip()
    if not email or (user and email.lower() == user.email.lower()):
        return email
    try:
        validate_email(email)
    except DjangoValidationError:
        raise ValidationError({"email": "Enter a valid email, e.g. name@company.com."})
    if User.objects.filter(email__iexact=email, is_active=True).exclude(pk=user.pk if user else None).exists():
        raise ValidationError({"email": "Another active user already has this email."})
    return email


def clean_password(value, user=None):
    password = str(value or "")
    if not PASSWORD_RE.fullmatch(password):
        raise ValidationError({"password": "Use at least 8 characters with uppercase, lowercase, a number and a special character."})
    try:
        validate_password(password, user)
    except DjangoValidationError as e:
        raise ValidationError({"password": " ".join(e.messages)})
    return password


class UsersView(APIView):
    """GET: internal users (filter ?role=employee&client=ID, ?scope=team for the Team page). POST (Admin): create a user."""
    permission_classes = [IsInternal]

    def get(self, request):
        qs = User.objects.select_related("profile__designation", "profile__team", "profile__client").filter(is_active=True)
        role = request.query_params.get("role")
        if role == Role.CLIENT and not is_staff_role(request.user):
            return Response([])  # client logins are for Admin and Manager only
        if role:
            qs = qs.filter(profile__role=role)
        else:
            qs = qs.exclude(profile__role=Role.CLIENT)
        if request.query_params.get("client"):
            # people who work on this client: its members + team lead + Admins/Managers (for @mentions)
            cid = request.query_params["client"]
            qs = qs.filter(Q(member_clients=cid) | Q(led_clients=cid) | Q(profile__role__in=[Role.ADMIN, Role.MANAGER])).distinct()
        qs = qs.order_by("first_name", "username")
        if is_staff_role(request.user):
            return Response([user_row(u) for u in qs])
        team = teammate_ids(request.user)
        if request.query_params.get("scope") == "team":  # Team page: employees see only their own clients' people
            qs = qs.filter(pk__in=team)
        rows = [user_row(u) for u in qs]
        for row in rows:
            if row["id"] not in team:
                for key in PRIVATE_FIELDS:
                    row.pop(key)
                row.update(clientId=None, clients=[])  # username stays: chat needs it for @mentions
        return Response(rows)

    @transaction.atomic
    def post(self, request):
        if not IsAdminRole().has_permission(request, self):
            return Response({"detail": "Only Admin can add users."}, status=403)
        d = request.data
        first, _, last = clean_name(d.get("name")).partition(" ")
        username = clean_username(d.get("username"))
        email = clean_email(d.get("email"))
        role = d.get("role", Role.EMPLOYEE)
        if role not in Role.values:
            raise ValidationError({"role": "Unknown role."})
        password = clean_password(d.get("password"), User(username=username, email=email, first_name=first, last_name=last))
        u = User.objects.create_user(username=username, email=email, password=password, first_name=first, last_name=last)
        _apply_profile(u.profile, d)
        return Response(user_row(u), status=201)


def _apply_profile(p: Profile, d):
    if "role" in d:
        p.role = d["role"]
    if "phone" in d:
        phone = str(d["phone"] or "").strip()
        if phone:
            digits = re.sub(r"\D", "", phone)
            if not re.fullmatch(r"[+()\d]{10,20}", phone) or not (10 <= len(digits) <= 15):
                raise ValidationError({"phone": "Enter a valid contact number (10–15 digits, only digits, + and ())."})
        p.phone = phone[:15]
    if "designationId" in d:
        p.designation = Designation.objects.filter(pk=d["designationId"]).first() if d["designationId"] else None
    if "teamId" in d:
        p.team = Team.objects.filter(pk=d["teamId"]).first() if d["teamId"] else None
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


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAdminRole])
@transaction.atomic
def user_update(request, pk):
    u = get_object_or_404(User.objects.select_related("profile"), pk=pk)
    if request.method == "DELETE":
        if u.pk == request.user.pk:
            raise ValidationError({"detail": "You can’t delete yourself."})
        u.delete()  # their tasks, comments and messages stay, without a name; their time entries go with them
        return Response(status=status.HTTP_204_NO_CONTENT)
    fields = []
    if "name" in request.data:
        u.first_name, _, u.last_name = clean_name(request.data["name"]).partition(" ")
        fields += ["first_name", "last_name"]
    if "username" in request.data:
        u.username = clean_username(request.data["username"], u)
        fields.append("username")
    if "email" in request.data:
        u.email = clean_email(request.data["email"], u)
        fields.append("email")
    if fields:
        u.save(update_fields=fields)
    if "isActive" in request.data:
        if u.pk == request.user.pk and not request.data["isActive"]:
            raise ValidationError({"isActive": "You can’t deactivate yourself."})
        u.is_active = bool(request.data["isActive"])
        u.save(update_fields=["is_active"])
    if request.data.get("password"):
        u.set_password(clean_password(request.data["password"], u))
        u.save(update_fields=["password"])
    _apply_profile(u.profile, request.data)
    return Response(user_row(u))


class DesignationsView(APIView):
    permission_classes = [IsInternal]

    def get(self, request):
        return Response([{"id": d.pk, "name": d.name, "teamId": d.team_id} for d in Designation.objects.all()])

    def post(self, request):
        if not is_staff_role(request.user) or request.user.profile.role != Role.ADMIN:
            return Response({"detail": "Only Admin can add designations."}, status=403)
        name = str(request.data.get("name", "")).strip()
        if not name or Designation.objects.filter(name__iexact=name).exists():
            raise ValidationError({"name": "Enter a new designation name."})
        team = Team.objects.filter(pk=request.data["teamId"]).first() if request.data.get("teamId") else None
        d = Designation.objects.create(name=name, team=team)
        return Response({"id": d.pk, "name": d.name, "teamId": d.team_id}, status=201)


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
