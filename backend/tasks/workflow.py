"""The ONLY place where a task changes stage.

transition(task, user, action, **data) checks the rules, writes the timeline (TaskEvent), updates
stage / round / stage_changed_at, marks deliverables and sends in-app notifications — all inside one
transaction with SELECT … FOR UPDATE so two approvers can't move the same task at once.
"""
from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.validators import URLValidator
from django.db import transaction
from django.utils import timezone

from accounts.access import is_designer, is_first_approver, role_of
from accounts.models import Role, display_name

from .models import ClientFeedback, Deliverable, Notification, Stage, Task, TaskEvent, TaskMedia

User = get_user_model()


class Conflict(Exception):
    """The task already moved (someone else acted first)."""


# ---------------------------------------------------------------- who is who
def on_client(user, client) -> bool:
    return client.team_lead_id == user.pk or client.members.filter(pk=user.pk).exists()


def is_assignee(user, task) -> bool:
    return task.assignees.filter(pk=user.pk).exists()


def can_assign(user, task) -> bool:
    role = role_of(user)
    return role in (Role.ADMIN, Role.MANAGER) or (is_first_approver(user) and on_client(user, task.client))


def can_edit_text(user, task) -> bool:
    """Description and caption: whoever manages the task, or an assignee who isn't a designer."""
    return can_assign(user, task) or (is_assignee(user, task) and not is_designer(user))


def last_submitter_id(task):
    d = task.deliverables.order_by("-version").first()
    return d.submitted_by_id if d else None


def can_first_approve(user, task) -> bool:
    role = role_of(user)
    if role in (Role.ADMIN, Role.MANAGER):
        return True
    # First approver of this client — but not for work they submitted themselves
    return is_first_approver(user) and on_client(user, task.client) and last_submitter_id(task) != user.pk


def needs_client_approval(task) -> bool:
    rule = task.client.approval_rule
    if rule == "none":
        return False
    if rule == "video":
        return task.content_type in ("reel", "video", "short")
    return True


ACTIONS = ["assign", "reassign", "start", "submit", "approve", "reject", "send_to_client",
           "client_approve", "client_changes", "mark_posted"]


def allowed_actions(task: Task, user) -> list[str]:
    role, s = role_of(user), task.stage
    out = []
    if s == Stage.CREATED and can_assign(user, task):
        out.append("assign")
    if s == Stage.CHANGES and can_assign(user, task):
        out.append("reassign")
    if s in (Stage.ASSIGNED, Stage.CHANGES) and is_assignee(user, task):
        out.append("start")
    if s == Stage.WORKING and is_assignee(user, task):
        out.append("submit")
    if s == Stage.APPROVAL_1 and can_first_approve(user, task):
        out += ["approve", "reject"]
    if s == Stage.APPROVAL_2 and (role in (Role.ADMIN, Role.MANAGER) or getattr(user.profile, "is_second_approver", False)):
        out += ["approve", "reject"]
    if s == Stage.APPROVAL_3 and (role == Role.ADMIN or getattr(user.profile, "is_third_approver", False)):
        out += ["send_to_client", "reject"]
    if s == Stage.CLIENT_APPROVAL and not task.client_approved and role == Role.CLIENT and user.profile.client_id == task.client_id:
        out += ["client_approve", "client_changes"]
    if s == Stage.CLIENT_APPROVAL and task.client_approved and role in (Role.ADMIN, Role.MANAGER):
        out.append("mark_posted")
    return out


def waiting_on(task: Task) -> str:
    s = task.stage
    if s == Stage.CREATED:
        return "First approver / Manager to assign"
    if s == Stage.CHANGES:
        return "First approver / Manager to re-assign"
    if s in (Stage.ASSIGNED, Stage.WORKING):
        names = [display_name(u) for u in task.assignees.all()]
        return ", ".join(names) or "assignee"
    if s == Stage.APPROVAL_1:
        return "First approver (or Manager)"
    if s == Stage.APPROVAL_2:
        return "Manager"
    if s == Stage.APPROVAL_3:
        return "Admin"
    if s == Stage.CLIENT_APPROVAL:
        return "Admin / Manager to post" if task.client_approved else "Client"
    return ""


# ---------------------------------------------------------------- helpers
def _validate_due(task, due_at):
    if not due_at:
        return
    if due_at >= task.post_at:
        raise ValidationError({"due_at": f"Due date must be before the post date ({timezone.localtime(task.post_at):%d %b, %I:%M %p})."})


def _employees(ids):
    ids = list(dict.fromkeys(int(i) for i in ids or []))
    users = list(User.objects.filter(pk__in=ids, profile__role=Role.EMPLOYEE, is_active=True))
    if not users or len(users) != len(ids):
        raise ValidationError({"assignees": "Choose at least one active employee."})
    return users


def notify(users, task, kind, text, exclude=None):
    rows = [Notification(user=u, task=task, kind=kind, text=text[:300]) for u in {u.pk: u for u in users}.values()
            if not exclude or u.pk != exclude.pk]
    Notification.objects.bulk_create(rows)


def _first_approvers(task):
    c = task.client
    qs = User.objects.filter(profile__role=Role.EMPLOYEE, profile__is_first_approver=True, is_active=True)
    return list(qs.filter(member_clients=c)) + ([c.team_lead] if c.team_lead else [])


def _role_users(*roles):
    return list(User.objects.filter(profile__role__in=roles, is_active=True))


def _event(task, user, action, from_stage, to_stage, note=""):
    return TaskEvent.objects.create(task=task, actor=user, action=action, from_stage=from_stage, to_stage=to_stage,
                                    note=note, round=task.round,
                                    assignees_snapshot=[display_name(u) for u in task.assignees.all()])


