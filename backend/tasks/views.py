from datetime import date, datetime, timedelta

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Case, Count, IntegerField, Max, Min, Q, When
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.access import (IsClientRole, IsInternal, can_create_tasks, is_first_approver, is_staff_role, role_of,
                             visible_clients, visible_tasks)
from accounts.models import Role, display_name
from accounts.serial import user_brief
from clients.models import PLATFORMS, CalendarImport, Client

from . import workflow
from .files import check_upload, serve
from .models import (ContentType, Notification, Priority, Stage, Task, TaskComment, TaskEvent, TaskLink, TaskMedia,
                     TimeEntry)
from .serial import event_row, iso, media_row, task_detail, task_summary

User = get_user_model()
PLATFORM_KEYS = {k for k, _ in PLATFORMS}


# ---------------------------------------------------------------- helpers
def parse_dt(value, field):
    if value in (None, ""):
        return None
    dt = parse_datetime(str(value))
    if not dt:
        raise ValidationError({field: "Use a valid date and time."})
    return timezone.make_aware(dt) if timezone.is_naive(dt) else dt


def month_range(key):
    try:
        y, m = (int(x) for x in str(key).split("-"))
        start = timezone.make_aware(datetime(y, m, 1))
    except (ValueError, TypeError):
        raise ValidationError({"month": "Use YYYY-MM."})
    end = timezone.make_aware(datetime(y + (m == 12), m % 12 + 1, 1))
    return start, end


def get_task(user, pk):
    try:
        return visible_tasks(user).prefetch_related("assignees__profile").get(pk=pk)
    except Task.DoesNotExist:
        raise NotFound("Task not found.")


def with_people(qs):
    return qs.select_related("client").prefetch_related("assignees__profile")


MY_TASK_STAGES = [Stage.ASSIGNED, Stage.WORKING, Stage.CHANGES]  # the assignee still has work to do


def due_tasks(user, due):
    """"overdue" / "today" tasks. Used by the footer counts AND the lists they open, so both always match."""
    qs = visible_tasks(user)
    if role_of(user) == Role.EMPLOYEE:
        qs = qs.filter(assignees=user, stage__in=MY_TASK_STAGES)
    else:
        qs = qs.exclude(stage=Stage.POSTED).exclude(stage=Stage.CLIENT_APPROVAL, client_approved=True)
    return qs.filter(due_at__lt=timezone.now()) if due == "overdue" else qs.filter(due_at__date=timezone.localdate())


# ---------------------------------------------------------------- tasks
class TasksView(APIView):
    def get(self, request):
        p = request.query_params
        qs = with_people(due_tasks(request.user, p["due"]) if p.get("due") in ("overdue", "today") else visible_tasks(request.user))
        if p.get("client"):
            qs = qs.filter(client_id=p["client"])
        if p.get("stage"):
            qs = qs.filter(stage__in=p["stage"].split(","))
        if p.get("assignee") == "me":
            qs = qs.filter(assignees=request.user)
        if p.get("month"):
            s, e = month_range(p["month"])
            qs = qs.filter(post_at__gte=s, post_at__lt=e)
        if p.get("search"):
            qs = qs.filter(Q(title__icontains=p["search"]) | Q(caption__icontains=p["search"]))
        return Response([task_summary(t, request.user) for t in qs[:1000]])

    @transaction.atomic
    def post(self, request):
        d = request.data
        client = get_object_or_404(visible_clients(request.user), pk=d.get("clientId"))
        if not can_create_tasks(request.user, client):
            raise PermissionError("Only Admin, Manager or a First approver of this client can create tasks.")
        title = str(d.get("title", "")).strip()
        if not 1 <= len(title) <= 200:
            raise ValidationError({"title": "Enter a title (up to 200 characters)."})
        post_at = parse_dt(d.get("postAt"), "postAt")
        if not post_at:
            raise ValidationError({"postAt": "Post date is required."})
        plats = [p for p in (d.get("platforms") or []) if p in PLATFORM_KEYS]
        ctypes = [c for c in (d.get("contentTypes") or []) if c in ContentType.values]
        t = Task(client=client, title=title, created_by=request.user, post_at=post_at,
                 platform=plats[0] if plats else _choice(d.get("platform", "ig"), PLATFORM_KEYS, "platform"),
                 content_type=ctypes[0] if ctypes else _choice(d.get("contentType", "post"), ContentType.values, "contentType"),
                 platforms=plats, content_types=ctypes,
                 priority=_choice(d.get("priority", "normal"), Priority.values, "priority"),
                 description=str(d.get("description", "")), caption=str(d.get("caption", "")))
        due_at = parse_dt(d.get("dueAt"), "dueAt")
        workflow.validate_due(t, due_at)
        t.due_at = due_at  # kept even when nobody is assigned yet
        t.full_clean(exclude=["calendar_import", "created_by"])
        t.save()
        if "teamIds" in d:
            from accounts.models import Team
            t.teams.set(Team.objects.filter(pk__in=d["teamIds"] or []))
        workflow.record_created(t, request.user)
        if d.get("assignees"):
            t = workflow.transition(t.pk, request.user, "assign", assignees=d["assignees"], due_at=due_at)
        return Response(task_detail(t, request.user), status=201)


