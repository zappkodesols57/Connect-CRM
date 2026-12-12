from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import SAFE_METHODS, BasePermission, IsAuthenticated

from accounts.permissions import (
    ClientScopedQuerysetMixin,
    IsManagerOrReadOnly,
    is_admin,
    is_client,
    is_manager_or_admin,
)

from .models import CalendarItem, ItemActivity, MonthlyCalendar
from .serializers import CalendarItemSerializer, ItemActivitySerializer, MonthlyCalendarSerializer

# What each role may change on a calendar item (admin/manager may change everything)
EMPLOYEE_ITEM_FIELDS = {"status", "uploaded_asset_url", "media_url", "media_type"}
CLIENT_ITEM_FIELDS = {"status", "suggestion"}
CLIENT_ITEM_STATUSES = {"APPROVED", "CHANGES_REQ"}


class MonthlyCalendarViewSet(ClientScopedQuerysetMixin, viewsets.ModelViewSet):
    """Read: logged-in users (CLIENT only its own). Write: ADMIN or MANAGER."""

    serializer_class = MonthlyCalendarSerializer
    permission_classes = [IsManagerOrReadOnly]
    client_lookup = "client_id"

    def get_queryset(self):
        return self.scope_to_client(MonthlyCalendar.objects.select_related("client"))


class CalendarItemPermission(BasePermission):
    """Create/delete: ADMIN or MANAGER. Update: also an EMPLOYEE on items assigned to them,
    or a CLIENT reviewing its own items (field limits are checked in the view)."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in SAFE_METHODS or request.method in ("PUT", "PATCH"):
            return True
        return is_manager_or_admin(request)

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS or is_manager_or_admin(request):
            return True
        if is_client(request):
            return obj.calendar.client_id == request.user.client_profile_id
        return obj.assigned_to_id == request.user.id  # employee


class CalendarItemViewSet(ClientScopedQuerysetMixin, viewsets.ModelViewSet):
    serializer_class = CalendarItemSerializer
    permission_classes = [CalendarItemPermission]
    client_lookup = "calendar__client_id"

    def get_queryset(self):
        return self.scope_to_client(CalendarItem.objects.select_related("calendar", "assigned_to"))

    def perform_update(self, serializer):
        request = self.request
        if not is_manager_or_admin(request):
            changed = set(request.data.keys())
            allowed = CLIENT_ITEM_FIELDS if is_client(request) else EMPLOYEE_ITEM_FIELDS
            blocked = changed - allowed
            if blocked:
                raise PermissionDenied(f"You may not change: {', '.join(sorted(blocked))}.")
            if is_client(request) and "status" in changed and request.data.get("status") not in CLIENT_ITEM_STATUSES:
                raise ValidationError({"status": "Client can only approve or request changes."})
        serializer.save()


class ItemActivityPermission(BasePermission):
    """Anyone logged in may read/add comments on items they can see; only ADMIN edits or deletes."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return request.method in SAFE_METHODS or request.method == "POST" or is_admin(request)


class ItemActivityViewSet(ClientScopedQuerysetMixin, viewsets.ModelViewSet):
    serializer_class = ItemActivitySerializer
    permission_classes = [IsAuthenticated, ItemActivityPermission]
    client_lookup = "item__calendar__client_id"

    def get_queryset(self):
        return self.scope_to_client(ItemActivity.objects.select_related("item__calendar", "user"))

    def perform_create(self, serializer):
        item = serializer.validated_data["item"]
        if is_client(self.request) and item.calendar.client_id != self.request.user.client_profile_id:
            raise PermissionDenied("You can only comment on your own calendar.")
        # The author is always the logged-in user, never taken from the request body
        serializer.save(user=self.request.user)
