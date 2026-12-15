"""Acceptance tests for the task pipeline, permissions and client isolation (spec section 13)."""
from datetime import datetime, timedelta

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Designation, Role
from clients.models import Client
from tasks.models import Task

User = get_user_model()


def mk(username, role, designation=None, client=None, first_approver=False):
    u = User.objects.create_user(username=username, password="pw-Connect-123", first_name=username.title())
    p = u.profile
    p.role, p.client = role, client
    p.designation = Designation.objects.get(name=designation) if designation else None
    p.is_first_approver = first_approver
    p.save()
    return u


class WorkflowTests(TestCase):
    def setUp(self):
        self.nelson = Client.objects.create(name="Nelson")
        self.admin = mk("manish", Role.ADMIN)
        self.manager = mk("priya", Role.MANAGER)
        self.head = mk("riya", Role.EMPLOYEE, "Graphic Designer", first_approver=True)
        self.head2 = mk("dev", Role.EMPLOYEE, "Video Editor", first_approver=True)
        self.neha = mk("neha", Role.EMPLOYEE, "Video Editor")
        self.aman = mk("aman", Role.EMPLOYEE, "Graphic Designer")
        self.client_user = mk("ananya", Role.CLIENT, client=self.nelson)
        self.nelson.members.set([self.head, self.head2, self.neha, self.aman])
        self.post = timezone.make_aware(datetime(2026, 12, 14, 19, 0))

    def api(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def act(self, user, task_id, action, **data):
        return self.api(user).post(f"/api/tasks/{task_id}/transition/", {"action": action, **data}, format="json")

    def create(self):
        r = self.api(self.head).post("/api/tasks/", {"clientId": self.nelson.pk, "title": "BP check-up reel",
                                                    "platform": "ig", "contentType": "reel", "postAt": self.post.isoformat()}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data["id"]

    def submit(self, user, tid):
        up = self.api(user).post(f"/api/tasks/{tid}/media/", {"file": SimpleUploadedFile("v.png", b"\x89PNG....", "image/png"), "purpose": "deliverable"})
        self.assertEqual(up.status_code, 201, up.data)
        return self.act(user, tid, "submit", mediaIds=[up.data["id"]], note="v ready")

    def test_full_pipeline_with_rejections(self):
        tid = self.create()
        # 1. due must be before post
        r = self.act(self.head, tid, "assign", assignees=[self.neha.pk], dueAt=(self.post + timedelta(hours=1)).isoformat())
        self.assertEqual(r.status_code, 400)
        self.assertIn("before the post date", r.data["detail"])
        r = self.act(self.head, tid, "assign", assignees=[self.neha.pk], dueAt=(self.post - timedelta(days=2)).isoformat())
        self.assertEqual(r.data["stage"], "assigned")
        # 2. only Neha sees it in My tasks
        self.assertEqual([t["id"] for t in self.api(self.neha).get("/api/queues/my-tasks/").data], [tid])
        self.assertEqual(self.api(self.aman).get("/api/queues/my-tasks/").data, [])
        # 3. start → submit → first approval; timeline has every stage
        self.assertEqual(self.act(self.neha, tid, "start").data["stage"], "working")
        self.assertEqual(self.submit(self.neha, tid).data["stage"], "approval_1")
        stages = [e["toStage"] for e in self.api(self.head).get(f"/api/tasks/{tid}/events/").data]
        self.assertEqual(stages, ["created", "assigned", "working", "done", "approval_1"])
        self.assertIn(tid, [t["id"] for t in self.api(self.head).get("/api/queues/approval-1/").data])
        # 4. reject needs a reason; then round 2 and re-assign to Neha + Aman
        self.assertEqual(self.act(self.head, tid, "reject").status_code, 400)
        r = self.act(self.head, tid, "reject", note="Logo too small")
        self.assertEqual((r.data["stage"], r.data["round"]), ("changes_requested", 2))
        self.assertEqual(r.data["deliverables"][0]["result"], "rejected")
        r = self.act(self.head, tid, "reassign", assignees=[self.neha.pk, self.aman.pk])
        self.assertEqual(r.data["stage"], "assigned")
        self.assertEqual(len(self.api(self.aman).get("/api/queues/my-tasks/").data), 1)
        # 5. v2 → 1st → 2nd (manager only) → 3rd (admin only) → client
        self.act(self.neha, tid, "start")
        self.submit(self.neha, tid)
        self.assertEqual(self.act(self.head, tid, "approve").data["stage"], "approval_2")
        self.assertEqual(self.act(self.head, tid, "approve").status_code, 403)  # First approver can't do 2nd
        self.assertEqual(self.act(self.manager, tid, "approve").data["stage"], "approval_3")
        self.assertEqual(self.act(self.manager, tid, "send_to_client").status_code, 403)  # only Admin sends
        self.assertEqual(self.act(self.admin, tid, "send_to_client").data["stage"], "client_approval")
        self.assertEqual([t["id"] for t in self.api(self.client_user).get("/api/portal/review/").data], [tid])
        # 6. client requests changes → round 3, feedback visible
        r = self.api(self.client_user).post(f"/api/portal/review/{tid}/changes/", {"note": "Use the new photo"})
        self.assertEqual((r.data["stage"], r.data["round"]), ("changes_requested", 3))
        self.assertEqual(self.api(self.client_user).get(f"/api/tasks/{tid}/").status_code, 404)  # back with the team
        # loop again to the client and approve
        self.act(self.head, tid, "reassign", assignees=[self.neha.pk])
        self.act(self.neha, tid, "start")
        self.submit(self.neha, tid)
        self.act(self.head2, tid, "approve")
        self.act(self.manager, tid, "approve")
        self.act(self.admin, tid, "send_to_client")
        r = self.api(self.client_user).post(f"/api/portal/review/{tid}/approve/", {})
        self.assertTrue(r.data["clientApproved"])
        # 7. mark posted needs a valid URL
        self.assertEqual(self.act(self.manager, tid, "mark_posted", postedUrl="javascript:alert(1)").status_code, 400)
        self.assertEqual(self.act(self.manager, tid, "mark_posted", postedUrl="https://instagram.com/p/x").data["stage"], "posted")

    def test_client_isolation(self):
        tid = self.create()
        c = self.api(self.client_user)
        for url in (f"/api/tasks/{tid}/", f"/api/tasks/{tid}/comments/", f"/api/tasks/{tid}/events/", f"/api/tasks/{tid}/time/",
                    "/api/chat/channels/", "/api/clients/", "/api/users/"):
            self.assertEqual(c.get(url).status_code, 404, url)
        # portal payload has no internal data
        self.act(self.head, tid, "assign", assignees=[self.neha.pk], dueAt=(self.post - timedelta(days=1)).isoformat())
        self.act(self.neha, tid, "start")
        self.submit(self.neha, tid)
        self.api(self.neha).post(f"/api/tasks/{tid}/comments/", {"body": "internal note"}, format="json")
        self.act(self.head2, tid, "approve")
        self.act(self.manager, tid, "approve")
        self.act(self.admin, tid, "send_to_client")
        data = c.get("/api/portal/review/").data[0]
        for key in ("assignees",):
            self.assertEqual(data[key], [])
        for key in ("commentCount", "trackedMinutes", "createdBy", "links", "media"):
            self.assertNotIn(key, data)
        self.assertNotIn("note", data["deliverables"][0])

    def test_permissions(self):
        tid = self.create()
        # designer can't assign or create
        self.assertEqual(self.act(self.aman, tid, "assign", assignees=[self.neha.pk], dueAt=(self.post - timedelta(days=1)).isoformat()).status_code, 403)
        r = self.api(self.neha).post("/api/tasks/", {"clientId": self.nelson.pk, "title": "x x x", "postAt": self.post.isoformat()}, format="json")
        self.assertEqual(r.status_code, 403)
        # a First approver can't first-approve work they submitted themselves
        self.act(self.admin, tid, "assign", assignees=[self.head.pk], dueAt=(self.post - timedelta(days=1)).isoformat())
        self.act(self.head, tid, "start")
        self.submit(self.head, tid)
        self.assertNotIn("approve", self.api(self.head).get(f"/api/tasks/{tid}/").data["allowedActions"])
        self.assertIn("approve", self.api(self.head2).get(f"/api/tasks/{tid}/").data["allowedActions"])
        # Admin ticks "First approver" for Aman → he gets approve / reject on submitted work
        self.assertEqual(self.api(self.aman).get(f"/api/tasks/{tid}/").data["allowedActions"], [])
        r = self.api(self.admin).patch(f"/api/users/{self.aman.pk}/", {"isFirstApprover": True}, format="json")
        self.assertTrue(r.data["isFirstApprover"])
        self.aman = User.objects.get(pk=self.aman.pk)  # fresh profile, like a new request
        self.assertEqual(self.api(self.aman).get(f"/api/tasks/{tid}/").data["allowedActions"], ["approve", "reject"])
        # the checkbox only applies to employees
        r = self.api(self.admin).patch(f"/api/users/{self.manager.pk}/", {"isFirstApprover": True}, format="json")
        self.assertFalse(r.data["isFirstApprover"])
        # same queue list for everyone; only the buttons differ
        q = self.api(self.neha).get("/api/queues/approval-1/").data
        self.assertEqual([(t["id"], t["allowedActions"]) for t in q], [(tid, [])])
        # two approvers at once: the second gets 409 "Already moved"
        self.assertEqual(self.act(self.head2, tid, "approve", expectedStage="approval_1").status_code, 200)
        r = self.act(self.manager, tid, "approve", expectedStage="approval_1")
        self.assertEqual(r.status_code, 409)
        self.assertIn("Already moved", r.data["detail"])

    def test_due_before_post_on_edit(self):
        tid = self.create()
        r = self.api(self.head).patch(f"/api/tasks/{tid}/", {"dueAt": (self.post + timedelta(minutes=5)).isoformat()}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Task.objects.get(pk=tid).due_at, None)