def _choice(v, allowed, field):
    if v not in allowed:
        raise ValidationError({field: "Not a valid option."})
    return v


EDIT_ALL = {"title", "description", "caption", "tags", "priority", "platform", "contentType", "postAt", "dueAt", "estimateMinutes", "clientId"}
EDIT_ASSIGNEE = {"description", "caption", "tags", "estimateMinutes"}


class TaskDetailView(APIView):
    def get(self, request, pk):
        return Response(task_detail(get_task(request.user, pk), request.user))

    @transaction.atomic
    def patch(self, request, pk):
        if not IsInternal().has_permission(request, self):
            raise NotFound()
        t = get_task(request.user, pk)
        d = request.data
        full = workflow.can_assign(request.user, t)
        allowed = EDIT_ALL if full else EDIT_ASSIGNEE if workflow.is_assignee(request.user, t) else set()
        if not workflow.can_edit_text(request.user, t):
            allowed = allowed - {"description", "caption"}
        bad = set(d) - allowed
        if bad:
            raise PermissionError(f"You can’t change: {', '.join(sorted(bad))}.")
        changes = []
        if "clientId" in d and int(d["clientId"]) != t.client_id:
            if t.stage != Stage.CREATED:
                raise ValidationError({"clientId": "Client can’t change after the task is assigned."})
            t.client = get_object_or_404(visible_clients(request.user), pk=d["clientId"])
            changes.append("client")
        for key, attr in (("title", "title"), ("description", "description"), ("caption", "caption")):
            if key in d:
                setattr(t, attr, str(d[key]))
                changes.append(key)
        if "tags" in d:
            t.tags = [str(x)[:40] for x in (d["tags"] or [])][:20]
            changes.append("tags")
        if "priority" in d:
            t.priority = _choice(d["priority"], Priority.values, "priority")
            changes.append("priority")
        if "platform" in d:
            t.platform = _choice(d["platform"], PLATFORM_KEYS, "platform")
            changes.append("platform")
        if "contentType" in d:
            t.content_type = _choice(d["contentType"], ContentType.values, "contentType")
            changes.append("type")
        if "estimateMinutes" in d:
            t.estimate_minutes = int(d["estimateMinutes"]) if d["estimateMinutes"] not in (None, "") else None
            changes.append("estimate")
        if "postAt" in d:
            t.post_at = parse_dt(d["postAt"], "postAt") or t.post_at
            changes.append("post date")
        if "dueAt" in d:
            t.due_at = parse_dt(d["dueAt"], "dueAt")
            changes.append("due date")
        if t.due_at and t.due_at >= t.post_at:
            raise ValidationError({"dueAt": f"Due date must be before the post date ({timezone.localtime(t.post_at):%d %b, %I:%M %p})."})
        t.full_clean(exclude=["calendar_import", "created_by"])
        t.save()
        if "teamIds" in d:
            from accounts.models import Team
            t.teams.set(Team.objects.filter(pk__in=d["teamIds"] or []))
        if changes:
            TaskEvent.objects.create(task=t, actor=request.user, action="edit", from_stage=t.stage, to_stage=t.stage,
                                     note="Changed " + ", ".join(changes), round=t.round)
        return Response(task_detail(t, request.user))

    def delete(self, request, pk):
        if not is_staff_role(request.user):
            raise PermissionError("Only Admin or Manager can delete tasks.")
        get_task(request.user, pk).delete()
        return Response(status=204)


