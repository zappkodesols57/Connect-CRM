import calendar
import datetime
import math
import re

from django.db import transaction
from django.db.models import Count, Max, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.access import IsInternal, IsStaffRole, can_create_tasks, is_staff_role, visible_clients, visible_tasks
from accounts.serial import user_brief
from tasks.files import check_upload, serve
from tasks.models import Stage, Task, TaskEvent
from tasks.serial import iso

from .excel_import import ImportError_, read_workbook
from .phones import clean_phone
from .portal import portal_logins, save_portal_login
from .services import commit_import
from .models import CONTENT_TYPES, PLATFORMS, WEEKDAYS, CalendarImport, Client, ClientDeliverable, ClientFile, IndustryEvent

PLATFORM_KEYS = {k for k, _ in PLATFORMS}
PLATFORM_NAMES = dict(PLATFORMS)
CONTENT_TYPE_KEYS = {k for k, _ in CONTENT_TYPES}
HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
LOGO_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
DONE_Q = Q(stage=Stage.POSTED) | Q(stage=Stage.CLIENT_APPROVAL, client_approved=True)
REVIEW_STAGES = [Stage.APPROVAL_1, Stage.APPROVAL_2, Stage.APPROVAL_3]


def month_progress(tasks_qs):
    total = tasks_qs.count()
    done = tasks_qs.filter(DONE_Q).count()
    review = tasks_qs.filter(Q(stage__in=REVIEW_STAGES) | Q(stage=Stage.CLIENT_APPROVAL, client_approved=False)).count()
    return {"total": total, "done": done, "review": review, "production": total - done - review,
            "pct": round(done * 100 / total) if total else 0}


def this_month_tasks(client):
    today = timezone.localdate()
    return Task.objects.filter(client=client, post_at__year=today.year, post_at__month=today.month)


def import_row(i):
    return {"id": i.pk, "clientId": i.client_id, "month": i.month_key, "source": i.source, "fileName": i.file_name,
            "title": i.title, "itemCount": i.item_count, "importedAt": iso(i.imported_at),
            "importedBy": user_brief(i.imported_by), "warnings": i.warnings, "events": i.events,
            "defaultPlatform": i.default_platform}


def client_file_row(f):
    return {"id": f.pk, "name": f.name, "size": f.size, "url": f"/api/client-files/{f.pk}/",
            "uploadedBy": user_brief(f.uploaded_by), "createdAt": iso(f.created_at)}


def client_row(c, user, full=False):
    data = {"id": c.pk, "name": c.name, "initials": c.initials, "color": c.color,
            "logoUrl": f"/api/clients/{c.pk}/logo/" if c.logo else None,
            "industry": c.industry, "progress": month_progress(this_month_tasks(c))}
    cals = list(c.calendar_imports.all().order_by("-year", "-month").values("id", "year", "month", "item_count", "source"))
    data["calendars"] = [
        {
            "id": x["id"],
            "month": f"{x['year']}-{x['month']:02d}",
            "itemCount": c.tasks.filter(post_at__year=x["year"], post_at__month=x["month"]).count(),
            "source": x["source"],
        }
        for x in cals
    ]
    if full:
        portal = [{**user_brief(p.user), "email": p.user.email, "username": p.user.username, "isActive": p.user.is_active}
                  for p in portal_logins(c)] if is_staff_role(user) else []  # client logins are for Admin and Manager only
        data.update({
            "state": c.state, "website": c.website, "locations": c.locations,
            "contactName": c.contact_name, "contactEmail": c.contact_email, "contactPhone": c.contact_phone,
            "contactNumber": c.contact_number,
            "contractStart": c.contract_start.isoformat() if c.contract_start else None,
            "contractEnd": c.contract_end.isoformat() if c.contract_end else None,
            "handles": c.handles or {}, "about": c.about, "audience": c.audience, "goals": c.goals,
            "tone": c.tone or [], "platforms": c.platforms or [], "teamIds": list(c.teams.values_list("id", flat=True)),
            "deliverables": [{"platform": d.platform, "contentType": d.content_type, "perMonth": d.per_month}
                             for d in c.deliverables.all()],
            "postingDays": c.posting_days or [],
            "postingTime": c.posting_time.strftime("%H:%M") if c.posting_time else None,
            "approvalRule": c.approval_rule,
            "brandColors": c.brand_colors or [], "secondaryColor": c.secondary_color, "moto": c.moto, "cta": c.cta,
            "brandValues": c.brand_values, "guidelines": c.guidelines, "specialNotes": c.special_notes,
            "fonts": c.fonts, "dos": c.dos, "donts": c.donts,
            "files": [client_file_row(f) for f in c.files.select_related("uploaded_by__profile")],
            "teamLead": user_brief(c.team_lead), "approvingManager": user_brief(c.approving_manager),
            "members": [user_brief(u) for u in c.members.select_related("profile")],
            "portalUsers": portal, "isActive": c.is_active, "createdAt": iso(c.created_at),
            "canCreateTasks": can_create_tasks(user, c), "canImport": is_staff_role(user) or user.profile.can_add_calendar_history,
            "canEdit": is_staff_role(user) or user.profile.can_onboard_client,
        })
    return data


