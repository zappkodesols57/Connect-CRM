"""Small JSON shapes shared by all apps."""
from .models import display_name, initials


def user_brief(u):
    if not u:
        return None
    p = getattr(u, "profile", None)
    name = display_name(u)
    return {
        "id": u.pk, "name": name, "initials": initials(name), "color": p.color if p else "#3E4784",
        "role": p.role if p else None,
        "designation": p.designation.name if p and p.designation else None,
    }


def me_payload(u):
    p = u.profile
    data = user_brief(u)
    data.update({
        "username": u.username, "email": u.email,
        "roleLabel": p.role_label,
        "isFirstApprover": p.first_approver,
        "canOnboardClient": p.can_onboard_client,
        "canAddCalendarHistory": p.can_add_calendar_history,
        "clientId": p.client_id,
        "clientName": p.client.name if p.client else None,
        "snowEnabled": p.snow_enabled,
        "winterPopupSeen": p.winter_popup_seen,
    })
    return data
