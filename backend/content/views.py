from django.db.models import Count, F, Prefetch, Q
from django.db.models.functions import Coalesce
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import SAFE_METHODS, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import (
    ClientScopedQuerysetMixin,
    IsManagerOrReadOnly,
    IsTeamMember,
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
    BulkTransitionSerializer,
    ClientVersionSerializer,
    CommentSerializer,
    VersionCreateSerializer,
    VersionSerializer,
    TransitionSerializer,
)
from . import dashboard
from .workflow import add_version, BULK_ACTIONS, CLIENT_VISIBLE_STATUSES, STEP_STATUS, WorkflowError, apply_action
from .excel_import import SheetImportError, open_workbook, parse_sheet, preview, save_import, sheet_names
from .services import GenerateError, generate_calendar, month_name

# What each role may change on a calendar item with PATCH (admin/manager may change every field except status).
# Status always changes through POST /items/<id>/transition/.
EMPLOYEE_ITEM_FIELDS = {"uploaded_asset_url", "media_url", "media_type"}
CLIENT_ITEM_FIELDS = set()
WORKFLOW_FIELDS = {"status", "status_changed_at"}
# Once an item is in review, what was approved must not change silently. To change it, reject it first.
EDITABLE_STATUSES = {"DRAFT", "IN_PROGRESS", "CHANGES_REQ"}
LOCKED_IN_REVIEW_FIELDS = {
    "content", "visual_brief", "reel_bytes_script", "caption", "hashtags", "reference_url",
    "media_url", "uploaded_asset_url", "media_type", "format", "platform",
}


MAX_VERSIONS_LISTED = 50  # newest first; an item rarely has more than a few

