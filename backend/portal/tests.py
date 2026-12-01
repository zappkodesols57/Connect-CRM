from datetime import date
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase
from django.urls import reverse

from .models import CalendarComment, CalendarEntry, ClientBrandProfile

User = get_user_model()


class PortalWorkflowTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(username="admin_user", email="admin@example.com", password="pass12345")
        self.manager = User.objects.create_user(username="manager_user", email="mgr@example.com", password="pass12345")
        mgr_group, _ = Group.objects.get_or_create(name="Manager")
        self.manager.groups.add(mgr_group)
        self.member = User.objects.create_user(username="member_user", email="mem@example.com", password="pass12345")

        self.client_profile = ClientBrandProfile.objects.create(
            name="Acme Corp",
            moto="Quality First",
            cta="Shop Now",
            max_revision_limit=3,
            created_by=self.admin,
        )

    def test_revision_limit_flag(self):
        entry = CalendarEntry.objects.create(
            client=self.client_profile,
            title="Diwali Reel",
            content_type="reel",
            scheduled_date=date(2026, 12, 5),
            revision_count=4,
            created_by=self.manager,
        )
        self.assertTrue(entry.is_revision_exceeded)

    def test_manager_can_create_calendar_and_member_can_comment(self):
        self.client.force_login(self.manager)
        resp = self.client.post(
            reverse("portal:calendar_create"),
            {
                "client": self.client_profile.pk,
                "title": "New Year Post",
                "content_type": "post",
                "scheduled_date": "2026-12-20",
                "status": "draft",
                "revision_count": 0,
            },
        )
        self.assertEqual(resp.status_code, 302)
        entry = CalendarEntry.objects.get(title="New Year Post")

        self.client.force_login(self.member)
        # Member cannot create calendar
        resp_forbidden = self.client.get(reverse("portal:calendar_create"))
        self.assertEqual(resp_forbidden.status_code, 302)

        # Member can post a query/suggestion
        resp_comment = self.client.post(
            reverse("portal:calendar_detail", args=[entry.pk]),
            {"comment_type": "query", "message": "Should we use the blue logo?"},
        )
        self.assertEqual(resp_comment.status_code, 302)
        self.assertEqual(CalendarComment.objects.filter(calendar_entry=entry).count(), 1)
