"""Numbers for the Admin / Team Lead / Member dashboard (one month at a time)."""

import calendar as pycal
import datetime
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.db.models import Count, Exists, OuterRef, Q
from django.utils import timezone

from clients.models import Client

from .models import CalendarItem, ItemActivity

IST = ZoneInfo("Asia/Kolkata")
OPEN_STATUSES = ("DRAFT", "IN_PROGRESS", "CHANGES_REQ")  # still with the maker
DONE_STATUSES = ("APPROVED", "PUBLISHED")
STATUS_ORDER = [code for code, _ in CalendarItem.STATUS_CHOICES]
LIST_LIMIT = 100


def today_ist():
    return timezone.now().astimezone(IST).date()


def _month_range(year, month):
    last = pycal.monthrange(year, month)[1]
    return datetime.date(year, month, 1), datetime.date(year, month, last)


def _scope(user, queryset):
    """ADMIN: everything. MANAGER: the clients it leads. EMPLOYEE: items assigned to it."""
    role = getattr(user, "role", None)
    if role == "ADMIN":
        return queryset
    if role == "MANAGER":
        return queryset.filter(calendar__client__team_lead=user)
    return queryset.filter(assigned_to=user)


def build_dashboard(user, year, month):
    start, end = _month_range(year, month)
    today = today_ist()
    items = _scope(user, CalendarItem.objects.filter(scheduled_date__range=(start, end)))
    overdue_q = Q(due_date__lt=today, status__in=OPEN_STATUSES)

    # --- pipeline + totals ---
    by_status = dict(items.values_list("status").annotate(n=Count("id")).values_list("status", "n"))
    pipeline = [{"status": s, "count": by_status.get(s, 0)} for s in STATUS_ORDER]
    total = sum(by_status.values())
    posted = by_status.get("PUBLISHED", 0)
    overdue = items.filter(overdue_q)

    # --- waiting for me ---
    role = getattr(user, "role", None)
    if role == "ADMIN":
        waiting = items.filter(status="INTERNAL_APPROVED")
    elif role == "MANAGER":
        waiting = items.filter(status="SUBMITTED")
    else:
        waiting = items.filter(status__in=OPEN_STATUSES)  # a member's own to-do
    waiting_oldest = (
        waiting.exclude(status_changed_at__isnull=True).order_by("status_changed_at").values_list("status_changed_at", flat=True).first()
    )

    # --- first-time client approval: of items the client reviewed, how many it never rejected ---
    client_rejects = ItemActivity.objects.filter(item=OuterRef("pk"), action="REJECT", visibility="CLIENT")
    reached_client = items.filter(activities__action="ADMIN_APPROVE").distinct()
    reviewed = reached_client.filter(Q(status__in=DONE_STATUSES) | Exists(client_rejects))
    reviewed_n = reviewed.count()
    first_time = reviewed.filter(status__in=DONE_STATUSES).exclude(Exists(client_rejects)).count()

    # --- clients ---
    client_ids = items.values("calendar__client_id")
    client_rows = (
        Client.objects.filter(id__in=client_ids)
        .annotate(
            total=Count("calendars__items", filter=Q(calendars__items__in=items)),
            done=Count("calendars__items", filter=Q(calendars__items__in=items.filter(status="PUBLISHED"))),
            late=Count("calendars__items", filter=Q(calendars__items__in=items.filter(overdue_q))),
        )
        .order_by("name")[:LIST_LIMIT]
    )
    clients = [
        {
            "id": c.id, "name": c.name, "slug": c.slug, "primary_color": c.primary_color,
            "done": c.done, "total": c.total, "late": c.late,
            "pct": round(c.done * 100 / c.total) if c.total else 0,
        }
        for c in client_rows
    ]

    # --- team workload (open = not yet approved by the client) ---
    team = []
    if role in ("ADMIN", "MANAGER"):
        User = get_user_model()
        open_items = items.exclude(status__in=DONE_STATUSES)
        members = (
            User.objects.filter(role__in=("MANAGER", "EMPLOYEE"), is_active=True)
            .annotate(
                open=Count("assigned_items", filter=Q(assigned_items__in=open_items), distinct=True),
                late=Count("assigned_items", filter=Q(assigned_items__in=items.filter(overdue_q)), distinct=True),
                clients=Count("assigned_items__calendar__client", filter=Q(assigned_items__in=items), distinct=True),
            )
            .filter(Q(open__gt=0) | Q(clients__gt=0) | Q(role="EMPLOYEE"))
            .order_by("-open", "first_name")[:LIST_LIMIT]
        )
        team = [
            {
                "id": m.id, "name": f"{m.first_name} {m.last_name}".strip() or m.username,
                "role": m.role, "designation": m.designation, "open": m.open, "late": m.late, "clients": m.clients,
            }
            for m in members
        ]
    unassigned = items.filter(assigned_to__isnull=True).exclude(status__in=DONE_STATUSES).count()

    return {
        "period": {"month": month, "year": year, "start": start.isoformat(), "end": end.isoformat(), "today": today.isoformat()},
        "scope": {"ADMIN": "all", "MANAGER": "my_clients"}.get(role, "my_items"),
        "kpis": {
            "active_clients": len(clients),
            "onboarded_this_month": Client.objects.filter(created_at__date__range=(start, end)).count() if role == "ADMIN" else None,
            "items": total,
            "posted": posted,
            "posted_pct": round(posted * 100 / total) if total else 0,
            "waiting_for_me": waiting.count(),
            "waiting_oldest_since": waiting_oldest.isoformat() if waiting_oldest else None,
            "overdue": overdue.count(),
            "overdue_clients": overdue.values("calendar__client_id").distinct().count(),
            "unassigned": unassigned,
            "first_time_client_approval_pct": round(first_time * 100 / reviewed_n) if reviewed_n else None,
        },
        "pipeline": pipeline,
        "clients": clients,
        "team": team,
    }
