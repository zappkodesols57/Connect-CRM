from rest_framework import viewsets

from accounts.permissions import ClientScopedQuerysetMixin, IsAdminOrReadOnly

from .models import Client
from .serializers import ClientSerializer


class ClientViewSet(ClientScopedQuerysetMixin, viewsets.ModelViewSet):
    """Clients + Brand Hub. Team reads all, a CLIENT user reads only its own, only ADMIN writes."""

    serializer_class = ClientSerializer
    permission_classes = [IsAdminOrReadOnly]
    client_lookup = "id"

    def get_queryset(self):
        return self.scope_to_client(Client.objects.all().order_by("name"))