COMMENT_COUNTS = {
    "internal_total": Count("activities", filter=Q(activities__visibility="INTERNAL"), distinct=True),
    "client_total": Count("activities", filter=Q(activities__visibility="CLIENT"), distinct=True),
}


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
        client_user = is_client(self.request)
        if self.action == "list":
            visible = Q(items__status__in=CLIENT_VISIBLE_STATUSES) if client_user else Q()
            queryset = queryset.annotate(
                items_count=Count("items", filter=visible),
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
            items = CalendarItem.objects.select_related("assigned_to").prefetch_related("activities", "versions")
            if client_user:
                items = items.filter(status__in=CLIENT_VISIBLE_STATUSES)
            queryset = queryset.prefetch_related(Prefetch("items", queryset=items))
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
            "items__assigned_to", "items__activities", "items__versions"
        ).get(pk=cal.pk)
        return Response(MonthlyCalendarSerializer(cal, context={"request": request}).data, status=status.HTTP_201_CREATED)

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
                # Overwriting a month or the client's deliverables = editing the client: admin or its Team Lead only.
                if (data["replace"] or data["set_deliverables"]) and not (
                    is_admin(request) or data["client"].team_lead_id == request.user.id
                ):
                    return Response(
                        {"detail": "Only an admin or this client's Team Lead can replace a calendar or set deliverables."},
                        status=status.HTTP_403_FORBIDDEN,
                    )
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
    WORKFLOW_ACTIONS = ("transition", "bulk_transition", "approvals", "comments", "versions")

    def get_permissions(self):
        if self.action in self.WORKFLOW_ACTIONS:
            return [IsAuthenticated()]  # who may do what is checked in content/workflow.py
        return super().get_permissions()

    def get_queryset(self):
        queryset = (
            CalendarItem.objects.select_related("calendar__client", "assigned_to")
            .prefetch_related("versions")
            .annotate(**COMMENT_COUNTS)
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
        if is_client(self.request):
            queryset = queryset.filter(status__in=CLIENT_VISIBLE_STATUSES)
        return self.scope_to_client(queryset)

    def perform_create(self, serializer):
        if WORKFLOW_FIELDS & set(self.request.data.keys()):
            raise ValidationError({"status": "New items start as DRAFT. Change status with /transition/."})
        serializer.save()

    def perform_update(self, serializer):
        request = self.request
        changed = set(request.data.keys())
        if WORKFLOW_FIELDS & changed:
            raise ValidationError({"status": "Change status with POST /api/content/items/<id>/transition/."})
        if not is_manager_or_admin(request):
            allowed = CLIENT_ITEM_FIELDS if is_client(request) else EMPLOYEE_ITEM_FIELDS
            blocked = changed - allowed
            if blocked:
                raise PermissionDenied(f"You may not change: {', '.join(sorted(blocked))}.")
        locked = changed & LOCKED_IN_REVIEW_FIELDS
        if locked and serializer.instance.status not in EDITABLE_STATUSES:
            raise ValidationError({
                "detail": f"This item is {serializer.instance.get_status_display()}. "
                          f"Request changes first to edit: {', '.join(sorted(locked))}."
            })
        serializer.save()

    # ---- approval workflow ----
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        """Move one item one step: {action, reason?, posted_url?}. See content/workflow.py for the rules."""
        item = self.get_object()  # 404 when the user cannot see the item
        serializer = TransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            item = apply_action(request.user, item.pk, data["action"], data.get("reason", ""), data.get("posted_url", ""))
        except WorkflowError as exc:
            body = {exc.field: [str(exc)]} if exc.field else {"detail": str(exc)}
            return Response(body, status=exc.status_code)
        item = CalendarItem.objects.select_related("calendar__client", "assigned_to").prefetch_related(
            "versions"
        ).annotate(**COMMENT_COUNTS).get(pk=item.pk)
        return Response(self.get_serializer(item).data)

    @action(detail=True, methods=["get", "post"], url_path="comments")
    def comments(self, request, pk=None):
        """Chat on one item. ?visibility=INTERNAL|CLIENT filters the list.

        Team: both threads. CLIENT: only the CLIENT thread, and its own posts always go there.
        """
        item = self.get_object()  # 404 when the user cannot see the item
        client_user = is_client(request)
        if request.method == "POST":
            serializer = CommentSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            visibility = ItemActivity.VISIBILITY_CLIENT if client_user else serializer.validated_data["visibility"]
            comment = serializer.save(item=item, user=request.user, action="COMMENT", visibility=visibility)
            return Response(CommentSerializer(comment).data, status=status.HTTP_201_CREATED)

        queryset = item.activities.select_related("user").order_by("created_at", "id")
        wanted = (request.query_params.get("visibility") or "").strip().upper()
        if wanted:
            if wanted not in (ItemActivity.VISIBILITY_INTERNAL, ItemActivity.VISIBILITY_CLIENT):
                raise ValidationError({"visibility": "Use INTERNAL or CLIENT."})
            queryset = queryset.filter(visibility=wanted)
        if client_user:
            queryset = queryset.filter(visibility=ItemActivity.VISIBILITY_CLIENT)
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(CommentSerializer(page, many=True).data)

    @action(detail=True, methods=["get", "post"], url_path="versions")
    def versions(self, request, pk=None):
        """Creative versions. POST {file_url, note?} adds the next one. A CLIENT sees only the latest version."""
        item = self.get_object()  # 404 when the user cannot see the item
        if request.method == "POST":
            if is_client(request):
                return Response({"detail": "Clients cannot upload versions."}, status=status.HTTP_403_FORBIDDEN)
            serializer = VersionCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            try:
                version = add_version(request.user, item.pk, data["file_url"], data.get("note", ""))
            except WorkflowError as exc:
                body = {exc.field: [str(exc)]} if exc.field else {"detail": str(exc)}
                return Response(body, status=exc.status_code)
            return Response(VersionSerializer(version).data, status=status.HTTP_201_CREATED)

        queryset = item.versions.select_related("uploaded_by").order_by("-version_no")
        if is_client(request):  # latest version only, without the internal note or the uploader
            return Response(ClientVersionSerializer(queryset[:1], many=True).data)
        return Response(VersionSerializer(queryset[:MAX_VERSIONS_LISTED], many=True).data)

    @action(detail=False, methods=["post"], url_path="bulk-transition")
    def bulk_transition(self, request):
        """Approve many items at once: {ids: [...], action}. Approve actions only. Each item succeeds or fails alone."""
        serializer = BulkTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        visible = set(self.get_queryset().filter(pk__in=data["ids"]).values_list("pk", flat=True))
        done, failed = [], []
        for item_id in data["ids"]:
            if item_id not in visible:
                failed.append({"id": item_id, "message": "Item not found."})
                continue
            try:
                apply_action(request.user, item_id, data["action"])
                done.append(item_id)
            except WorkflowError as exc:
                failed.append({"id": item_id, "message": str(exc)})
        return Response({"done": done, "failed": failed})

    @action(detail=False, methods=["get"], url_path="approvals")
    def approvals(self, request):
        """Review queue, oldest first. ?step=tl|admin|client (default by role). Employees have no queue."""
        role = getattr(request.user, "role", None)
        default_step = {"ADMIN": "admin", "MANAGER": "tl", "CLIENT": "client"}.get(role)
        if default_step is None:
            return Response({"detail": "Only reviewers have an approval queue."}, status=403)
        step = (request.query_params.get("step") or default_step).strip().lower()
        if step not in STEP_STATUS:
            raise ValidationError({"step": "Use tl, admin or client."})
        if role == "CLIENT" and step != "client":
            return Response({"detail": "Clients only see their own review queue."}, status=403)
        queryset = self.get_queryset().filter(status=STEP_STATUS[step])
        if role == "MANAGER" and step == "tl":
            queryset = queryset.filter(Q(calendar__client__team_lead=request.user) | Q(calendar__client__team_lead__isnull=True))
        queryset = queryset.annotate(waiting_since=Coalesce("status_changed_at", "updated_at")).order_by(
            F("waiting_since").asc(), "id"
        )
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)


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
        queryset = ItemActivity.objects.select_related("item__calendar", "user")
        if is_client(self.request):  # never the internal team chat or items still in internal review
            queryset = queryset.filter(
                visibility=ItemActivity.VISIBILITY_CLIENT, item__status__in=CLIENT_VISIBLE_STATUSES
            )
        return self.scope_to_client(queryset)

    def perform_create(self, serializer):
        item = serializer.validated_data["item"]
        extra = {}
        if is_client(self.request):
            if item.calendar.client_id != self.request.user.client_profile_id or item.status not in CLIENT_VISIBLE_STATUSES:
                raise PermissionDenied("You can only comment on your own calendar.")
            extra["visibility"] = ItemActivity.VISIBILITY_CLIENT
        # The author is always the logged-in user, never taken from the request body
        serializer.save(user=self.request.user, **extra)


class DashboardView(APIView):
    """GET /api/content/dashboard/?month=12&year=2026 (default: this month in IST).

    ADMIN sees everything, a MANAGER its own clients, an EMPLOYEE its own items. Clients get 403.
    """

    permission_classes = [IsTeamMember]

    def get(self, request):
        today = dashboard.today_ist()
        month = _int_param(request, "month") or today.month
        year = _int_param(request, "year") or today.year
        if not 1 <= month <= 12:
            raise ValidationError({"month": "Month must be between 1 and 12."})
        if not 2000 <= year <= 2100:
            raise ValidationError({"year": "Year looks wrong."})
        return Response(dashboard.build_dashboard(request.user, year, month))
