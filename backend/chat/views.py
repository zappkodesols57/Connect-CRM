"""Team chat (polling). Client users get 404 on every endpoint — they are completely excluded."""
import re
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.access import IsInternal, is_staff_role, visible_clients
from accounts.models import Role, display_name
from accounts.serial import user_brief
from tasks.files import check_upload, serve
from tasks.models import Notification
from tasks.serial import iso

from .models import ChatChannel, ChatMessage, ChatReaction, ChatRead

User = get_user_model()
REACTIONS = ("👍", "❤️", "😂", "😮", "🎉")  # the same list is in frontend/src/pages/ChatPage.tsx
EDIT_WINDOW = timedelta(minutes=15)  # the same limit is in frontend/src/pages/ChatPage.tsx


def visible_channels(user):
    clients = visible_clients(user)
    return ChatChannel.objects.filter(
        Q(kind=ChatChannel.Kind.GENERAL) | Q(kind=ChatChannel.Kind.CLIENT, client__in=clients) | Q(kind=ChatChannel.Kind.DM, members=user)
    ).distinct()


def ensure_channels():
    """#general plus one channel per active client."""
    from clients.models import Client
    ChatChannel.objects.get_or_create(kind=ChatChannel.Kind.GENERAL, name="general")
    for c in Client.objects.filter(is_active=True, chat_channel__isnull=True):
        ChatChannel.objects.create(kind=ChatChannel.Kind.CLIENT, client=c, name=c.name.lower().replace(" ", "-")[:80])


def reaction_rows(m, user):
    """[{"emoji", "count", "mine", "names"}], in the order they were first used."""
    rows = {}
    for r in m.reactions.all():
        row = rows.setdefault(r.emoji, {"emoji": r.emoji, "count": 0, "mine": False, "names": []})
        row["count"] += 1
        row["mine"] = row["mine"] or r.user_id == user.pk
        row["names"].append(display_name(r.user))
    return list(rows.values())


def message_row(m, user):
    return {"id": m.pk, "author": user_brief(m.author), "body": m.body, "createdAt": iso(m.created_at),
            "edited": bool(m.edited_at), "parentId": m.parent_id,
            "replyTo": {"id": m.parent.pk, "author": user_brief(m.parent.author), "body": (m.parent.body or m.parent.attachment_name)[:120], "createdAt": iso(m.parent.created_at)} if m.parent else None,
            "reactions": reaction_rows(m, user),
            "attachment": {"name": m.attachment_name, "url": f"/api/chat/attachments/{m.pk}/"} if m.attachment else None}


@api_view(["GET", "POST"])
@permission_classes([IsInternal])
def channels(request):
    ensure_channels()
    if request.method == "POST":  # open (or create) a DM with another internal user
        other = get_object_or_404(User.objects.exclude(profile__role=Role.CLIENT), pk=request.data.get("userId"))
        ch = ChatChannel.objects.filter(kind="dm", members=request.user).filter(members=other).first()
        if not ch:
            ch = ChatChannel.objects.create(kind="dm", name=f"{display_name(request.user)} · {display_name(other)}"[:80])
            ch.members.set([request.user, other])
        return Response({"id": ch.pk}, status=201)
    rows = []
    reads = {r.channel_id: r.last_read_at for r in ChatRead.objects.filter(user=request.user)}
    for ch in visible_channels(request.user).select_related("client"):
        since = reads.get(ch.pk)
        unread = ch.messages.exclude(author=request.user)
        unread = unread.filter(created_at__gt=since) if since else unread
        last = ch.messages.order_by("-created_at").first()
        name = ch.name
        if ch.kind == "dm":
            other = ch.members.exclude(pk=request.user.pk).first()
            name = display_name(other) if other else ch.name
        rows.append({"id": ch.pk, "name": name, "kind": ch.kind, "clientId": ch.client_id,
                     "color": ch.client.color if ch.client else None, "unread": unread.count(),
                     "lastAt": iso(last.created_at) if last else None})
    return Response(rows)


def clean_body(value, has_file):
    body = str(value or "").strip()
    if not body and not has_file:
        raise ValidationError({"body": "Write a message."})
    if len(body) > 5000:
        raise ValidationError({"body": "Message is too long."})
    return body