@api_view(["POST"])
def transition(request, pk):
    t = get_task(request.user, pk)  # visibility check
    d = request.data
    try:
        t = workflow.transition(
            t.pk, request.user, str(d.get("action", "")), note=str(d.get("note", "")),
            assignees=d.get("assignees"), due_at=parse_dt(d.get("dueAt"), "dueAt"),
            media_ids=d.get("mediaIds"), links=d.get("links"), posted_url=str(d.get("postedUrl", "")),
            expected_stage=d.get("expectedStage"))
    except workflow.Conflict as e:
        return Response({"detail": str(e)}, status=status.HTTP_409_CONFLICT)
    return Response(task_detail(t, request.user))


@api_view(["GET"])
@permission_classes([IsInternal])
def events(request, pk):
    t = get_task(request.user, pk)
    return Response([event_row(e) for e in t.events.select_related("actor__profile")])


# ---------------------------------------------------------------- links & media
@api_view(["POST"])
@permission_classes([IsInternal])
def add_link(request, pk):
    t = get_task(request.user, pk)
    url = workflow._clean_url(request.data.get("url"), field="url")
    link = TaskLink.objects.create(task=t, url=url, title=str(request.data.get("title", ""))[:160], added_by=request.user)
    return Response({"id": link.pk, "title": link.title, "url": link.url, "addedBy": user_brief(request.user)}, status=201)


@api_view(["DELETE"])
@permission_classes([IsInternal])
def delete_link(request, pk):
    link = get_object_or_404(TaskLink.objects.filter(task__in=visible_tasks(request.user)), pk=pk)
    if link.added_by_id != request.user.pk and not workflow.can_assign(request.user, link.task):
        raise PermissionError("You can remove only links you added.")
    link.delete()
    return Response(status=204)


@api_view(["POST"])
@permission_classes([IsInternal])
def upload_media(request, pk):
    t = get_task(request.user, pk)
    f = request.FILES.get("file")
    kind, name = check_upload(f)
    purpose = request.data.get("purpose", "reference")
    if purpose not in ("reference", "deliverable", "comment"):
        raise ValidationError({"purpose": "Not a valid option."})
    m = TaskMedia.objects.create(task=t, purpose=purpose, file=f, name=name, size=f.size, kind=kind, added_by=request.user)
    if purpose == "reference":
        TaskEvent.objects.create(task=t, actor=request.user, action="upload", from_stage=t.stage, to_stage=t.stage,
                                 note=f"Added reference {name}", round=t.round)
    return Response(media_row(m), status=201)