class ClientsView(APIView):
    permission_classes = [IsInternal]

    def get(self, request):
        show_inactive = request.query_params.get("active") == "0" and is_staff_role(request.user)
        qs = visible_clients(request.user).filter(is_active=not show_inactive).select_related("team_lead").prefetch_related("calendar_imports")
        return Response([client_row(c, request.user) for c in qs])

    @transaction.atomic
    def post(self, request):
        if not (is_staff_role(request.user) or request.user.profile.can_onboard_client):
            raise PermissionError("Only Admin, Manager, or permitted users can add clients.")
        c = Client(name=str(request.data.get("name", "")).strip())
        _apply(c, request.data)
        if request.user.profile.role == "employee":
            c.members.add(request.user)
        if "portalLogin" in request.data:
            save_portal_login(c, request.data["portalLogin"], request.user)
        return Response(client_row(c, request.user, full=True), status=201)


def _apply(c, d):
    from django.contrib.auth import get_user_model
    User = get_user_model()
    for key, attr in (("name", "name"), ("industry", "industry"), ("state", "state"), ("website", "website"), ("locations", "locations"),
                      ("contactName", "contact_name"), ("contactEmail", "contact_email"),
                      ("about", "about"), ("audience", "audience"), ("goals", "goals"),
                      ("secondaryColor", "secondary_color"), ("moto", "moto"), ("cta", "cta"),
                      ("brandValues", "brand_values"), ("guidelines", "guidelines"), ("specialNotes", "special_notes"),
                      ("fonts", "fonts"), ("dos", "dos"), ("donts", "donts"),
                      ("approvalRule", "approval_rule"), ("color", "color")):
        if key in d:
            setattr(c, attr, str(d[key] or "").strip())
    for key, attr in (("contactNumber", "contact_number"), ("contactPhone", "contact_phone")):
        if key in d and str(d[key] or "").strip() != getattr(c, attr):  # an unchanged older number is left as it is
            setattr(c, attr, clean_phone(d[key], key))
    if c.website and "://" not in c.website:
        c.website = f"https://{c.website}"
    for key, attr in (("contractStart", "contract_start"), ("contractEnd", "contract_end")):
        if key in d:
            val = str(d[key] or "").strip()
            try:
                setattr(c, attr, datetime.date.fromisoformat(val) if val else None)
            except ValueError:
                raise ValidationError({key: "Use YYYY-MM-DD."})
    if c.contract_start and c.contract_end and c.contract_end < c.contract_start:
        raise ValidationError({"contractEnd": "Contract end must be after the start date."})
    if "brandColors" in d:
        cols = [str(x).strip() for x in (d["brandColors"] or []) if str(x).strip()][:12]
        for col in cols:
            if not HEX_RE.match(col):
                raise ValidationError({"brandColors": f'“{col}” is not a colour like #4F46E5.'})
        c.brand_colors = cols
    if "handles" in d:
        raw = d["handles"] or {}
        cleaned = {}
        for k, v in raw.items():
            if k in PLATFORM_KEYS and v:
                s = str(v).strip()[:300]
                if s.lower().startswith(("javascript:", "data:")):
                    raise ValidationError({"handles": "Invalid link."})
                cleaned[k] = s
        c.handles = cleaned
    if "tone" in d:
        c.tone = [str(x).strip()[:30] for x in (d["tone"] or []) if str(x).strip()][:12]
    if "postingDays" in d:
        days = set(d["postingDays"] or [])
        c.posting_days = [w for w in WEEKDAYS if w in days]
    if "postingTime" in d:
        val = str(d["postingTime"] or "").strip()
        try:
            c.posting_time = datetime.time.fromisoformat(val) if val else None
        except ValueError:
            raise ValidationError({"postingTime": "Use HH:MM."})
    if "platforms" in d:
        c.platforms = [p for p in d["platforms"] or [] if p in PLATFORM_KEYS]
    if "isActive" in d:
        c.is_active = bool(d["isActive"])
    if "teamLeadId" in d:
        c.team_lead = User.objects.filter(pk=d["teamLeadId"], profile__role="employee").first() if d["teamLeadId"] else None
    if "approvingManagerId" in d:
        c.approving_manager = User.objects.filter(pk=d["approvingManagerId"], profile__role__in=("admin", "manager")).first() if d["approvingManagerId"] else None
    if len(c.name) < 2:
        raise ValidationError({"name": "Enter the client name."})
    if Client.objects.filter(name__iexact=c.name).exclude(pk=c.pk).exists():
        raise ValidationError({"name": "A client with this name already exists."})
    c.full_clean()
    c.save()
    if "teamIds" in d:
        from accounts.models import Team
        c.teams.set(Team.objects.filter(pk__in=d["teamIds"] or []))
    from tasks.models import Notification
    if "memberIds" in d:
        old_ids = set(c.members.values_list("id", flat=True))
        members = list(User.objects.filter(pk__in=d["memberIds"] or [], profile__role="employee"))
        if c.team_lead and c.team_lead not in members:
            members.append(c.team_lead)
        c.members.set(members)
        added = [u for u in members if u.pk not in old_ids]
        if added:
            Notification.objects.bulk_create([Notification(user=u, kind="client", text=f"You were assigned to client {c.name}") for u in added])
    elif c.team_lead:
        if not c.members.filter(pk=c.team_lead.pk).exists():
            c.members.add(c.team_lead)
            Notification.objects.create(user=c.team_lead, kind="client", text=f"You were assigned as Team Lead for {c.name}")
    if "addMemberIds" in d:  # "Assign team" in the New task form: adds people, never removes anyone
        on_team = c.members.values_list("pk", flat=True)
        added = list(User.objects.filter(pk__in=d["addMemberIds"] or [], profile__role="employee", is_active=True).exclude(pk__in=on_team))
        c.members.add(*added)
        Notification.objects.bulk_create([Notification(user=u, kind="client", text=f"You were assigned to client {c.name}") for u in added])
    if "deliverables" in d:
        c.deliverables.all().delete()
        seen = set()
        rows = []
        for item in d["deliverables"] or []:
            p = item.get("platform")
            ct = item.get("contentType")
            pm = int(item.get("perMonth") or 0)
            if p not in PLATFORM_KEYS or ct not in CONTENT_TYPE_KEYS:
                raise ValidationError({"deliverables": "Unknown platform or content type."})
            if pm < 0 or pm > 200:
                raise ValidationError({"deliverables": "Monthly count must be between 0 and 200."})
            if pm > 0 and (p, ct) not in seen:
                seen.add((p, ct))
                rows.append(ClientDeliverable(client=c, platform=p, content_type=ct, per_month=pm))
        ClientDeliverable.objects.bulk_create(rows)
        if "platforms" not in d:
            used = {r.platform for r in rows}
            c.platforms = [k for k, _ in PLATFORMS if k in used]
            c.save(update_fields=["platforms"])


