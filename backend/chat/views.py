"""Team chat (polling). Client users get 404 on every endpoint — they are completely excluded."""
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

from .models import ChatChannel, ChatMessage, ChatRead

User = get_user_model()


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


def message_row(m):
    return {"id": m.pk, "author": user_brief(m.author), "body": m.body, "createdAt": iso(m.created_at),
            "edited": bool(m.edited_at), "parentId": m.parent_id,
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


@api_view(["GET", "POST"])
@permission_classes([IsInternal])
def messages(request, pk):
    ch = get_object_or_404(visible_channels(request.user), pk=pk)
    if request.method == "GET":
        qs = ch.messages.select_related("author__profile")
        after = request.query_params.get("after")
        if after and parse_datetime(after):
            qs = qs.filter(created_at__gt=parse_datetime(after))
        else:
            qs = qs.order_by("-created_at")[:100]
            qs = sorted(qs, key=lambda m: (m.created_at, m.pk))
        return Response([message_row(m) for m in qs])
    body = str(request.data.get("body", "")).strip()
    f = request.FILES.get("file")
    if not body and not f:
        raise ValidationError({"body": "Write a message."})
    if len(body) > 5000:
        raise ValidationError({"body": "Message is too long."})
    m = ChatMessage(channel=ch, author=request.user, body=body)
    if f:
        _, name = check_upload(f)
        m.attachment, m.attachment_name = f, name
    m.save()
    import re
    ids = [int(i) for i in (request.data.getlist("mentions") if hasattr(request.data, "getlist") else request.data.get("mentions") or [])]
    unames = re.findall(r"@([A-Za-z0-9_.-]+)", body)
    people = list(User.objects.filter(Q(pk__in=ids) | Q(username__in=unames)).exclude(profile__role=Role.CLIENT).exclude(pk=request.user.pk).distinct())
    m.mentions.set(people)
    Notification.objects.bulk_create([Notification(user=u, kind="mention", text=f"{display_name(request.user)} mentioned you in #{ch.name}") for u in people])
    ChatRead.objects.update_or_create(channel=ch, user=request.user, defaults={"last_read_at": timezone.now()})
    return Response(message_row(m), status=201)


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


@api_view(["DELETE"])
@permission_classes([IsInternal])
def delete_message(request, pk):
    m = get_object_or_404(ChatMessage.objects.filter(channel__in=visible_channels(request.user)), pk=pk)
    if m.author_id != request.user.pk and not is_staff_role(request.user):
        raise PermissionError("You can delete only your own messages.")
    m.delete()
    return Response(status=204)