@api_view(["GET", "DELETE"])
def media_item(request, pk):
    """Download (GET) or remove (DELETE) a file. Clients may only download files of their approved deliverables / own feedback."""
    m = get_object_or_404(TaskMedia.objects.select_related("task"), pk=pk)
    t = m.task
    if not visible_tasks(request.user).filter(pk=t.pk).exists():
        raise NotFound()
    if role_of(request.user) == Role.CLIENT:
        ok = (m.purpose == "deliverable" and m.deliverables.exclude(result="rejected").exists()) or m.purpose == "feedback"
        if not ok:
            raise NotFound()
    if request.method == "DELETE":
        if role_of(request.user) == Role.CLIENT or (m.added_by_id != request.user.pk and not workflow.can_assign(request.user, t)):
            raise PermissionError("You can remove only files you added.")
        if m.deliverables.exists():
            raise ValidationError({"file": "Submitted work can’t be deleted."})
        m.file.delete(save=False)
        m.delete()
        return Response(status=204)
    return serve(m.file, m.name)


# ---------------------------------------------------------------- time tracking
def _minutes(a, b):
    return max(1, round((b - a).total_seconds() / 60))


@api_view(["POST"])
@permission_classes([IsInternal])
@transaction.atomic
def timer(request, pk, op):
    if op not in ("start", "stop"):
        raise NotFound()
    t = get_task(request.user, pk)
    running = TimeEntry.objects.select_for_update().filter(user=request.user, ended_at__isnull=True).first()
    now = timezone.now()
    if running:  # stopping, or starting another: stop the running one first
        running.ended_at = now
        running.minutes = _minutes(running.started_at, now)
        running.save()
    if op == "start":
        if not workflow.is_assignee(request.user, t):
            raise PermissionError("Only assignees can track time on this task.")
        try:
            TimeEntry.objects.create(task=t, user=request.user, started_at=now)
        except IntegrityError:
            return Response({"detail": "A timer is already running."}, status=409)
    return Response(time_payload(t, request.user))


def time_payload(t, user):
    rows = t.time_entries.select_related("user__profile")
    running = TimeEntry.objects.filter(user=user, ended_at__isnull=True).select_related("task").first()
    return {
        "entries": [{"id": e.pk, "user": user_brief(e.user), "startedAt": iso(e.started_at), "endedAt": iso(e.ended_at),
                     "minutes": e.minutes, "note": e.note, "manual": e.manual} for e in rows],
        "totalMinutes": sum(e.minutes for e in rows), "estimateMinutes": t.estimate_minutes,
        "running": {"taskId": running.task_id, "taskTitle": running.task.title, "startedAt": iso(running.started_at)} if running else None,
    }


class TimeView(APIView):
    permission_classes = [IsInternal]

    def get(self, request, pk):
        return Response(time_payload(get_task(request.user, pk), request.user))

    def post(self, request, pk):
        """Manual entry: Admin / Manager for anyone, assignees for themselves."""
        t = get_task(request.user, pk)
        uid = int(request.data.get("userId") or request.user.pk)
        if uid != request.user.pk and not is_staff_role(request.user):
            raise PermissionError("Only Admin or Manager can log time for others.")
        if uid == request.user.pk and not (workflow.is_assignee(request.user, t) or is_staff_role(request.user)):
            raise PermissionError("Only assignees can log time on this task.")
        start = parse_dt(request.data.get("startedAt"), "startedAt")
        minutes = int(request.data.get("minutes") or 0)
        if not start or not 1 <= minutes <= 24 * 60:
            raise ValidationError({"minutes": "Enter a start time and 1–1440 minutes."})
        TimeEntry.objects.create(task=t, user_id=uid, started_at=start, ended_at=start + timedelta(minutes=minutes),
                                 minutes=minutes, note=str(request.data.get("note", ""))[:255], manual=True)
        return Response(time_payload(t, request.user), status=201)


@api_view(["DELETE"])
@permission_classes([IsInternal])
def time_entry(request, pk):
    e = get_object_or_404(TimeEntry.objects.filter(task__in=visible_tasks(request.user)), pk=pk)
    if e.user_id != request.user.pk and not is_staff_role(request.user):
        raise PermissionError("You can delete only your own time.")
    e.delete()
    return Response(status=204)


