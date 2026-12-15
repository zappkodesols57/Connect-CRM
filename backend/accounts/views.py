import secrets

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.core.mail import send_mail
from django.db.models import Q
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status, viewsets
from rest_framework.generics import get_object_or_404
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .permissions import IsAdminRole, is_admin, is_team
from .serializers import (
    TEAM_MEMBER_ROLES,
    ClientUserCreateSerializer,
    LoginSerializer,
    MeSerializer,
    SetPasswordSerializer,
    TeamMemberAdminSerializer,
)

User = get_user_model()

INVALID_LOGIN = "Invalid login details."


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """Sets the csrftoken cookie; the frontend calls this before logging in."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({"detail": "CSRF cookie set"})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    """POST {portal: admin|team|client, identifier, password}.

    admin  -> username or email, role ADMIN
    team   -> registered mobile number, role MANAGER or EMPLOYEE
    client -> client portal username, role CLIENT linked to a client
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def _find_username(self, portal, identifier):
        if portal == "admin":
            user = User.objects.filter(
                Q(username__iexact=identifier) | Q(email__iexact=identifier), role=User.ROLE_ADMIN
            ).first()
        elif portal == "team":
            digits = "".join(ch for ch in identifier if ch.isdigit())
            user = (
                User.objects.filter(mobile_number=digits, role__in=(User.ROLE_MANAGER, User.ROLE_EMPLOYEE)).first()
                if digits else None
            )
        else:
            user = User.objects.filter(
                username__iexact=identifier, role=User.ROLE_CLIENT, client_profile__isnull=False
            ).first()
        return user.username if user else None

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        username = self._find_username(data["portal"], data["identifier"])
        if username:
            user = authenticate(request, username=username, password=data["password"])
        else:
            # Unknown user: still hash the password once, so timing does not reveal which
            # mobile numbers / usernames exist. (No fake username in the DB query: PostgreSQL
            # rejects the old "\x00..." value with a DataError, which became a 500.)
            make_password(data["password"])
            user = None
        if user is None:
            # Same message for "no such user" and "wrong password" (no account guessing)
            return Response({"detail": INVALID_LOGIN}, status=status.HTTP_400_BAD_REQUEST)

        login(request, user)
        return Response(MeSerializer(user).data)


class OneTimeCodeRequestView(APIView):
    """POST {identifier} -> sends a 6-digit OTP to the user's registered email."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        identifier = (request.data.get("identifier") or "").strip()
        if not identifier:
            return Response({"detail": "Email or username is required."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(
            Q(username__iexact=identifier) | Q(email__iexact=identifier),
            is_active=True,
        ).first()
        if user and user.email:
            code = f"{secrets.randbelow(1000000):06d}"
            cache.set(f"otp:login:{user.pk}", code, timeout=600)
            send_mail(
                subject="Your ConnectCRM sign-in code",
                message=f"Your one-time sign-in code is: {code}\nIt expires in 10 minutes.",
                from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@connectcrm.local"),
                recipient_list=[user.email],
                fail_silently=True,
            )
        # Always return 200 to prevent account enumeration
        return Response({"detail": "If an account with an email exists, a one-time code has been sent."})


class OneTimeCodeVerifyView(APIView):
    """POST {identifier, code} -> verifies OTP and logs the user in."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        identifier = (request.data.get("identifier") or "").strip()
        code = (request.data.get("code") or "").strip()
        if not identifier or not code:
            return Response({"detail": "Email/username and code are required."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(
            Q(username__iexact=identifier) | Q(email__iexact=identifier),
            is_active=True,
        ).first()
        expected = cache.get(f"otp:login:{user.pk}") if user else None
        if not user or not expected or not secrets.compare_digest(str(expected), code):
            return Response({"detail": "Invalid or expired code."}, status=status.HTTP_400_BAD_REQUEST)

        cache.delete(f"otp:login:{user.pk}")
        login(request, user)
        return Response(MeSerializer(user).data)


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(MeSerializer(request.user).data)


class ClientUserCreateView(APIView):
    """ADMIN creates a client's portal login."""

    permission_classes = [IsAdminRole]

    def post(self, request):
        serializer = ClientUserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(MeSerializer(user).data, status=status.HTTP_201_CREATED)


class SetPasswordView(APIView):
    """ADMIN sets a new password for a team member or client user."""

    permission_classes = [IsAdminRole]

    def post(self, request, user_id):
        user = get_object_or_404(User, pk=user_id)
        serializer = SetPasswordSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        user.set_password(serializer.validated_data["password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Password updated."})


class TeamMemberPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100


class TeamMemberPermission(IsAdminRole):
    """The whole team may read the list (task assignment); only ADMIN may add or edit."""

    message = "Only an admin can add or change team members."

    def has_permission(self, request, view):
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return is_team(request)
        return is_admin(request)


class TeamMemberViewSet(viewsets.ModelViewSet):
    """GET/POST /api/auth/team-members/, GET/PATCH /api/auth/team-members/<id>/.

    No delete: set is_active=false instead, so the member cannot log in but past work keeps its owner.
    Non-admins see active members only. Filter with ?active=true|false.
    """

    serializer_class = TeamMemberAdminSerializer
    permission_classes = [TeamMemberPermission]
    pagination_class = TeamMemberPagination
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        qs = User.objects.filter(role__in=TEAM_MEMBER_ROLES).order_by("-is_active", "first_name", "last_name")
        active = (self.request.query_params.get("active") or "").strip().lower()
        if not is_admin(self.request):
            return qs.filter(is_active=True)
        if active in ("true", "1"):
            qs = qs.filter(is_active=True)
        elif active in ("false", "0"):
            qs = qs.filter(is_active=False)
        return qs
