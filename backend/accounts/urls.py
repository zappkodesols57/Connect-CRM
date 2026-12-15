from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import (
    ClientUserCreateView,
    CsrfView,
    LoginView,
    LogoutView,
    MeView,
    OneTimeCodeRequestView,
    OneTimeCodeVerifyView,
    SetPasswordView,
    TeamMemberViewSet,
)

router = SimpleRouter()
router.register("team-members", TeamMemberViewSet, basename="team-member")

urlpatterns = [
    path("csrf/", CsrfView.as_view(), name="auth-csrf"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("otp/request/", OneTimeCodeRequestView.as_view(), name="auth-otp-request"),
    path("otp/verify/", OneTimeCodeVerifyView.as_view(), name="auth-otp-verify"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("client-users/", ClientUserCreateView.as_view(), name="auth-client-users"),
    path("users/<int:user_id>/set-password/", SetPasswordView.as_view(), name="auth-set-password"),
    path("", include(router.urls)),
]
