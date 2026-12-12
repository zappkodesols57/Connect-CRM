from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import SocialAccountViewSet, SocialMonthlyMetricViewSet, TeamMemberViewSet

router = DefaultRouter()
router.register(r"accounts", SocialAccountViewSet, basename="social-account")
router.register(r"metrics", SocialMonthlyMetricViewSet, basename="social-metric")
router.register(r"team-members", TeamMemberViewSet, basename="social-team-member")

urlpatterns = [
    path("", include(router.urls)),
]