# ---------------------------------------------------------------- comments (internal only)
def comment_row(c):
    deleted = c.deleted_at is not None
    return {"id": c.pk, "parentId": c.parent_id, "author": user_brief(c.author), "body": "" if deleted else c.body,
            "deleted": deleted, "edited": bool(c.edited_at), "createdAt": iso(c.created_at),
            "attachments": [] if deleted else [media_row(m) for m in c.attachments.all()],
            "mentions": [u.pk for u in c.mentions.all()]}


COMMENT_EDIT_WINDOW = timedelta(minutes=15)  # the same limit is in frontend/src/tasks/CommentsPanel.tsx


def mentionable(ids, t):
    """The mentioned people who may be told about this task: internal users who can see it."""
    ids = [int(i) for i in ids or []]
    return [u for u in User.objects.filter(pk__in=ids).exclude(profile__role=Role.CLIENT) if visible_tasks(u).filter(pk=t.pk).exists()]


class CommentsView(APIView):
    permission_classes = [IsInternal]

    def get(self, request, pk):
        t = get_task(request.user, pk)
        return Response([comment_row(c) for c in t.comments.select_related("author__profile").prefetch_related("attachments", "mentions")])

    @transaction.atomic
    def post(self, request, pk):
        t = get_task(request.user, pk)
        body = str(request.data.get("body", "")).strip()
        media = list(TaskMedia.objects.filter(pk__in=request.data.get("mediaIds") or [], task=t))
        if not body and not media:
            raise ValidationError({"body": "Write a comment or attach a file."})
        if len(body) > 5000:
            raise ValidationError({"body": "Comment is too long (5000 characters max)."})
        parent = t.comments.filter(pk=request.data.get("parentId")).first() if request.data.get("parentId") else None
        c = TaskComment.objects.create(task=t, author=request.user, body=body, parent=parent)
        c.attachments.set(media)
        people = mentionable(request.data.get("mentions"), t)
        c.mentions.set(people)
        who = display_name(request.user)
        workflow.notify(people, t, "mention", f"{who} mentioned you on “{t.title}”", exclude=request.user)
        # everyone else involved in the task: assignees, its creator and whoever assigned it
        involved = {u.pk: u for u in [*t.assignees.all(), t.created_by, t.assigned_by] if u and u.is_active and u not in people}
        workflow.notify([u for u in involved.values() if role_of(u) != Role.CLIENT and visible_tasks(u).filter(pk=t.pk).exists()],
                        t, "comment", f"{who} commented on “{t.title}”: {body[:80] or 'sent a file'}", exclude=request.user)
        return Response(comment_row(c), status=201)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsInternal])
def comment_item(request, pk):
    c = get_object_or_404(TaskComment.objects.filter(task__in=visible_tasks(request.user)), pk=pk)
    if c.author_id != request.user.pk and not (request.method == "DELETE" and is_staff_role(request.user)):
        raise PermissionError("You can change only your own comments.")
    if request.method == "DELETE":
        c.deleted_at = timezone.now()
        c.save(update_fields=["deleted_at"])
        return Response(comment_row(c))
    if c.deleted_at:
        raise ValidationError({"body": "This comment was deleted."})
    if timezone.now() - c.created_at > COMMENT_EDIT_WINDOW:
        raise ValidationError({"body": "A comment can be edited only in the first 15 minutes."})
    body = str(request.data.get("body", "")).strip()
    if not body and not c.attachments.exists():
        raise ValidationError({"body": "Comment can’t be empty."})
    if len(body) > 5000:
        raise ValidationError({"body": "Comment is too long (5000 characters max)."})
    if body != c.body:
        c.body, c.edited_at = body, timezone.now()
        c.save(update_fields=["body", "edited_at"])
        if "mentions" in request.data:
            before = set(c.mentions.values_list("pk", flat=True))
            people = mentionable(request.data["mentions"], c.task)
            c.mentions.set(people)
            workflow.notify([u for u in people if u.pk not in before], c.task, "mention",
                            f"{display_name(request.user)} mentioned you on “{c.task.title}”", exclude=request.user)
    return Response(comment_row(c))


