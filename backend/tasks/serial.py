from django.db.models import Sum
from django.utils import timezone

from accounts.access import role_of
from accounts.models import Role
from accounts.serial import user_brief

from .models import Stage
from .workflow import allowed_actions, can_edit_text, waiting_on


def iso(dt):
    return timezone.localtime(dt).isoformat() if dt else None


def client_brief(c):
    return {"id": c.pk, "name": c.name, "initials": c.initials, "color": c.color}


def media_row(m):
    return {"id": m.pk, "name": m.name, "kind": m.kind, "size": m.size, "purpose": m.purpose,
            "url": f"/api/media/{m.pk}/", "addedBy": user_brief(m.added_by), "createdAt": iso(m.created_at)}


def task_summary(t, user=None):
    """Light shape for calendars, lists and queues."""
    post = timezone.localtime(t.post_at)
    return {
        "id": t.pk, "code": t.code, "title": t.title, "client": client_brief(t.client),
        "platform": t.platform, "contentType": t.content_type, "stage": t.stage,
        "platforms": t.platforms or [t.platform], "contentTypes": t.content_types or [t.content_type],
        "clientApproved": t.client_approved, "round": t.round, "priority": t.priority,
        "isGenerated": bool(t.calendar_import_id and t.calendar_import.source == "generated"),
        "date": post.date().isoformat(), "time": post.strftime("%H:%M"),
        "postAt": iso(t.post_at), "dueAt": iso(t.due_at), "stageChangedAt": iso(t.stage_changed_at),
        "occasion": t.occasion,
        "teamIds": list(t.teams.values_list("id", flat=True)),
        "assignees": [user_brief(u) for u in t.assignees.all()] if role_of(user) != Role.CLIENT else [],
    }


def task_detail(t, user):
    data = task_summary(t, user)
    client_view = role_of(user) == Role.CLIENT
    ev = t.events.filter(to_stage="changes_requested").exclude(note="").select_related("actor__profile").order_by("-created_at").first()
    data.update({
        "description": t.description, "caption": t.caption, "tags": t.tags, "postedUrl": t.posted_url,
        "lastRejection": {"by": user_brief(ev.actor), "note": ev.note, "at": iso(ev.created_at)} if ev else None,
        "allowedActions": allowed_actions(t, user),
        "waitingOn": waiting_on(t),
        "feedback": [{"id": f.pk, "approved": f.approved, "body": f.body, "author": user_brief(f.author),
                      "attachment": media_row(f.attachment) if f.attachment else None, "createdAt": iso(f.created_at)}
                     for f in t.feedback.select_related("author", "attachment")],
    })
    if client_view:
        # Client sees only the latest approved-or-pending submission and nothing internal
        d = t.deliverables.exclude(result="rejected").order_by("-version").first()
        data["deliverables"] = [_deliverable(d, client_view=True)] if d else []
        return data
    data.update({
        "canEditText": can_edit_text(user, t),
        "sr": t.sr, "purpose": t.purpose, "visuals": t.visuals, "sheetStatus": t.sheet_status,
        "source": {"fileName": t.calendar_import.file_name, "row": t.source_row} if t.calendar_import_id else None,
        "estimateMinutes": t.estimate_minutes,
        "trackedMinutes": t.time_entries.aggregate(s=Sum("minutes"))["s"] or 0,
        "createdBy": user_brief(t.created_by), "createdAt": iso(t.created_at), "assignedBy": user_brief(t.assigned_by),
        "links": [{"id": l.pk, "title": l.title, "url": l.url, "addedBy": user_brief(l.added_by)} for l in t.links.all()],
        "media": [media_row(m) for m in t.media.filter(purpose="reference")],
        "deliverables": [_deliverable(d) for d in t.deliverables.prefetch_related("files")],
        "commentCount": t.comments.filter(deleted_at__isnull=True).count(),
    })
    return data


def _deliverable(d, client_view=False):
    out = {"id": d.pk, "version": d.version, "round": d.round, "links": d.links,
           "files": [media_row(m) for m in d.files.all()], "submittedAt": iso(d.submitted_at), "result": d.result}
    if not client_view:
        out.update({"note": d.note, "resultNote": d.result_note, "submittedBy": user_brief(d.submitted_by)})
    return out


def event_row(e):
    return {"id": e.pk, "action": e.action, "fromStage": e.from_stage, "toStage": e.to_stage, "note": e.note,
            "round": e.round, "actor": user_brief(e.actor), "assignees": e.assignees_snapshot, "at": iso(e.created_at)}


STAGE_ORDER = [s.value for s in Stage]
