from django.db.models import Count, Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import SAFE_METHODS, BasePermission, IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import (
    ClientScopedQuerysetMixin,
    IsManagerOrReadOnly,
    is_admin,
    is_client,
    is_manager_or_admin,
)

from .models import CalendarItem, ItemActivity, MonthlyCalendar
from .serializers import (
    CalendarItemSerializer,
    GenerateCalendarSerializer,
    ImportCalendarSerializer,
    ItemActivitySerializer,
    MonthlyCalendarListSerializer,
    MonthlyCalendarSerializer,
    SheetListSerializer,
)
from .excel_import import SheetImportError, open_workbook, parse_sheet, preview, save_import, sheet_names
from .services import GenerateError, generate_calendar, month_name

# What each role may change on a calendar item (admin/manager may change everything)
EMPLOYEE_ITEM_FIELDS = {"status", "uploaded_asset_url", "media_url", "media_type"}
CLIENT_ITEM_FIELDS = {"status", "suggestion"}
CLIENT_ITEM_STATUSES = {"APPROVED", "CHANGES_REQ"}


def _int_param(request, name):
    value = (request.query_params.get(name) or "").strip()
    if not value:
        return None
    if not value.isdigit():
        raise ValidationError({name: "Must be a number."})
    return int(value)


class ItemPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 100


class MonthlyCalendarViewSet(ClientScopedQuerysetMixin, viewsets.ModelViewSet):
    """Read: logged-in users (CLIENT only its own). Write: ADMIN or MANAGER.

    Filters: ?client=<id>&month=<1-12 or name>&year=<yyyy>. The list shows counts; the detail shows items.
    POST /generate/ {client, month, year} makes the month's slots from the client's deliverables.
    """

    serializer_class = MonthlyCalendarSerializer
    permission_classes = [IsManagerOrReadOnly]
    client_lookup = "client_id"

    def get_serializer_class(self):
        if self.action == "list":
            return MonthlyCalendarListSerializer
        return MonthlyCalendarSerializer

    def get_queryset(self):
        queryset = MonthlyCalendar.objects.select_related("client").order_by("-year", "client__name", "id")
        if self.action == "list":
            queryset = queryset.annotate(
                items_count=Count("items"),
                posted_count=Count("items", filter=Q(items__status="PUBLISHED")),
            )
            client_id = _int_param(self.request, "client")
            year = _int_param(self.request, "year")
            month = (self.request.query_params.get("month") or "").strip()
            if client_id:
                queryset = queryset.filter(client_id=client_id)
            if year:
                queryset = queryset.filter(year=year)
            if month:
                try:
                    queryset = queryset.filter(month=month_name(month))
                except GenerateError as exc:
                    raise ValidationError({"month": str(exc)})
        else:
            queryset = queryset.prefetch_related("items__assigned_to", "items__activities")
        return self.scope_to_client(queryset)

    @action(detail=False, methods=["post"], url_path="generate")
    def generate(self, request):
        serializer = GenerateCalendarSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            cal = generate_calendar(data["client"], data["year"], data["month"])
        except GenerateError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        cal = MonthlyCalendar.objects.select_related("client").prefetch_related(
            "items__assigned_to", "items__activities"
        ).get(pk=cal.pk)
        return Response(MonthlyCalendarSerializer(cal).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"], url_path="import/sheets", parser_classes=[MultiPartParser, FormParser])
    def import_sheets(self, request):
        """Step 1 of the Excel import: list the sheet names in the uploaded file."""
        serializer = SheetListSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            workbook = open_workbook(serializer.validated_data["file"])
        except SheetImportError as exc:
            return Response({"file": [str(exc)]}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"sheets": sheet_names(workbook)})

    @action(detail=False, methods=["post"], url_path="import", parser_classes=[MultiPartParser, FormParser])
    def import_excel(self, request):
        """Step 2: dry_run=true (default) returns a preview + row errors; dry_run=false saves the calendar."""
        serializer = ImportCalendarSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            workbook = open_workbook(data["file"])
            parsed = parse_sheet(workbook, data["sheet"], data["year"], data["month"])
            result = {
                "sheet": parsed.sheet,
                "rows_ok": len(parsed.rows),
                "rows_failed": len(parsed.errors),
                "errors": parsed.errors,
                "content_count": parsed.counts,
                "preview": preview(parsed),
                "saved": False,
                "calendar": None,
            }
            if not data["dry_run"]:
                if not parsed.rows:
                    return Response({"detail": "No valid rows to import."}, status=status.HTTP_400_BAD_REQUEST)
                cal = save_import(
                    parsed, data["client"], data["year"], data["month"], data["platform"],
                    replace=data["replace"], set_deliverables=data["set_deliverables"],
                )
                result.update(saved=True, calendar=cal.id, preview=[])
        except SheetImportError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result, status=status.HTTP_201_CREATED if result["saved"] else status.HTTP_200_OK)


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

    pagination_class = ItemPagination

    def get_queryset(self):
        queryset = (
            CalendarItem.objects.select_related("calendar", "assigned_to")
            .annotate(activity_total=Count("activities"))
            .order_by("scheduled_date", "sr_no", "id")
        )
        params = self.request.query_params
        for param, lookup in (("calendar", "calendar_id"), ("client", "calendar__client_id"), ("assigned_to", "assigned_to_id")):
            value = _int_param(self.request, param)
            if value:
                queryset = queryset.filter(**{lookup: value})
        # `item_format`, not `format`: DRF keeps ?format= for choosing JSON / HTML output.
        for param, field in (("platform", "platform"), ("status", "status"), ("item_format", "format")):
            value = (params.get(param) or "").strip().upper()
            if value:
                queryset = queryset.filter(**{f"{field}__in": [v for v in value.split(",") if v]})
        return self.scope_to_client(queryset)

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
