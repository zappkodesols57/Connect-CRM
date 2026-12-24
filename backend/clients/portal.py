"""The login a client uses to open the client portal. Created and changed by an Admin from the client form."""
import re

from django.contrib.auth import get_user_model
from rest_framework.exceptions import PermissionDenied, ValidationError

from accounts.access import role_of
from accounts.models import Role
from accounts.views import clean_email, clean_password

User = get_user_model()


def portal_logins(client):
    """Logins of this client, switched-on ones first. The client form edits the first one."""
    return client.portal_users.select_related("user").filter(role=Role.CLIENT).order_by("-user__is_active", "pk")


def _username(client):
    """People sign in with the email; the username only has to be unique. Example: kohinoor-client4"""
    base = f"{re.sub(r'[^a-z0-9]+', '-', client.name.lower()).strip('-')[:60] or 'portal'}-client{client.pk}"
    name, n = base, 1
    while User.objects.filter(username__iexact=name).exists():
        n += 1
        name = f"{base}-{n}"
    return name


def save_portal_login(client, data, actor):
    """data = {"email", "password", "active"}. Creates the login, or updates the existing one. An empty email keeps the saved one.
    "active" switches an existing login off or on: switched off, the client is signed out and can't sign in."""
    if role_of(actor) != Role.ADMIN:
        raise PermissionDenied("Only Admin can add or change a client login.")
    if not isinstance(data, dict):
        raise ValidationError({"portalLogin": "Send an email and a password."})
    email, password = str(data.get("email") or "").strip(), str(data.get("password") or "")
    profile = portal_logins(client).first()
    if profile:
        user = profile.user
        was_active = user.is_active
        user.is_active = bool(data.get("active", was_active))
        if email:
            user.email = clean_email(email, user)
            if password:  # empty = keep the current password
                user.set_password(clean_password(password, user))
        if user.is_active and not was_active and User.objects.filter(email__iexact=user.email, is_active=True).exclude(pk=user.pk).exists():
            raise ValidationError({"email": "Another active user already has this email. Change it before switching the login on."})
        user.save(update_fields=["email", "password", "is_active"])
        if not user.is_active:  # "off" means nobody can sign in for this client, also when it has more than one login
            User.objects.filter(profile__client=client, profile__role=Role.CLIENT).update(is_active=False)
        return
    if not email:
        return
    email = clean_email(email)
    username, name = _username(client), client.name[:150]
    password = clean_password(password, User(username=username, email=email, first_name=name))
    user = User.objects.create_user(username=username, email=email, password=password, first_name=name)
    user.profile.role, user.profile.client = Role.CLIENT, client
    user.profile.save()
