"""Approval workflow for every calendar item.

DRAFT -> IN_PROGRESS -> SUBMITTED -> INTERNAL_APPROVED -> READY_FOR_CLIENT -> APPROVED -> PUBLISHED
                ^            (TL / Manager)   (Admin)          (Client)
                +------------ CHANGES_REQ <-- reject from any review step (reason required)

Status changes only happen here. Each one writes an ItemActivity row (the audit trail).
"""

from dataclasses import dataclass

from django.db import transaction
from django.utils import timezone

from .models import CalendarItem, CreativeVersion, ItemActivity

ADMIN, MANAGER, EMPLOYEE, CLIENT = "ADMIN", "MANAGER", "EMPLOYEE", "CLIENT"

# Statuses a CLIENT user may ever see.
CLIENT_VISIBLE_STATUSES = ("READY_FOR_CLIENT", "APPROVED", "PUBLISHED")

# Review steps: queue name -> status waiting in that queue.
STEP_STATUS = {"tl": "SUBMITTED", "admin": "INTERNAL_APPROVED", "client": "READY_FOR_CLIENT"}

# Actions that bulk-transition may run (approvals only, never reject or publish).
BULK_ACTIONS = ("tl_approve", "admin_approve", "client_approve")

REASON_MAX = 2000


class WorkflowError(Exception):
    def __init__(self, message, field=None, status_code=400):
        super().__init__(message)
        self.field = field
        self.status_code = status_code


@dataclass(frozen=True)
class Action:
    name: str
    from_statuses: tuple
    to_status: str
    activity: str
    message: str


ACTIONS = {
    a.name: a
    for a in (
        Action("start", ("DRAFT", "CHANGES_REQ"), "IN_PROGRESS", "START", "Started work"),
        Action("submit", ("DRAFT", "IN_PROGRESS", "CHANGES_REQ"), "SUBMITTED", "SUBMIT", "Submitted for Team Lead review"),
        Action("tl_approve", ("SUBMITTED",), "INTERNAL_APPROVED", "TL_APPROVE", "Team Lead approved, sent to Admin"),
        Action("admin_approve", ("INTERNAL_APPROVED",), "READY_FOR_CLIENT", "ADMIN_APPROVE", "Admin approved, sent to client"),
        Action("client_approve", ("READY_FOR_CLIENT",), "APPROVED", "CLIENT_APPROVE", "Client approved"),
        Action("reject", ("SUBMITTED", "INTERNAL_APPROVED", "READY_FOR_CLIENT"), "CHANGES_REQ", "REJECT", "Changes requested"),
        Action("publish", ("APPROVED",), "PUBLISHED", "PUBLISH", "Posted"),
    )
}


def _role(user):
    return getattr(user, "role", None)


def _is_team_lead(user, item):
    """The client's Team Lead. When a client has no Team Lead yet, any manager may act as one."""
    lead_id = item.calendar.client.team_lead_id
    return _role(user) == MANAGER and (lead_id is None or lead_id == user.id)


def _is_assignee(user, item):
    return item.assigned_to_id is not None and item.assigned_to_id == user.id


def _owns_client(user, item):
    return _role(user) == CLIENT and getattr(user, "client_profile_id", None) == item.calendar.client_id


def can_do(user, item, action_name):
    """True when this user may run this action on this item in its current status."""
    action = ACTIONS.get(action_name)
    if action is None or item.status not in action.from_statuses:
        return False
    role = _role(user)
    if role == ADMIN:
        return True  # admin can act at every step
    if action_name in ("start", "submit"):
        return _is_assignee(user, item) or _is_team_lead(user, item)
    if action_name == "tl_approve":
        return _is_team_lead(user, item)
    if action_name == "admin_approve":
        return False
    if action_name == "client_approve":
        return _owns_client(user, item)
    if action_name == "reject":
        if item.status == "SUBMITTED":
            return _is_team_lead(user, item)
        if item.status == "READY_FOR_CLIENT":
            return _owns_client(user, item)
        return False  # INTERNAL_APPROVED: admin only
    if action_name == "publish":
        return role == MANAGER
    return False


