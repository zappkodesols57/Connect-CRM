from django.contrib.auth import authenticate, get_user_model, login, logout
from django.db.models import Q
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status
from rest_framework.generics import get_object_or_404
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .permissions import IsAdminRole
from .serializers import ClientUserCreateSerializer, LoginSerializer, MeSerializer, SetPasswordSerializer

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
        # Always run authenticate (hashes a dummy password for unknown users) so timing
        # does not reveal which mobile numbers / usernames exist
        user = authenticate(request, username=username or "\x00no-such-user", password=data["password"])
        if user is None:
            # Same message for "no such user" and "wrong password" (no account guessing)
            return Response({"detail": INVALID_LOGIN}, status=status.HTTP_400_BAD_REQUEST)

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
