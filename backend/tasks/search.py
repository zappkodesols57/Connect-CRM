"""GET /api/search/?q=words → clients, calendars, tasks, people and chat, each limited to what the user may open.

Every word must match somewhere in the item. A section returns PAGE items plus its total;
?kind=tasks&offset=20 returns the next ones of that section only.
"""
import calendar
import re

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.access import IsInternal, is_staff_role, visible_clients, visible_tasks
from accounts.models import Role, display_name
from accounts.serial import user_brief
from accounts.views import teammate_ids
from chat.models import ChatMessage
from chat.views import visible_channels
from clients.models import CalendarImport

from .models import Stage, Task
from .serial import iso, task_summary

User = get_user_model()
PAGE = 20
MONTHS = [m.lower() for m in calendar.month_name]


def match(words, *fields):
    q = Q()
    for w in words:
        one = Q()
        for f in fields:
            one |= Q(**{f"{f}__icontains": w})
        q &= one
    return q


def find_clients(user, words):
    qs = visible_clients(user).filter(is_active=True)
    return qs.filter(match(words, "name", "industry", "state", "website", "contact_name", "contact_email", "contact_number", "contact_phone"))


def client_item(c, user):
    return {"id": c.pk, "name": c.name, "initials": c.initials, "color": c.color, "industry": c.industry,
            "logoUrl": f"/api/clients/{c.pk}/logo/" if c.logo else None}


def find_calendars(user, words):
    qs = CalendarImport.objects.filter(client__in=visible_clients(user).filter(is_active=True).values("pk")).select_related("client")
    for w in words:  # "dec 2026" finds the calendar as well as its client or file name
        one = match([w], "client__name", "title", "file_name")
        months = [i for i, name in enumerate(MONTHS) if len(w) >= 3 and name.startswith(w)]
        if months:
            one |= Q(month__in=months)
        if re.fullmatch(r"20\d\d", w):
            one |= Q(year=int(w))
        qs = qs.filter(one)
    return qs


def calendar_item(i, user):
    return {"id": i.pk, "client": client_item(i.client, user), "month": i.month_key, "itemCount": i.item_count}


def find_tasks(user, words):
    q = match(words, "title", "caption", "description", "client__name")
    key = re.fullmatch(r"crm-(\d{4,9})", " ".join(words))  # the number shown on the task, CRM-1448
    if key:
        q |= Q(pk=int(key[1]) - 1000)
    ids = visible_tasks(user).order_by().values("pk")
    return Task.objects.filter(q, pk__in=ids).select_related("client").prefetch_related("assignees__profile").order_by("-post_at", "-pk")


def find_people(user, words):
    qs = User.objects.filter(is_active=True).exclude(profile__role=Role.CLIENT).select_related("profile__designation", "profile__team")
    fields = ["first_name", "last_name", "username", "profile__designation__name", "profile__team__name"]
    if is_staff_role(user):
        fields.append("email")
    else:  # same people as on the Team page
        qs = qs.filter(pk__in=teammate_ids(user))
    return qs.filter(match(words, *fields)).order_by("first_name", "username")


def person_item(u, user):
    now = timezone.now()
    qs = (
        visible_tasks(user)
        .filter(assignees=u)
        .select_related("client")
        .prefetch_related("assignees__profile")
        .order_by("post_at", "pk")
    )
    pending, working, upcoming = [], [], []
    for t in qs[:60]:
        s = task_summary(t, user)
        if t.stage == Stage.WORKING:
            working.append(s)
        elif t.stage != Stage.POSTED:
            pending.append(s)
        if t.post_at and t.post_at >= now and t.stage != Stage.POSTED:
            upcoming.append(s)
    return dict(
        user_brief(u),
        username=u.username,
        taskGroups={"pending": pending, "working": working, "upcoming": upcoming},
    )


def find_chat(user, words):
    ids = visible_channels(user).order_by().values("pk")
    return (ChatMessage.objects.filter(match(words, "body", "attachment_name"), channel__in=ids)
            .select_related("channel", "author__profile").order_by("-created_at"))


def chat_item(m, user):
    ch = m.channel
    name = ch.name
    if ch.kind == "dm":
        other = ch.members.exclude(pk=user.pk).first()
        name = display_name(other) if other else ch.name
    return {"id": m.pk, "channelId": ch.pk, "channel": name, "isDirect": ch.kind == "dm",
            "author": user_brief(m.author), "text": (m.body or m.attachment_name)[:240], "createdAt": iso(m.created_at)}


SECTIONS = {
    "clients": (find_clients, client_item),
    "calendars": (find_calendars, calendar_item),
    "tasks": (find_tasks, task_summary),
    "people": (find_people, person_item),
    "chat": (find_chat, chat_item),
}


@api_view(["GET"])
@permission_classes([IsInternal])
def search(request):
    words = request.query_params.get("q", "").strip().lower()[:100].split()
    kind = request.query_params.get("kind")
    if kind and kind not in SECTIONS:
        raise ValidationError({"kind": "Unknown section."})
    try:
        offset = max(0, int(request.query_params.get("offset") or 0))
    except ValueError:
        raise ValidationError({"offset": "Use a number."})
    out = {}
    for name, (find, item) in SECTIONS.items():
        if kind and name != kind:
            continue
        qs = find(request.user, words) if words else None
        out[name] = {"total": qs.count() if words else 0,
                     "items": [item(x, request.user) for x in qs[offset:offset + PAGE]] if words else []}
    return Response(out)