# Events the client should see in its thread. Everything else (internal reviews, TL rejects) stays in team chat.
CLIENT_EVENTS = ("admin_approve", "client_approve", "publish")


def _event_visibility(user, action_name):
    if action_name in CLIENT_EVENTS or (action_name == "reject" and _role(user) == CLIENT):
        return ItemActivity.VISIBILITY_CLIENT
    return ItemActivity.VISIBILITY_INTERNAL


def allowed_actions(user, item):
    return [name for name in ACTIONS if can_do(user, item, name)]


@transaction.atomic
def apply_action(user, item_id, action_name, reason="", posted_url=""):
    """Run one action. Raises WorkflowError with a readable message when it is not allowed."""
    action = ACTIONS.get(action_name)
    if action is None:
        raise WorkflowError(f"Unknown action. Use one of: {', '.join(ACTIONS)}.", field="action")
    item = (
        CalendarItem.objects.select_for_update()
        .select_related("calendar__client")
        .get(pk=item_id)
    )
    if item.status not in action.from_statuses:
        raise WorkflowError(
            f'Cannot {action_name.replace("_", " ")} an item that is {item.get_status_display()}.', field="action"
        )
    if not can_do(user, item, action_name):
        raise WorkflowError("You are not allowed to do this on this item.", status_code=403)

    reason = (reason or "").strip()
    posted_url = (posted_url or "").strip()
    if action_name == "reject" and not reason:
        raise WorkflowError("Please write what needs to change.", field="reason")
    if len(reason) > REASON_MAX:
        raise WorkflowError(f"Reason is too long (max {REASON_MAX} characters).", field="reason")
    if action_name == "submit" and not (item.media_url or item.uploaded_asset_url):
        raise WorkflowError("Add the creative link (media_url) before submitting.", field="media_url")
    if action_name == "publish":
        if not posted_url.lower().startswith(("http://", "https://")):
            raise WorkflowError("Add the posted link (http or https).", field="posted_url")
        item.posted_url = posted_url[:1000]

    item.status = action.to_status
    item.status_changed_at = timezone.now()
    if action_name == "reject" and _role(user) == CLIENT:
        item.suggestion = reason
    item.save()
    ItemActivity.objects.create(
        item=item, user=user, action=action.activity,
        comment_text=f"{action.message}: {reason}" if reason else action.message,
        visibility=_event_visibility(user, action_name),
    )
    return item


# ---------------------------------------------------------------------------
# Versions (v1, v2, v3...)
# ---------------------------------------------------------------------------

VERSION_EDITABLE_STATUSES = ("DRAFT", "IN_PROGRESS", "CHANGES_REQ")


def can_upload_version(user, item):
    if _role(user) == ADMIN:
        return True
    return _is_assignee(user, item) or _is_team_lead(user, item)


@transaction.atomic
def add_version(user, item_id, file_url, note=""):
    """Save the next version, make it the item's current creative (media_url) and log it in team chat."""
    item = CalendarItem.objects.select_for_update().select_related("calendar__client").get(pk=item_id)
    if not can_upload_version(user, item):
        raise WorkflowError("Only the assigned member, the Team Lead or an admin can upload a version.", status_code=403)
    if item.status not in VERSION_EDITABLE_STATUSES:
        raise WorkflowError(
            f"This item is {item.get_status_display()}. Request changes first to upload a new version.", field="file_url"
        )
    last = item.versions.order_by("-version_no").values_list("version_no", flat=True).first() or 0
    version = CreativeVersion.objects.create(
        item=item, version_no=last + 1, file_url=file_url, note=note, uploaded_by=user,
    )
    item.media_url = file_url
    item.save(update_fields=["media_url", "updated_at"])
    ItemActivity.objects.create(
        item=item, user=user, action="VERSION", visibility=ItemActivity.VISIBILITY_INTERNAL,
        comment_text=f"Uploaded v{version.version_no}" + (f": {note}" if note else ""), attachment_url=file_url,
    )
    return version