class ClientDetailView(APIView):
    permission_classes = [IsInternal]

    def get(self, request, pk):
        return Response(client_row(get_object_or_404(visible_clients(request.user), pk=pk), request.user, full=True))

    @transaction.atomic
    def patch(self, request, pk):
        if not (is_staff_role(request.user) or request.user.profile.can_onboard_client):
            raise PermissionError("Only Admin, Manager, or permitted users can edit clients.")
        c = get_object_or_404(visible_clients(request.user), pk=pk)
        _apply(c, request.data)
        if "portalLogin" in request.data:
            save_portal_login(c, request.data["portalLogin"], request.user)
        return Response(client_row(c, request.user, full=True))


@api_view(["GET"])
@permission_classes([IsInternal])
def client_overview(request, pk):
    """Progress for one month: by stage, by content type, plus latest calendar."""
    c = get_object_or_404(visible_clients(request.user), pk=pk)
    if not c.is_active:
        raise ValidationError({"client": "This client is discontinued."})
    key = request.query_params.get("month") or timezone.localdate().strftime("%Y-%m")
    y, m = (int(x) for x in key.split("-"))
    qs = Task.objects.filter(client=c, post_at__year=y, post_at__month=m)
    by_type = []
    for row in qs.values("content_type").annotate(total=Count("id")).order_by("-total"):
        done = qs.filter(DONE_Q, content_type=row["content_type"]).count()
        by_type.append({"type": row["content_type"], "total": row["total"], "done": done})
    by_stage = {}
    for t in qs.values("stage", "client_approved"):
        k = "client_approved" if t["stage"] == Stage.CLIENT_APPROVAL and t["client_approved"] else t["stage"]
        by_stage[k] = by_stage.get(k, 0) + 1
    latest = c.calendar_imports.order_by("-year", "-month").first()
    quotas = [{"platform": d.platform, "contentType": d.content_type, "perMonth": d.per_month,
               "planned": qs.filter(platform=d.platform, content_type=d.content_type).count()}
              for d in c.deliverables.all()]
    return Response({"month": key, "progress": month_progress(qs), "byType": by_type, "byStage": by_stage,
                     "latest": import_row(latest) if latest else None, "quotas": quotas})


