from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import Profile, Role


def make_user(username, role, first_approver=False):
    u = User.objects.create_user(username=username, email=f"{username}@test.local", password="pw")
    p = u.profile
    p.role = role
    p.is_first_approver = first_approver
    p.save()
    return u


class ClientOnboardingTests(TestCase):
    def setUp(self):
        self.admin = make_user("admin", Role.ADMIN)
        self.manager = make_user("mgr", Role.MANAGER)
        self.lead = make_user("lead", Role.EMPLOYEE, first_approver=True)
        self.emp = make_user("emp", Role.EMPLOYEE)
        self.api = APIClient()

    def test_create_full_client_and_generate_calendar(self):
        self.api.force_authenticate(self.manager)
        res = self.api.post("/api/clients/", {
            "name": "Acme Co",
            "website": "acme.in",
            "handles": {"ig": "https://instagram.com/acme", "tiktok": "https://tiktok.com/@acme"},
            "postingDays": ["fri", "mon", "wed"],
            "postingTime": "18:30",
            "teamLeadId": self.lead.pk,
            "approvingManagerId": self.manager.pk,
            "deliverables": [
                {"platform": "ig", "contentType": "post", "perMonth": 8},
                {"platform": "ig", "contentType": "reel", "perMonth": 4},
                {"platform": "fb", "contentType": "post", "perMonth": 2},
            ],
        }, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        data = res.data
        self.assertEqual(data["website"], "https://acme.in")
        self.assertEqual(data["handles"], {"ig": "https://instagram.com/acme"})
        self.assertEqual(data["platforms"], ["ig", "fb"])
        self.assertEqual(data["postingDays"], ["mon", "wed", "fri"])
        self.assertEqual(data["postingTime"], "18:30")
        self.assertIn(self.lead.pk, [m["id"] for m in data["members"]])
        cid = data["id"]

        # Logo upload: PNG ok, SVG refused
        png = SimpleUploadedFile("logo.png", b"\x89PNG\r\n\x1a\n" + b"0" * 32, content_type="image/png")
        r_logo = self.api.post(f"/api/clients/{cid}/logo/", {"file": png}, format="multipart")
        self.assertEqual(r_logo.status_code, 200)
        self.assertTrue(r_logo.data["logoUrl"])

        svg = SimpleUploadedFile("logo.svg", b"<svg></svg>", content_type="image/svg+xml")
        r_svg = self.api.post(f"/api/clients/{cid}/logo/", {"file": svg}, format="multipart")
        self.assertEqual(r_svg.status_code, 400)

        # Brand file upload & download
        pdf = SimpleUploadedFile("guide.pdf", b"%PDF-1.4\n", content_type="application/pdf")
        r_file = self.api.post(f"/api/clients/{cid}/files/", {"file": pdf}, format="multipart")
        self.assertEqual(r_file.status_code, 201)
        r_dl = self.api.get(r_file.data["url"])
        self.assertEqual(r_dl.status_code, 200)

        # Client portal login (Admin only)
        self.api.force_authenticate(self.admin)
        r_portal = self.api.post("/api/users/", {
            "role": "client", "clientId": cid, "name": "Acme Client",
            "email": "client@acme.in", "username": "acmeclient", "password": "Password@1",
        }, format="json")
        self.assertEqual(r_portal.status_code, 201)
        r_get = self.api.get(f"/api/clients/{cid}/")
        self.assertEqual(len(r_get.data["portalUsers"]), 1)

        # Generate December calendar
        r_gen = self.api.post(f"/api/clients/{cid}/generate-calendar/", {"month": "2026-12"}, format="json")
        self.assertEqual(r_gen.status_code, 201)
        self.assertEqual(r_gen.data["count"], 14)
        self.assertEqual(r_gen.data["import"]["source"], "generated")

        # Second generate without replace -> 400; with replace -> 201 (still 14)
        r_gen2 = self.api.post(f"/api/clients/{cid}/generate-calendar/", {"month": "2026-12"}, format="json")
        self.assertEqual(r_gen2.status_code, 400)
        r_gen3 = self.api.post(f"/api/clients/{cid}/generate-calendar/", {"month": "2026-12", "replace": True}, format="json")
        self.assertEqual(r_gen3.status_code, 201)
        self.assertEqual(r_gen3.data["count"], 14)

        # Overview quotas
        r_ov = self.api.get(f"/api/clients/{cid}/overview/?month=2026-12")
        self.assertEqual(r_ov.status_code, 200)
        self.assertIn({"platform": "ig", "contentType": "reel", "perMonth": 4, "planned": 4}, r_ov.data["quotas"])

    def test_validation_and_permissions(self):
        self.api.force_authenticate(self.emp)
        r_emp = self.api.post("/api/clients/", {"name": "Blocked"}, format="json")
        self.assertEqual(r_emp.status_code, 403)

        self.api.force_authenticate(self.admin)
        self.assertEqual(self.api.post("/api/clients/", {
            "name": "Bad Dates", "contractStart": "2026-05-10", "contractEnd": "2026-05-01"
        }, format="json").status_code, 400)
        self.assertEqual(self.api.post("/api/clients/", {
            "name": "Bad Color", "brandColors": ["red"]
        }, format="json").status_code, 400)
        self.assertEqual(self.api.post("/api/clients/", {
            "name": "Bad Handle", "handles": {"ig": "javascript:alert(1)"}
        }, format="json").status_code, 400)

        self.assertEqual(self.api.post("/api/clients/", {"name": "Unique Co"}, format="json").status_code, 201)
        self.assertEqual(self.api.post("/api/clients/", {"name": "unique co"}, format="json").status_code, 400)

    def test_discontinue_and_reactivate_client(self):
        self.api.force_authenticate(self.manager)
        r = self.api.post("/api/clients/", {
            "name": "Pause Co",
            "deliverables": [{"platform": "ig", "contentType": "post", "perMonth": 2}],
        }, format="json")
        self.assertEqual(r.status_code, 201)
        cid = r.data["id"]

        # Create portal user for this client
        self.api.force_authenticate(self.admin)
        self.assertEqual(self.api.post("/api/users/", {
            "role": "client", "clientId": cid, "name": "Pause Client",
            "email": "p@pause.in", "username": "pauseclient", "password": "Password@1",
        }, format="json").status_code, 201)

        # Discontinue client
        self.api.force_authenticate(self.manager)
        r_disc = self.api.patch(f"/api/clients/{cid}/", {"isActive": False}, format="json")
        self.assertEqual(r_disc.status_code, 200)
        self.assertFalse(r_disc.data["isActive"])

        # Excluded from active list, included in ?active=0
        self.assertNotIn(cid, [c["id"] for c in self.api.get("/api/clients/").data])
        self.assertIn(cid, [c["id"] for c in self.api.get("/api/clients/?active=0").data])

        # Calendar generation blocked while discontinued
        self.assertEqual(self.api.post(f"/api/clients/{cid}/generate-calendar/", {"month": "2027-02"}, format="json").status_code, 400)

        # Portal user login blocked while discontinued
        anon = APIClient()
        self.assertEqual(anon.post("/api/auth/login/", {"username": "pauseclient", "password": "Password@1"}, format="json").status_code, 400)

        # Reactivate client
        r_react = self.api.patch(f"/api/clients/{cid}/", {"isActive": True}, format="json")
        self.assertEqual(r_react.status_code, 200)
        self.assertTrue(r_react.data["isActive"])
        self.assertIn(cid, [c["id"] for c in self.api.get("/api/clients/").data])
        self.assertEqual(self.api.post(f"/api/clients/{cid}/generate-calendar/", {"month": "2027-02"}, format="json").status_code, 201)