def set_mentions(m, actor, ids=()):
    """Links the people mentioned in the text and notifies those who were not mentioned before."""
    before = set(m.mentions.values_list("pk", flat=True))
    unames = re.findall(r"@([A-Za-z0-9_.-]+)", m.body)
    people = list(User.objects.filter(Q(pk__in=ids) | Q(username__in=unames)).exclude(profile__role=Role.CLIENT).exclude(pk=actor.pk).distinct())
    m.mentions.set(people)
    Notification.objects.bulk_create([Notification(user=u, kind="mention", text=f"{display_name(actor)} mentioned you in #{m.channel.name}")
                                      for u in people if u.pk not in before])


@api_view(["GET", "POST"])
@permission_classes([IsInternal])
def messages(request, pk):
    ch = get_object_or_404(visible_channels(request.user), pk=pk)
    if request.method == "GET":
        qs = ch.messages.select_related("author__profile").prefetch_related("reactions__user")
        after = request.query_params.get("after")
        if after and parse_datetime(after):
            qs = qs.filter(created_at__gt=parse_datetime(after))
        else:
            qs = qs.order_by("-created_at")[:100]
            qs = sorted(qs, key=lambda m: (m.created_at, m.pk))
        return Response([message_row(m, request.user) for m in qs])
    f = request.FILES.get("file")
    body = clean_body(request.data.get("body"), bool(f))
    m = ChatMessage(channel=ch, author=request.user, body=body)
    if request.data.get("parentId"):
        m.parent = ChatMessage.objects.filter(pk=request.data["parentId"], channel=ch).first()
    if f:
        _, name = check_upload(f)
        m.attachment, m.attachment_name = f, name
    m.save()
    ids = [int(i) for i in (request.data.getlist("mentions") if hasattr(request.data, "getlist") else request.data.get("mentions") or [])]
    set_mentions(m, request.user, ids)
    ChatRead.objects.update_or_create(channel=ch, user=request.user, defaults={"last_read_at": timezone.now()})
    return Response(message_row(m, request.user), status=201)


@api_view(["POST"])
@permission_classes([IsInternal])
def mark_read(request, pk):
    ch = get_object_or_404(visible_channels(request.user), pk=pk)
    ChatRead.objects.update_or_create(channel=ch, user=request.user, defaults={"last_read_at": timezone.now()})
    return Response({"ok": True})


@api_view(["GET"])
@permission_classes([IsInternal])
def attachment(request, pk):
    m = get_object_or_404(ChatMessage.objects.filter(channel__in=visible_channels(request.user)), pk=pk)
    if not m.attachment:
        raise ValidationError({"file": "No attachment."})
    return serve(m.attachment, m.attachment_name)


@api_view(["POST"])
@permission_classes([IsInternal])
def react(request, pk):
    """{"emoji", "on"}: add or take back your own reaction."""
    m = get_object_or_404(ChatMessage.objects.filter(channel__in=visible_channels(request.user)), pk=pk)
    emoji = request.data.get("emoji")
    if emoji not in REACTIONS:
        raise ValidationError({"emoji": "Choose one of the shown reactions."})
    if request.data.get("on"):
        ChatReaction.objects.get_or_create(message=m, user=request.user, emoji=emoji)
    else:
        ChatReaction.objects.filter(message=m, user=request.user, emoji=emoji).delete()
    return Response(message_row(m, request.user))


@api_view(["PATCH", "DELETE"])
@permission_classes([IsInternal])
def message_item(request, pk):
    """PATCH: change the text of your own message (first 15 minutes). DELETE: remove it, with its file, for everyone."""
    m = get_object_or_404(ChatMessage.objects.filter(channel__in=visible_channels(request.user)), pk=pk)
    if request.method == "PATCH":
        if m.author_id != request.user.pk:
            raise PermissionError("You can edit only your own messages.")
        if timezone.now() - m.created_at > EDIT_WINDOW:
            raise ValidationError({"body": "A message can be edited only in the first 15 minutes."})
        body = clean_body(request.data.get("body"), bool(m.attachment))
        if body != m.body:
            m.body, m.edited_at = body, timezone.now()
            m.save(update_fields=["body", "edited_at"])
            set_mentions(m, request.user)
        return Response(message_row(m, request.user))
    if m.author_id != request.user.pk and not is_staff_role(request.user):
        raise PermissionError("You can delete only your own messages.")
    file = m.attachment
    m.delete()
    if file:
        file.delete(save=False)
    return Response(status=204)
