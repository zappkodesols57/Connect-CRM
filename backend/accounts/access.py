"""Who may see and do what. Every view goes through these helpers so a user can never load
another team's client, and client users never see internal work (comments, chat, time, events)."""
from django.db.models import Q
from rest_framework.exceptions import NotFound
from rest_framework.permissions import BasePermission

from .models import Role

INTERNAL = {Role.ADMIN, Role.MANAGER, Role.EMPLOYEE}
STAFF = {Role.ADMIN, Role.MANAGER}


def profile_of(user):
    return getattr(user, "profile", None) if user and user.is_authenticated else None


def role_of(user):
    p = profile_of(user)
    return p.role if p else None


def is_internal(user):
    return role_of(user) in INTERNAL


def is_staff_role(user):
    return role_of(user) in STAFF


def is_first_approver(user):
    """Employee with the "First approver" checkbox ticked."""
    p = profile_of(user)
    return bool(p and p.first_approver)


def is_designer(user):
    """Graphic designers and video editors: they read the brief and caption, they don't write them."""
    p = profile_of(user)
    name = p.designation.name.lower() if p and p.designation else ""
    return "design" in name or "video" in name


def can_create_tasks(user, client=None):
    """Admin, Manager, or a First approver linked to that client."""
    if is_staff_role(user):
        return True
    if is_first_approver(user):
        return client is None or client.members.filter(pk=user.pk).exists() or client.team_lead_id == user.pk
    return False


def visible_clients(user):
    from clients.models import Client
    role = role_of(user)
    if role in STAFF:
        return Client.objects.all()
    if role == Role.EMPLOYEE:
        return Client.objects.filter(Q(members=user) | Q(team_lead=user)).distinct()
    if role == Role.CLIENT:
        return Client.objects.filter(pk=user.profile.client_id)
    return Client.objects.none()


CLIENT_VISIBLE_STAGES = ("client_approval", "posted")


def visible_tasks(user):
    from tasks.models import Task
    role = role_of(user)
    qs = Task.objects.select_related("client", "created_by")
    if role in STAFF:
        return qs
    if role == Role.EMPLOYEE:
        return qs.filter(Q(client__members=user) | Q(client__team_lead=user) | Q(assignees=user)).distinct()
    if role == Role.CLIENT:
        return qs.filter(client_id=user.profile.client_id, stage__in=CLIENT_VISIBLE_STAGES)
    return qs.none()


class IsInternal(BasePermission):
    """Internal-only endpoints answer 404 to client users (they must not learn the endpoint exists)."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if not is_internal(request.user):
            raise NotFound()
        return True


class IsStaffRole(BasePermission):
    message = "Only Admin or Manager can do this."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and is_staff_role(request.user))


class IsAdminRole(BasePermission):
    message = "Only Admin can do this."

    def has_permission(self, request, view):
        return role_of(request.user) == Role.ADMIN


class IsClientRole(BasePermission):
    def has_permission(self, request, view):
        if role_of(request.user) != Role.CLIENT:
            raise NotFound()
        return True