@api_view(["GET"])
@permission_classes([IsInternal])
def client_calendars(request, pk):
    c = get_object_or_404(visible_clients(request.user), pk=pk)
    if not c.is_active:
        raise ValidationError({"client": "This client is discontinued."})
    rows = []
    for i in c.calendar_imports.select_related("imported_by__profile"):
        r = import_row(i)
        r["progress"] = month_progress(Task.objects.filter(client=c, post_at__year=i.year, post_at__month=i.month))
        rows.append(r)
    return Response(rows)


@api_view(["POST"])
@permission_classes([IsInternal])
def import_calendar(request):
    """multipart: file, year, month (1–12), defaultPlatform, clientId | newClientName, dryRun=1 → preview only."""
    if not (is_staff_role(request.user) or request.user.profile.can_add_calendar_history):
        raise PermissionError("You don't have permission to import calendars.")
    f = request.FILES.get("file")
    if not f or not f.name.lower().endswith(".xlsx"):
        raise ValidationError({"file": "Upload an .xlsx file (Google Sheets: File › Download › Microsoft Excel)."})
    if f.size > 10 * 1024 * 1024:
        raise ValidationError({"file": "File is larger than 10 MB."})
    try:
        year, month = int(request.data.get("year")), int(request.data.get("month"))
        assert 2000 <= year <= 2100 and 1 <= month <= 12
    except (TypeError, ValueError, AssertionError):
        raise ValidationError({"month": "Choose a valid month and year."})
    platform = request.data.get("defaultPlatform", "ig")
    if platform not in PLATFORM_KEYS:
        raise ValidationError({"defaultPlatform": "Not a valid platform."})
    try:
        parsed = read_workbook(f, year, month, platform)
    except ImportError_ as e:
        raise ValidationError({"file": str(e)})

    client = None
    if request.data.get("clientId"):
        client = get_object_or_404(visible_clients(request.user), pk=request.data["clientId"])
    existing = CalendarImport.objects.filter(client=client, year=year, month=month).first() if client else None

    preview = {
        "title": parsed.title, "suggestedClientName": parsed.suggested_client_name, "count": len(parsed.rows),
        "fixedDates": parsed.fixed_dates, "warnings": parsed.warnings, "skipped": parsed.skipped, "monthInFile": parsed.month_in_file, "columns": parsed.columns,
        "events": parsed.events, "dates": len({r.date for r in parsed.rows}),
        "replaces": {"id": existing.pk, "itemCount": existing.item_count, "fileName": existing.file_name} if existing else None,
        "rows": [{"row": r.row, "date": r.date.isoformat(), "platform": r.platform, "contentType": r.content_type,
                  "title": r.title, "stage": r.stage, "clientApproved": r.client_approved, "occasion": r.occasion}
                 for r in parsed.rows[:200]],
    }
    if str(request.data.get("dryRun", "")).lower() in ("1", "true"):
        return Response(preview)
    if parsed.skipped:
        first = parsed.skipped[0]
        raise ValidationError({"file": f"Nothing was imported: {len(parsed.skipped)} row(s) need fixing. Row {first['row']}: {first['message']}"})
    if not parsed.rows:
        raise ValidationError({"file": "Nothing to import — no rows with a date and content."})

    if not client:
        name = str(request.data.get("newClientName") or parsed.suggested_client_name or "").strip()
        if len(name) < 2:
            raise ValidationError({"newClientName": "Enter the new client’s name."})
    f.seek(0)
    imp = commit_import(parsed, f, f.name, year, month, platform, request.user, client=client,
                        new_client_name=str(request.data.get("newClientName") or parsed.suggested_client_name or "").strip())
    client = imp.client
    return Response({"import": import_row(imp), "clientId": client.pk, "preview": preview}, status=201)


