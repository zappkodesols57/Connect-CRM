from django.contrib.auth import get_user_model
from rest_framework import mixins, viewsets
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny

from .models import SocialAccount, SocialMonthlyMetric
from .serializers import SocialAccountSerializer, SocialMonthlyMetricSerializer, TeamMemberSerializer


class StandardPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100


def _int_param(request, name):
    value = (request.query_params.get(name) or "").strip()
    return int(value) if value.isdigit() else None


class SocialAccountViewSet(viewsets.ModelViewSet):
    """Social accounts. Filters: ?client=<id>&platform=<PLATFORM>"""

    serializer_class = SocialAccountSerializer
    pagination_class = StandardPagination
    permission_classes = [AllowAny]  # TODO: restrict writes to admin once real auth exists

    def get_queryset(self):
        qs = SocialAccount.objects.select_related("client", "assigned_to")
        client_id = _int_param(self.request, "client")
        if client_id:
            qs = qs.filter(client_id=client_id)
        platform = (self.request.query_params.get("platform") or "").strip().upper()
        if platform:
            qs = qs.filter(platform=platform)
        return qs


class SocialMonthlyMetricViewSet(viewsets.ModelViewSet):
    """Monthly targets vs actuals. Filters: ?client=<id>&account=<id>&month=<1-12>&year=<yyyy>"""

    serializer_class = SocialMonthlyMetricSerializer
    pagination_class = StandardPagination
    permission_classes = [AllowAny]  # TODO: restrict writes to admin once real auth exists

    def get_queryset(self):
        qs = SocialMonthlyMetric.objects.select_related("account", "account__assigned_to")
        for param, field in (("client", "account__client_id"), ("account", "account_id"),
                             ("month", "month"), ("year", "year")):
            value = _int_param(self.request, param)
            if value:
                qs = qs.filter(**{field: value})
        return qs


class TeamMemberViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Team members (non-client users) that can be assigned to social accounts."""

    serializer_class = TeamMemberSerializer
    pagination_class = StandardPagination
    permission_classes = [AllowAny]

    def get_queryset(self):
        return (
            get_user_model().objects.filter(is_active=True, role="EMPLOYEE")
            .exclude(first_name="")
            .order_by("first_name", "last_name")
        )
