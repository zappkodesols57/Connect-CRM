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