@api_view(["GET", "DELETE"])
@permission_classes([IsInternal])
def calendar_import_item(request, pk):
    imp = get_object_or_404(CalendarImport.objects.filter(client__in=visible_clients(request.user)), pk=pk)
    if request.method == "GET":
        if imp.source == "generated" or not imp.file:
            raise NotFound("No file for generated calendar.")
        return serve(imp.file, imp.file_name)
    if not is_staff_role(request.user):
        raise PermissionError("Only Admin or Manager can remove a calendar.")
    if imp.file:
        imp.file.delete(save=False)
    imp.delete()  # deletes its tasks too
    return Response(status=204)


@api_view(["GET", "POST", "DELETE"])
@permission_classes([IsInternal])
def client_logo(request, pk):
    c = get_object_or_404(visible_clients(request.user), pk=pk)
    if not c.is_active:
        raise ValidationError({"client": "This client is discontinued."})
    if request.method == "GET":
        if not c.logo:
            raise NotFound("No logo.")
        return serve(c.logo, c.logo.name.split("/")[-1])
    if not is_staff_role(request.user):
        raise PermissionError("Only Admin or Manager can update the logo.")
    if request.method == "DELETE":
        if c.logo:
            c.logo.delete(save=True)
        return Response(client_row(c, request.user, full=True))
    f = request.FILES.get("file")
    if not f:
        raise ValidationError({"file": "Upload a PNG, JPG or WebP logo."})
    ext = "." + f.name.rsplit(".", 1)[-1].lower() if "." in f.name else ""
    if ext not in LOGO_EXTS or f.size > 5 * 1024 * 1024:
        raise ValidationError({"file": "Upload a PNG, JPG or WebP logo."})
    if c.logo:
        c.logo.delete(save=False)
    c.logo.save(f.name, f, save=True)
    return Response(client_row(c, request.user, full=True))


@api_view(["POST"])
@permission_classes([IsStaffRole])
def client_files(request, pk):
    c = get_object_or_404(visible_clients(request.user), pk=pk)
    if not c.is_active:
        raise ValidationError({"client": "This client is discontinued."})
    f = request.FILES.get("file")
    if not f:
        raise ValidationError({"file": "Choose a file to upload."})
    check_upload(f)
    cf = ClientFile.objects.create(client=c, file=f, name=f.name[:255], size=f.size, uploaded_by=request.user)
    return Response(client_file_row(cf), status=201)


@api_view(["GET", "DELETE"])
@permission_classes([IsInternal])
def client_file_item(request, pk):
    cf = get_object_or_404(ClientFile.objects.filter(client__in=visible_clients(request.user)), pk=pk)
    if request.method == "GET":
        return serve(cf.file, cf.name)
    if not is_staff_role(request.user):
        raise PermissionError("Only Admin or Manager can delete brand files.")
    cf.file.delete(save=False)
    cf.delete()
    return Response(status=204)