# ---------------------------------------------------------------- queues
@api_view(["GET"])
@permission_classes([IsInternal])
def queue(request, name):
    u = request.user
    qs = with_people(visible_tasks(u))
    if name == "my-tasks":
        prio_order = Case(*[When(priority=p, then=i) for i, p in enumerate((Priority.URGENT, Priority.HIGH, Priority.NORMAL))], default=3, output_field=IntegerField())
        qs = qs.filter(assignees=u, stage__in=MY_TASK_STAGES).order_by(prio_order, "due_at", "post_at")
    elif name == "needs-assignment":
        qs = qs.filter(stage__in=[Stage.CREATED, Stage.CHANGES]).order_by("post_at")
    elif name in ("approval-1", "approval-2", "approval-3"):
        stage = {"approval-1": Stage.APPROVAL_1, "approval-2": Stage.APPROVAL_2, "approval-3": Stage.APPROVAL_3}[name]
        qs = qs.filter(stage=stage).order_by("stage_changed_at")  # same list for everyone; buttons follow allowedActions
    elif name == "ready-to-post":
        qs = qs.filter(stage=Stage.CLIENT_APPROVAL, client_approved=True).order_by("post_at")
    elif name == "with-client":
        qs = qs.filter(stage=Stage.CLIENT_APPROVAL, client_approved=False).order_by("stage_changed_at")
    else:
        raise NotFound()
    return Response([dict(task_summary(t, u), allowedActions=workflow.allowed_actions(t, u), waitingOn=workflow.waiting_on(t))
                     for t in list(qs)[:500]])


# ---------------------------------------------------------------- calendar month
@api_view(["GET"])
def calendar_month(request):
    """GET /api/calendar/?month=2026-12&client=ID → items on their post date + occasions."""
    key = request.query_params.get("month") or timezone.localdate().strftime("%Y-%m")
    s, e = month_range(key)
    qs = with_people(visible_tasks(request.user)).filter(post_at__gte=s, post_at__lt=e)
    imports = CalendarImport.objects.filter(client__in=visible_clients(request.user), year=s.year, month=s.month)
    if request.query_params.get("client"):
        qs = qs.filter(client_id=request.query_params["client"])
        imports = imports.filter(client_id=request.query_params["client"])
    events = {}
    for imp in imports:
        events.update(imp.events)
    return Response({"month": key, "items": [task_summary(t, request.user) for t in qs], "events": events})


# ---------------------------------------------------------------- dashboard & quick counts
@api_view(["GET"])
def quick_counts(request):
    """Numbers for the header badges, footer chips and sidebar."""
    u, today = request.user, timezone.localdate()
    qs = visible_tasks(u)
    if role_of(u) == Role.CLIENT:
        review = qs.filter(stage=Stage.CLIENT_APPROVAL, client_approved=False).count()
    else:
        review = sum(1 for t in qs.filter(stage__in=[Stage.APPROVAL_1, Stage.APPROVAL_2, Stage.APPROVAL_3])
                     if {"approve", "send_to_client"} & set(workflow.allowed_actions(t, u)))
    return Response({
        "dueToday": due_tasks(u, "today").count(),
        "overdue": due_tasks(u, "overdue").count(),
        "approvals": review,
        "postsToday": qs.filter(post_at__date=today).count(),
        "myTasks": qs.filter(assignees=u, stage__in=MY_TASK_STAGES).count(),
        "needsAssignment": qs.filter(stage__in=[Stage.CREATED, Stage.CHANGES]).count() if (is_staff_role(u) or is_first_approver(u)) else 0,
        "unread": Notification.objects.filter(user=u, read_at__isnull=True).count(),
    })


