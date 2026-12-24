"""Users: 4 roles (admin, manager, employee, client).

Every user gets the same interface; what they can DO on a task depends on their permissions.
An employee becomes a "First approver" with one checkbox (Profile.is_first_approver): they can create /
assign tasks, approve or reject (with a reason / suggested changes) submitted work, and send approved
work on to the Manager → Admin → Client. Designation (Designer, Video Editor…) is only a job title.
"""
from django.conf import settings
from django.db import models


class Role(models.TextChoices):
    ADMIN = "admin", "Admin"
    MANAGER = "manager", "Manager"
    EMPLOYEE = "employee", "Employee"
    CLIENT = "client", "Client"


class Team(models.Model):
    name = models.CharField(max_length=60, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Designation(models.Model):
    name = models.CharField(max_length=60, unique=True)
    team = models.ForeignKey(Team, null=True, blank=True, on_delete=models.SET_NULL, related_name="designations",
                             help_text="People with this designation normally join this team")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Profile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.EMPLOYEE, db_index=True)
    designation = models.ForeignKey(Designation, null=True, blank=True, on_delete=models.SET_NULL, related_name="profiles",
                                    help_text="Employees only")
    team = models.ForeignKey(Team, null=True, blank=True, on_delete=models.SET_NULL, related_name="members")
    client = models.ForeignKey("clients.Client", null=True, blank=True, on_delete=models.CASCADE, related_name="portal_users",
                               help_text="Client users only: the brand they belong to")
    is_first_approver = models.BooleanField(
        default=False, help_text="Employees: may assign tasks and give the First approval (approve / reject submitted work)")
    is_second_approver = models.BooleanField(default=False)
    is_third_approver = models.BooleanField(default=False)
    can_onboard_client = models.BooleanField(default=False)
    can_add_calendar_history = models.BooleanField(default=False)
    color = models.CharField(max_length=9, default="#3E4784")
    phone = models.CharField(max_length=20, blank=True)
    snow_enabled = models.BooleanField(default=True)
    winter_popup_seen = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.user} ({self.role})"

    @property
    def first_approver(self) -> bool:
        return self.role == Role.EMPLOYEE and self.is_first_approver

    @property
    def role_label(self) -> str:
        if self.role == Role.EMPLOYEE:
            return self.designation.name if self.designation else "Employee"
        if self.role == Role.CLIENT and self.client:
            return f"Client · {self.client.name}"
        return self.get_role_display()


def display_name(user) -> str:
    return (user.get_full_name() or user.username) if user else "System"


def initials(name: str) -> str:
    return "".join(w[0] for w in name.split()[:2]).upper() or "?"
