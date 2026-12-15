from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Client

URL = "/api/crm/clients/"


def payload(**overrides):
    data = {
        "name": "  Test Brand  ",
        "slug": "test-brand",
        "code": "TB",
        "industry": "Retail",
        "primary_color": "#0e7490",
        "secondary_color": "#F59E0B",
        "color_palette": "#ffffff, #0F172A",
        "moto": " Quality first ",
        "cta": "Shop now",
        "brand_values": "Trust",
        "guidelines": "Logo bottom-right",
        "target_creatives": 10,
        "target_reels": 5,
        "target_stories": 20,
    }
    data.update(overrides)
    return data


class ClientOnboardingApiTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        admin = get_user_model().objects.create_user(username="boss", password="x", role="ADMIN")
        self.api.force_authenticate(admin)

    def test_create_client_saves_brand_hub(self):
        res = self.api.post(URL, payload(), format="json")
        self.assertEqual(res.status_code, 201, res.content)
        client = Client.objects.get(slug="test-brand")
        self.assertEqual(client.name, "Test Brand")  # stripped
        self.assertEqual(client.moto, "Quality first")  # stripped
        self.assertEqual(client.primary_color, "#0E7490")  # uppercased
        self.assertEqual(client.color_palette, "#FFFFFF, #0F172A")
        self.assertEqual(client.cta, "Shop now")
        self.assertEqual(client.guidelines, "Logo bottom-right")

    def test_brand_fields_are_optional(self):
        res = self.api.post(
            URL, {"name": "Minimal", "slug": "minimal", "primary_color": "#123456"}, format="json"
        )
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["secondary_color"], "")
        self.assertEqual(res.json()["color_palette"], "")

    def test_invalid_primary_color_rejected(self):
        res = self.api.post(URL, payload(primary_color="blue"), format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("primary_color", res.json())
        self.assertFalse(Client.objects.exists())

    def test_invalid_palette_color_rejected(self):
        res = self.api.post(URL, payload(color_palette="#fff, notacolor"), format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("color_palette", res.json())

    def test_duplicate_slug_rejected(self):
        self.api.post(URL, payload(), format="json")
        res = self.api.post(URL, payload(), format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("slug", res.json())

    def test_list_returns_brand_fields(self):
        self.api.post(URL, payload(), format="json")
        res = self.api.get(URL)
        self.assertEqual(res.status_code, 200)
        row = res.json()[0]
        for field in ("moto", "cta", "brand_values", "guidelines", "logo_url", "website_url"):
            self.assertIn(field, row)


ONBOARD_URL = "/api/crm/clients/onboard/"


def onboard_url(client_id):
    return f"/api/crm/clients/{client_id}/onboard/"


class ClientOnboardApiTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.User = User
        self.admin = User.objects.create_user(username="boss", password="x", role="ADMIN")
        self.lead = User.objects.create_user(username="lead", password="x", role="MANAGER", first_name="Shreya")
        self.other_lead = User.objects.create_user(username="lead2", password="x", role="MANAGER")
        self.emp = User.objects.create_user(username="emp", password="x", role="EMPLOYEE", first_name="Prachi")
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def body(self, **overrides):
        data = {
            "name": "  Prerna International School ",
            "industry": "Education",
            "primary_color": "#7a2e0e",
            "about": " School in Nagpur ",
            "contact_phone": "9876543210",
            "contract_start": "2026-12-01",
            "contract_end": "2027-11-30",
            "tone_of_voice": ["Warm", " Local ", "Warm"],
            "posting_days": ["sat", "MON", "wed"],
            "posting_time": "18:30",
            "deliverables": [
                {"platform": "INSTAGRAM", "format": "POST", "count_per_month": 20},
                {"platform": "INSTAGRAM", "format": "REEL", "count_per_month": 10},
                {"platform": "INSTAGRAM", "format": "STORY", "count_per_month": 30},
                {"platform": "YOUTUBE", "format": "SHORT", "count_per_month": 2},
            ],
            "team_lead": self.lead.id,
            "team_members": [self.emp.id],
            "client_login": {"username": "prerna", "password": "Client@2026x"},
        }
        data.update(overrides)
        return data

    def test_onboard_saves_everything(self):
        res = self.api.post(ONBOARD_URL, self.body(), format="json")
        self.assertEqual(res.status_code, 201, res.content)
        data = res.json()
        self.assertEqual(data["name"], "Prerna International School")
        self.assertEqual(data["slug"], "prerna-international-school")
        self.assertEqual(data["about"], "School in Nagpur")
        self.assertEqual(data["tone_of_voice"], ["Warm", "Local"])
        self.assertEqual(data["posting_days"], ["MON", "WED", "SAT"])
        self.assertEqual(data["posting_time"], "18:30")
        self.assertEqual(data["team_lead"]["id"], self.lead.id)
        self.assertEqual([m["id"] for m in data["team_members"]], [self.emp.id])
        self.assertEqual(data["client_login"]["username"], "prerna")
        self.assertEqual(data["deliverables_total"], 62)
        client = Client.objects.get(pk=data["id"])
        self.assertEqual(client.deliverables.count(), 4)
        # old quota fields follow the deliverables
        self.assertEqual((client.target_creatives, client.target_reels, client.target_stories), (20, 12, 30))
        login = self.User.objects.get(username="prerna")
        self.assertEqual(login.role, "CLIENT")
        self.assertEqual(login.client_profile_id, client.id)
        self.assertTrue(login.check_password("Client@2026x"))

    def test_slug_is_made_unique(self):
        first = self.body()
        first.pop("client_login")
        self.api.post(ONBOARD_URL, first, format="json")
        body = self.body()
        body.pop("client_login")
        res = self.api.post(ONBOARD_URL, body, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["slug"], "prerna-international-school-2")

    def test_validation_errors(self):
        res = self.api.post(
            ONBOARD_URL,
            self.body(
                name="",
                contact_phone="12ab",
                posting_days=["MON", "FUNDAY"],
                contract_end="2026-01-01",
                team_lead=self.emp.id,
                deliverables=[
                    {"platform": "INSTAGRAM", "format": "REEL", "count_per_month": 1},
                    {"platform": "INSTAGRAM", "format": "REEL", "count_per_month": 2},
                ],
                client_login={"username": "boss", "password": "short"},
            ),
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        errors = res.json()
        for field in ("name", "contact_phone", "posting_days", "team_lead", "deliverables", "client_login"):
            self.assertIn(field, errors)
        self.assertFalse(Client.objects.exists())

    def test_contract_end_before_start(self):
        res = self.api.post(ONBOARD_URL, self.body(contract_end="2026-11-01"), format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("contract_end", res.json())

    def test_bad_platform_rejected(self):
        res = self.api.post(
            ONBOARD_URL,
            self.body(deliverables=[{"platform": "TIKTOK", "format": "REEL", "count_per_month": 1}]),
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("deliverables", res.json())

    def test_patch_replaces_deliverables_and_team(self):
        cid = self.api.post(ONBOARD_URL, self.body(), format="json").json()["id"]
        res = self.api.patch(
            onboard_url(cid),
            {"deliverables": [{"platform": "FACEBOOK", "format": "POST", "count_per_month": 4}], "team_members": []},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["deliverables"], [{"platform": "FACEBOOK", "format": "POST", "count_per_month": 4}])
        self.assertEqual(res.json()["team_members"], [])
        self.assertEqual(Client.objects.get(pk=cid).target_creatives, 4)

    def test_patch_keeps_fields_not_sent(self):
        cid = self.api.post(ONBOARD_URL, self.body(), format="json").json()["id"]
        res = self.api.patch(onboard_url(cid), {"goals": "More reviews"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["goals"], "More reviews")
        self.assertEqual(res.json()["deliverables_total"], 62)
        self.assertEqual(res.json()["posting_days"], ["MON", "WED", "SAT"])

    def test_second_client_login_refused(self):
        cid = self.api.post(ONBOARD_URL, self.body(), format="json").json()["id"]
        res = self.api.patch(
            onboard_url(cid), {"client_login": {"username": "another", "password": "Client@2026x"}}, format="json"
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("client_login", res.json())

    def test_permissions(self):
        cid = self.api.post(ONBOARD_URL, self.body(), format="json").json()["id"]
        body = self.body(name="Kohinoor")
        body.pop("client_login")

        # manager can create; employee and client cannot
        self.api.force_authenticate(self.other_lead)
        self.assertEqual(self.api.post(ONBOARD_URL, body, format="json").status_code, 201)
        # a manager who is not this client's Team Lead cannot edit it
        self.assertEqual(self.api.patch(onboard_url(cid), {"goals": "x"}, format="json").status_code, 403)
        # but every team user can read it
        self.assertEqual(self.api.get(onboard_url(cid)).status_code, 200)

        self.api.force_authenticate(self.lead)
        self.assertEqual(self.api.patch(onboard_url(cid), {"goals": "x"}, format="json").status_code, 200)

        self.api.force_authenticate(self.emp)
        self.assertEqual(self.api.post(ONBOARD_URL, body, format="json").status_code, 403)
        self.assertEqual(self.api.patch(onboard_url(cid), {"goals": "y"}, format="json").status_code, 403)
        self.assertEqual(self.api.get(onboard_url(cid)).status_code, 200)

        client_user = self.User.objects.get(username="prerna")
        self.api.force_authenticate(client_user)
        self.assertEqual(self.api.get(onboard_url(cid)).status_code, 403)

        self.api.force_authenticate(None)
        self.assertEqual(self.api.get(onboard_url(cid)).status_code, 403)
