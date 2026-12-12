from django.db import models
from django.contrib.auth.models import AbstractUser


class CustomUser(AbstractUser):
    ROLE_ADMIN = 'ADMIN'
    ROLE_MANAGER = 'MANAGER'
    ROLE_EMPLOYEE = 'EMPLOYEE'
    ROLE_CLIENT = 'CLIENT'
    ROLE_CHOICES = [
        (ROLE_ADMIN, 'Admin'),
        (ROLE_MANAGER, 'Manager'),
        (ROLE_EMPLOYEE, 'Employee'),
        (ROLE_CLIENT, 'Client'),
    ]
    TEAM_ROLES = (ROLE_ADMIN, ROLE_MANAGER, ROLE_EMPLOYEE)

    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default=ROLE_EMPLOYEE)
    mobile_number = models.CharField(max_length=20, blank=True)
    avatar_color = models.CharField(max_length=50, default="#1D4ED8")

    # For employees
    team_group = models.CharField(max_length=100, default="Social Media Team", blank=True)
    designation = models.CharField(max_length=100, blank=True)
    can_assign_tasks = models.BooleanField(default=False, help_text="Manager may delegate tasks to teammates")

    # For clients
    client_profile = models.ForeignKey('clients.Client', on_delete=models.SET_NULL, null=True, blank=True, related_name='users')

    @property
    def is_admin_role(self):
        return self.role == self.ROLE_ADMIN

    @property
    def is_team_member(self):
        return self.role in self.TEAM_ROLES

    @property
    def is_client_role(self):
        return self.role == self.ROLE_CLIENT

    def __str__(self):
        return f"{self.first_name} {self.last_name} ({self.role})"