@api_view(["GET"])
def live(request):
    """GET /api/live/?task=ID → short markers that change when something new happens.
    Open pages ask every few seconds and reload their data only when a marker changed."""
    u, task_id = request.user, request.query_params.get("task", "")
    tasks = visible_tasks(u)
    ev = TaskEvent.objects.filter(task__in=tasks.order_by().values("pk")).aggregate(last=Max("pk"), n=Count("pk"))
    note = Notification.objects.filter(user=u).aggregate(last=Max("pk"), unread=Count("pk", filter=Q(read_at__isnull=True)))
    comments = None
    if task_id.isdigit() and role_of(u) != Role.CLIENT and tasks.filter(pk=task_id).exists():
        c = TaskComment.objects.filter(task_id=task_id).aggregate(last=Max("pk"), edited=Max("edited_at"), deleted=Max("deleted_at"))
        comments = f"{c['last']}|{c['edited']}|{c['deleted']}"
    return Response({"tasks": f"{ev['last']}|{ev['n']}", "notes": f"{note['last']}|{note['unread']}", "comments": comments})


@api_view(["GET"])
@permission_classes([IsInternal])
def dashboard(request):
    key = request.query_params.get("month") or timezone.localdate().strftime("%Y-%m")
    rng = (request.query_params.get("range") or "monthly").lower()
    today = timezone.localdate()
    tz = timezone.get_current_timezone()
    if rng == "today":
        s = timezone.make_aware(datetime.combine(today, datetime.min.time()), tz)
        e = s + timedelta(days=1)
    elif rng == "yesterday":
        yest = today - timedelta(days=1)
        s = timezone.make_aware(datetime.combine(yest, datetime.min.time()), tz)
        e = s + timedelta(days=1)
    elif rng == "weekly":
        start_wk = today - timedelta(days=today.weekday())
        s = timezone.make_aware(datetime.combine(start_wk, datetime.min.time()), tz)
        e = s + timedelta(days=7)
    elif rng == "yearly":
        yr = int(key.split("-")[0]) if "-" in key else today.year
        s = timezone.make_aware(datetime(yr, 1, 1), tz)
        e = timezone.make_aware(datetime(yr + 1, 1, 1), tz)
    else:
        s, e = month_range(key)
    period = Q(post_at__gte=s, post_at__lt=e)
    if rng in ("today", "yesterday", "weekly"):  # short views also show work created in that time, whenever it will be posted
        period |= Q(created_at__gte=s, created_at__lt=e)
    # by id: the joins inside visible_tasks() make grouped counts wrong for employees
    qs = Task.objects.filter(period, pk__in=visible_tasks(request.user).order_by().values("pk"))
    by_stage = dict(qs.order_by().values_list("stage").annotate(n=Count("id")))
    clients = []
    for c in visible_clients(request.user).filter(is_active=True):
        cq = qs.filter(client=c)
        total = cq.count()
        done = cq.filter(Q(stage=Stage.POSTED) | Q(stage=Stage.CLIENT_APPROVAL, client_approved=True)).count()
        clients.append({"id": c.pk, "name": c.name, "initials": c.initials, "color": c.color, "total": total, "done": done,
                        "review": cq.filter(stage__in=[Stage.APPROVAL_1, Stage.APPROVAL_2, Stage.APPROVAL_3, Stage.CLIENT_APPROVAL], client_approved=False).count(),
                        "pct": round(done * 100 / total) if total else 0})
    team = []
    for u in User.objects.filter(profile__role=Role.EMPLOYEE, is_active=True).select_related("profile__designation"):
        open_n = qs.filter(assignees=u, stage__in=[Stage.ASSIGNED, Stage.WORKING]).count()
        team.append(dict(user_brief(u), open=open_n, overdue=qs.filter(assignees=u, stage__in=[Stage.ASSIGNED, Stage.WORKING], due_at__lt=timezone.now()).count()))
    per_day = {r["day"]: r for r in qs.order_by().annotate(day=TruncDate("post_at")).values("day").annotate(
        planned=Count("id"), posted=Count("id", filter=Q(stage=Stage.POSTED)), first=Min("post_at"), last=Max("post_at"))}
    days = []
    for i in range((e - s).days):
        d = (s + timedelta(days=i)).date()
        r = per_day.get(d)
        days.append({"date": d.isoformat(), "planned": r["planned"] if r else 0, "posted": r["posted"] if r else 0,
                     "firstAt": iso(r["first"]) if r else None, "lastAt": iso(r["last"]) if r else None})
    total_rejections = TaskEvent.objects.filter(task__in=qs, action="reject").count()
    rejection_count = qs.filter(events__action="reject").distinct().count()
    return Response({"month": key, "total": qs.count(), "rejectionCount": rejection_count, "totalRejections": total_rejections, "byStage": by_stage, "clients": clients, "team": team, "days": days,
                     "waiting": [dict(task_summary(t, request.user), waitingOn=workflow.waiting_on(t))
                                 for t in with_people(qs.filter(stage__in=[Stage.APPROVAL_1, Stage.APPROVAL_2, Stage.APPROVAL_3])).order_by("stage_changed_at")[:8]]})