@api_view(["POST"])
@permission_classes([IsInternal])
@transaction.atomic
def generate_calendar(request, pk):
    if not (is_staff_role(request.user) or request.user.profile.can_add_calendar_history):
        raise PermissionError("You don't have permission to generate calendars.")
    c = get_object_or_404(visible_clients(request.user), pk=pk)
    if not c.is_active:
        raise ValidationError({"client": "This client is discontinued."})
    month_str = str(request.data.get("month", "")).strip()
    try:
        year, month = (int(x) for x in month_str.split("-"))
        assert 2000 <= year <= 2100 and 1 <= month <= 12
    except (ValueError, AssertionError):
        raise ValidationError({"month": "Choose a valid month (YYYY-MM)."})
    quotas = list(c.deliverables.filter(per_month__gt=0))
    if not quotas:
        raise ValidationError({"deliverables": "Add the monthly deliverables first."})
    existing = CalendarImport.objects.filter(client=c, year=year, month=month).first()
    replace = bool(request.data.get("replace"))
    if existing:
        if existing.source == "excel":
            raise ValidationError({"month": "This month already has an imported Excel calendar."})
        if not replace:
            raise ValidationError({"month": "This month already has a generated calendar."})
        existing.tasks.all().delete()
        existing.delete()
    _, num_days = calendar.monthrange(year, month)
    allowed_days = set(c.posting_days or WEEKDAYS)
    dates = [datetime.date(year, month, d) for d in range(1, num_days + 1)
             if WEEKDAYS[datetime.date(year, month, d).weekday()] in allowed_days]
    if not dates:
        dates = [datetime.date(year, month, d) for d in range(1, num_days + 1)]
    slots = []
    for q in quotas:
        for n in range(1, q.per_month + 1):
            slots.append((n / q.per_month, q.platform, q.content_type, n, q.per_month))
    slots.sort(key=lambda s: (s[0], s[1], s[2]))
    post_t = c.posting_time or datetime.time(10, 0)
    tz = timezone.get_current_timezone()
    imp = CalendarImport.objects.create(client=c, year=year, month=month, source="generated",
                                        item_count=len(slots), imported_by=request.user)
    for idx, (_, plat, ctype, n, total) in enumerate(slots):
        d = dates[math.floor(idx * len(dates) / len(slots))]
        post_dt = timezone.make_aware(datetime.datetime.combine(d, post_t), tz)
        t = Task.objects.create(
            client=c, calendar_import=imp, platform=plat, content_type=ctype,
            title=f"{PLATFORM_NAMES.get(plat, plat)} {ctype} {n} of {total}",
            stage=Stage.CREATED, post_at=post_dt, created_by=request.user,
        )
        TaskEvent.objects.create(task=t, actor=request.user, action="create", note="Generated from monthly deliverables")
    return Response({"count": len(slots), "import": import_row(imp)}, status=201)


@api_view(["GET"])
def industry_events(request):
    """Return DB-stored social media days & festivals for a given month and client/industry."""
    try:
        month = int(request.query_params.get("month") or timezone.localdate().month)
    except (TypeError, ValueError):
        month = timezone.localdate().month

    client_id = request.query_params.get("client")
    industries = {"All"}
    if client_id:
        c = visible_clients(request.user).filter(pk=client_id).first()
        if c and (c.state or "Maharashtra").strip().lower() != "maharashtra":
            return Response([])
        if c and c.industry:
            industries.add(c.industry)
    else:
        mh_clients = visible_clients(request.user).filter(Q(state__iexact="maharashtra") | Q(state=""))
        if not mh_clients.exists():
            return Response([])
        for ind in mh_clients.exclude(industry="").values_list("industry", flat=True).distinct():
            industries.add(ind)

    qs = IndustryEvent.objects.filter(month=month, industry__in=industries).order_by("day", "title")
    return Response([
        {"id": e.id, "industry": e.industry, "month": e.month, "day": e.day, "title": e.title, "kind": e.kind}
        for e in qs
    ])


