from django.db.models import Prefetch
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from accounts.permissions import ClientScopedQuerysetMixin, IsAdminOrReadOnly, is_admin, is_manager_or_admin, is_team

from .models import Client, ClientDeliverable
from .serializers import ClientOnboardSerializer, ClientSerializer


class OnboardPermission(BasePermission):
    """Team reads the onboarding form; ADMIN or MANAGER creates; ADMIN or the client's Team Lead edits."""

    message = "Only an admin or the client's Team Lead can change onboarding."

    def has_permission(self, request, view):
        if request.method == "GET":
            return is_team(request)
        return is_manager_or_admin(request)

    def has_object_permission(self, request, view, obj):
        if request.method == "GET" or is_admin(request):
            return True
        return obj.team_lead_id == request.user.id


class ClientViewSet(ClientScopedQuerysetMixin, viewsets.ModelViewSet):
    """Clients + Brand Hub. Team reads all, a CLIENT user reads only its own, only ADMIN writes.

    Onboarding (the full form) lives on /onboard/: POST to create, GET or PATCH /<id>/onboard/ to read or edit.
    """

    serializer_class = ClientSerializer
    permission_classes = [IsAdminOrReadOnly]
    client_lookup = "id"

    def get_queryset(self):
        queryset = Client.objects.all().order_by("name")
        if self.action in ("onboard", "onboard_detail"):
            queryset = queryset.select_related("team_lead").prefetch_related(
                "team_members", Prefetch("deliverables", queryset=ClientDeliverable.objects.all()), "users"
            )
        return self.scope_to_client(queryset)

    def get_permissions(self):
        if self.action in ("onboard", "onboard_detail"):
            return [OnboardPermission()]
        return super().get_permissions()

    @action(detail=False, methods=["post"], url_path="onboard")
    def onboard(self, request):
        serializer = ClientOnboardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        client = serializer.save()
        return Response(ClientOnboardSerializer(client).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get", "patch"], url_path="onboard")
    def onboard_detail(self, request, pk=None):
        client = self.get_object()
        if request.method == "GET":
            return Response(ClientOnboardSerializer(client).data)
        serializer = ClientOnboardSerializer(client, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        client = serializer.save()
        return Response(ClientOnboardSerializer(client).data)