def _move(task, to_stage):
    task.stage = to_stage
    task.stage_changed_at = timezone.now()


# ---------------------------------------------------------------- main
def transition(task_id: int, user, action: str, *, note: str = "", assignees=None, due_at=None,
               media_ids=None, links=None, posted_url: str = "", expected_stage: str | None = None,
               feedback_media: TaskMedia | None = None) -> Task:
    note = (note or "").strip()
    with transaction.atomic():
        task = Task.objects.select_for_update().select_related("client").get(pk=task_id)
        if expected_stage and task.stage != expected_stage:
            raise Conflict(f"Already moved to “{task.get_stage_display()}”. Refresh to see the latest.")
        if action not in allowed_actions(task, user):
            raise PermissionError("This action isn’t allowed for you at this stage.")
        frm, who = task.stage, display_name(user)

        if action in ("assign", "reassign"):
            people = _employees(assignees)
            due = due_at or task.due_at
            _validate_due(task, due)
            task.due_at = due
            task.assignees.set(people)
            task.assigned_by = user
            _move(task, Stage.ASSIGNED)
            task.save()
            _event(task, user, action, frm, Stage.ASSIGNED, note)
            notify(people, task, "assigned", f"{who} assigned you “{task.title}” ({task.client.name})", exclude=user)

        elif action == "start":
            _move(task, Stage.WORKING)
            task.save()
            _event(task, user, "start", frm, Stage.WORKING, note)

        elif action == "submit":
            media = list(TaskMedia.objects.filter(pk__in=media_ids or [], task=task))
            clean_links = [_clean_url(u) for u in (links or []) if str(u).strip()]
            if not media and not clean_links:
                raise ValidationError({"deliverable": "Attach at least one file or link with your work."})
            version = (task.deliverables.order_by("-version").values_list("version", flat=True).first() or 0) + 1
            d = Deliverable.objects.create(task=task, version=version, round=task.round, note=note,
                                           links=clean_links, submitted_by=user)
            TaskMedia.objects.filter(pk__in=[m.pk for m in media]).update(purpose=TaskMedia.Purpose.DELIVERABLE)
            d.files.set(media)
            _move(task, Stage.DONE)
            task.save()
            _event(task, user, "submit", frm, Stage.DONE, note or f"Submitted v{version}")
            _move(task, Stage.APPROVAL_1)
            task.save()
            _event(task, None, "auto", Stage.DONE, Stage.APPROVAL_1, "Sent for first approval")
            approvers = [u for u in _first_approvers(task) if u.pk != user.pk] or _role_users(Role.MANAGER, Role.ADMIN)  # never nobody
            notify(approvers, task, "review", f"{who} submitted “{task.title}” for first approval", exclude=user)

        elif action == "approve":
            to = Stage.APPROVAL_2 if frm == Stage.APPROVAL_1 else Stage.APPROVAL_3
            _move(task, to)
            task.save()
            _event(task, user, "approve", frm, to, note)
            notify(_role_users(Role.MANAGER) if to == Stage.APPROVAL_2 else _role_users(Role.ADMIN), task, "review",
                   f"“{task.title}” is waiting for your {'second' if to == Stage.APPROVAL_2 else 'third'} approval", exclude=user)

        elif action == "send_to_client":
            _move(task, Stage.CLIENT_APPROVAL)
            if not needs_client_approval(task):
                task.client_approved = True
                note = note or "Client approval not needed for this client — ready to post"
            task.save()
            _event(task, user, "send_to_client", frm, Stage.CLIENT_APPROVAL, note)
            if not task.client_approved:
                notify(list(User.objects.filter(profile__client=task.client)), task, "client_review",
                       f"New creative to review: “{task.title}”")

        elif action in ("reject", "client_changes"):
            if not note:
                raise ValidationError({"note": "Please write what needs to change."})
            if action == "client_changes":
                ClientFeedback.objects.create(task=task, author=user, approved=False, body=note, attachment=feedback_media)
            task.deliverables.filter(result=Deliverable.Result.PENDING).update(result=Deliverable.Result.REJECTED, result_note=note)
            task.round += 1
            task.client_approved = False
            _move(task, Stage.CHANGES)
            task.save()
            _event(task, user, action, frm, Stage.CHANGES, note)
            people = list(task.assignees.all()) + ([task.assigned_by] if task.assigned_by else []) + _first_approvers(task)
            notify(people, task, "changes", f"{'Client' if action == 'client_changes' else who} requested changes on “{task.title}”: {note}", exclude=user)

        elif action == "client_approve":
            ClientFeedback.objects.create(task=task, author=user, approved=True, body=note)
            task.deliverables.filter(result=Deliverable.Result.PENDING).update(result=Deliverable.Result.APPROVED)
            task.client_approved = True
            task.save()
            _event(task, user, "client_approve", frm, frm, note or "Approved by client — ready to post")
            notify(_role_users(Role.ADMIN, Role.MANAGER) + list(task.assignees.all()), task, "client_approved",
                   f"Client approved “{task.title}”")

        elif action == "mark_posted":
            task.posted_url = _clean_url(posted_url, field="posted_url")
            _move(task, Stage.POSTED)
            task.save()
            _event(task, user, "posted", frm, Stage.POSTED, task.posted_url)

        return task


def _clean_url(url, field="links"):
    url = str(url or "").strip()
    try:
        URLValidator(schemes=["http", "https"])(url)
    except ValidationError:
        raise ValidationError({field: f"“{url[:60]}” is not a valid http(s) link."})
    return url


def record_created(task, user, note="", action="create"):
    TaskEvent.objects.create(task=task, actor=user, action=action, to_stage=task.stage, note=note, round=task.round)