@api_view(["GET"])
def import_template(request):
    """Download the empty .xlsx calendar."""
    from django.http import HttpResponse

    from .import_template import build_template
    resp = HttpResponse(build_template(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    resp["Content-Disposition"] = 'attachment; filename="zconnect_calendar_template.xlsx"'
    return resp


@api_view(["GET"])
def export_calendar(request, pk):
    """Export a client's selected month calendar as Excel (.xlsx), Word (.doc), or printable PDF."""
    import html
    import io
    import openpyxl
    from django.http import HttpResponse

    c = get_object_or_404(visible_clients(request.user), pk=pk)
    ym = request.query_params.get("month") or timezone.localdate().strftime("%Y-%m")
    fmt = (request.query_params.get("fmt") or request.query_params.get("type") or "xlsx").lower()
    try:
        yr, mo = map(int, ym.split("-"))
    except ValueError:
        yr, mo = timezone.localdate().year, timezone.localdate().month
        ym = f"{yr}-{mo:02d}"

    tasks = (
        visible_tasks(request.user).filter(client=c, post_at__year=yr, post_at__month=mo)  # a client login gets only what its portal shows
        .prefetch_related("links")
        .order_by("post_at", "id")
    )
    month_name = datetime.date(yr, mo, 1).strftime("%B %Y")
    brand = getattr(c, "color", None) or "#4F46E5"

    if fmt == "xlsx":
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = month_name[:31]
        ws.append(["Post Date", "Title", "Description", "Caption", "Platforms", "Content Type", "Status", "Reference URLs"])
        for t in tasks:
            links = ", ".join(l.url for l in t.links.all())
            plats = ", ".join(t.platforms or [t.platform])
            ws.append([
                timezone.localtime(t.post_at).replace(tzinfo=None, second=0, microsecond=0),
                t.title,
                t.description,
                t.caption,
                plats,
                t.content_type,
                t.stage,
                links,
            ])
        for (cell,) in ws.iter_rows(min_row=2, max_col=1):
            cell.number_format = "dd/mm/yyyy hh:mm"  # a real date, so Excel can sort and filter it
        ws.column_dimensions["A"].width = 18
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        resp = HttpResponse(buf.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        resp["Content-Disposition"] = f'attachment; filename="{c.name}_{ym}_calendar.xlsx"'
        return resp

    # Build grouped HTML for Word (.doc) and PDF (print)
    by_date = {}
    for t in tasks:
        d_key = timezone.localtime(t.post_at).strftime("%d %b %Y (%A)")
        by_date.setdefault(d_key, []).append(t)

    sections = []
    for d_label, items in by_date.items():
        cards = []
        for t in items:
            plats = ", ".join(p.upper() for p in (t.platforms or [t.platform]))
            links_html = "".join(f'<div><a href="{html.escape(l.url)}">{html.escape(l.title or l.url)}</a></div>' for l in t.links.all())
            cards.append(f"""
            <div style="border:1px solid #EAECF0;border-left:4px solid {brand};border-radius:10px;padding:12px 16px;margin-bottom:10px;background:#fff;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong style="font-size:15px;color:#101828;">{html.escape(t.title)}</strong>
                <span style="font-size:12px;font-weight:600;color:{brand};background:#F8FAFC;border:1px solid #EAECF0;padding:2px 8px;border-radius:999px;">{html.escape(plats)} · {html.escape(t.content_type.upper())} · {html.escape(t.stage.replace('_', ' ').title())}</span>
              </div>
              {f'<p style="margin:4px 0;font-size:13.5px;color:#344054;"><b>Description:</b> {html.escape(t.description)}</p>' if t.description else ''}
              {f'<p style="margin:4px 0;font-size:13.5px;color:#344054;"><b>Caption:</b> {html.escape(t.caption)}</p>' if t.caption else ''}
              {f'<div style="margin-top:6px;font-size:12.5px;color:#4F46E5;"><b>References:</b>{links_html}</div>' if links_html else ''}
            </div>""")
        sections.append(f"""
        <div style="margin-top:20px;">
          <h3 style="margin:0 0 10px;font-size:15px;color:{brand};border-bottom:1px solid #EAECF0;padding-bottom:6px;">{html.escape(d_label)}</h3>
          {''.join(cards)}
        </div>""")

    body_html = f"""<!doctype html>
<html><head><meta charset="utf-8"><title>{html.escape(c.name)} - {month_name}</title>
<style>body{{font-family:Inter,system-ui,sans-serif;color:#101828;max-width:860px;margin:0 auto;padding:28px;background:#fff;}} @media print{{body{{padding:0;}}}}</style>
</head><body>
  <div style="border-bottom:3px solid {brand};padding-bottom:14px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:flex-end;">
    <div>
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:{brand};">Content Calendar</div>
      <h1 style="margin:4px 0 0;font-size:26px;">{html.escape(c.name)}</h1>
    </div>
    <div style="font-size:16px;font-weight:600;color:#475467;">{month_name}</div>
  </div>
  {''.join(sections) if sections else '<p style="color:#667085;">No tasks scheduled for this month.</p>'}
  {'<script>window.onload=()=>window.print();</script>' if fmt == 'pdf' else ''}
</body></html>"""

    if fmt == "docx":
        resp = HttpResponse(body_html, content_type="application/msword")
        resp["Content-Disposition"] = f'attachment; filename="{c.name}_{ym}_calendar.doc"'
        return resp

    return HttpResponse(body_html, content_type="text/html; charset=utf-8")