# ---------------------------------------------------------------- notifications
@api_view(["GET"])
def notifications(request):
    rows = Notification.objects.filter(user=request.user).select_related("task")[:50]
    return Response([{"id": n.pk, "kind": n.kind, "text": n.text, "taskId": n.task_id, "read": bool(n.read_at), "createdAt": iso(n.created_at)} for n in rows])


@api_view(["POST"])
def notifications_read(request):
    qs = Notification.objects.filter(user=request.user, read_at__isnull=True)
    if request.data.get("ids"):
        qs = qs.filter(pk__in=request.data["ids"])
    qs.update(read_at=timezone.now())
    return Response({"ok": True})


# ---------------------------------------------------------------- client portal
@api_view(["GET"])
@permission_classes([IsClientRole])
def portal_review(request):
    qs = with_people(visible_tasks(request.user)).order_by("post_at")
    if request.query_params.get("all") != "1":
        qs = qs.filter(stage=Stage.CLIENT_APPROVAL, client_approved=False)
    return Response([task_detail(t, request.user) for t in qs[:200]])


@api_view(["POST"])
@permission_classes([IsClientRole])
def portal_decide(request, pk, decision):
    if decision not in ("approve", "changes"):
        raise NotFound()
    t = get_task(request.user, pk)
    media = None
    if decision == "changes" and request.FILES.get("file"):
        kind, name = check_upload(request.FILES["file"])
        f = request.FILES["file"]
        media = TaskMedia.objects.create(task=t, purpose="feedback", file=f, name=name, size=f.size, kind=kind, added_by=request.user)
    try:
        t = workflow.transition(t.pk, request.user, "client_approve" if decision == "approve" else "client_changes",
                                note=str(request.data.get("note", "")), feedback_media=media)
    except workflow.Conflict as e:
        return Response({"detail": str(e)}, status=409)
    return Response(task_detail(t, request.user))


@api_view(["GET"])
def rejected_tasks(request):
    """Return currently rejected tasks (stage=changes_requested), scoped by role."""
    qs = with_people(visible_tasks(request.user).filter(stage="changes_requested"))
    if hasattr(request.user, "profile") and request.user.profile.role == Role.EMPLOYEE:
        qs = qs.filter(Q(assignees=request.user) | Q(created_by=request.user)).distinct()
    rows = []
    for t in qs.order_by("-stage_changed_at"):
        rej_ev = TaskEvent.objects.filter(task=t, action="reject").order_by("-id").first()
        rej_count = max(max(0, t.round - 1), TaskEvent.objects.filter(task=t, action="reject").count())
        item = dict(task_summary(t, request.user), rejectionCount=rej_count, lastReason=rej_ev.note if rej_ev else "")
        rows.append(item)
    return Response(rows)
