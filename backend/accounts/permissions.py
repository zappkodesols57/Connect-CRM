"""Role-based access rules shared by every API.

Roles: ADMIN > MANAGER > EMPLOYEE (agency team) and CLIENT (external, sees only its own client).
"""

from rest_framework.permissions import SAFE_METHODS, BasePermission


def _role(request):
    user = request.user
    return getattr(user, "role", None) if user and user.is_authenticated else None


def is_admin(request):
    return _role(request) == "ADMIN"


def is_manager_or_admin(request):
    return _role(request) in ("ADMIN", "MANAGER")


def is_team(request):
    return _role(request) in ("ADMIN", "MANAGER", "EMPLOYEE")


def is_client(request):
    return _role(request) == "CLIENT"


class IsTeamMember(BasePermission):
    """Agency staff only (admin, manager, employee). Clients are refused."""

    message = "Only agency team members can access this."

    def has_permission(self, request, view):
        return is_team(request)


class IsAdminOrReadOnly(BasePermission):
    """Any logged-in user may read; only ADMIN may create, change or delete."""

    message = "Only an admin can change this."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return request.method in SAFE_METHODS or is_admin(request)


class IsManagerOrReadOnly(BasePermission):
    """Any logged-in user may read; ADMIN or MANAGER may write."""

    message = "Only an admin or manager can change this."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return request.method in SAFE_METHODS or is_manager_or_admin(request)


class IsAdminRole(BasePermission):
    message = "Only an admin can do this."

    def has_permission(self, request, view):
        return is_admin(request)


class ClientScopedQuerysetMixin:
    """Limits a CLIENT user to rows of its own client.

    Set `client_lookup` to the ORM path from the model to the client id,
    e.g. "id" for Client, "client_id" for SocialAccount, "account__client_id" for metrics.
    """

    client_lookup = "client_id"

    def scope_to_client(self, queryset):
        request = self.request
        if is_client(request):
            client_id = getattr(request.user, "client_profile_id", None)
            if not client_id:
                return queryset.none()
            return queryset.filter(**{self.client_lookup: client_id})
        return queryset
