from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from clients.models import Client

from .models import SocialAccount, SocialMonthlyMetric

ACCOUNTS = "/api/social/accounts/"
METRICS = "/api/social/metrics/"
TEAM = "/api/social/team-members/"


class SocialTrackingApiTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.client_obj = Client.objects.create(name="Brand", slug="brand")
        self.other_client = Client.objects.create(name="Other", slug="other")
        User = get_user_model()
        self.member = User.objects.create_user(
            username="shreya", first_name="Shreya", last_name="Thakur", role="EMPLOYEE", designation="Manager"
        )
        self.client_user = User.objects.create_user(username="cl", first_name="Client", role="CLIENT")
        self.admin = User.objects.create_user(username="boss", first_name="Boss", role="ADMIN")
        self.api.force_authenticate(self.admin)

    def make_account(self, platform="INSTAGRAM", handle="@brand", client=None):
        return SocialAccount.objects.create(client=client or self.client_obj, platform=platform, handle=handle)

    # ---------- accounts ----------
    def test_create_account_with_team_member(self):
        res = self.api.post(
            ACCOUNTS,
            {"client": self.client_obj.id, "platform": "PINTEREST", "handle": "  @brandpins ", "assigned_to": self.member.id},
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["handle"], "@brandpins")
        self.assertEqual(res.json()["assigned_to_name"], "Shreya Thakur")

    def test_cannot_assign_client_user(self):
        res = self.api.post(
            ACCOUNTS,
            {"client": self.client_obj.id, "platform": "INSTAGRAM", "handle": "@x", "assigned_to": self.client_user.id},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("assigned_to", res.json())

    def test_duplicate_account_rejected(self):
        self.make_account()
        res = self.api.post(
            ACCOUNTS, {"client": self.client_obj.id, "platform": "INSTAGRAM", "handle": "@brand"}, format="json"
        )
        self.assertEqual(res.status_code, 400)

    def test_invalid_platform_rejected(self):
        res = self.api.post(ACCOUNTS, {"client": self.client_obj.id, "platform": "TIKTOK", "handle": "@x"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_accounts_filtered_by_client_and_paginated(self):
        self.make_account()
        self.make_account(client=self.other_client, handle="@other")
        res = self.api.get(ACCOUNTS, {"client": self.client_obj.id})
        body = res.json()
        self.assertEqual(body["count"], 1)
        self.assertIn("results", body)
        self.assertEqual(body["results"][0]["handle"], "@brand")

    def test_team_members_excludes_clients(self):
        names = [m["name"] for m in self.api.get(TEAM).json()["results"]]
        self.assertIn("Shreya Thakur", names)
        self.assertNotIn("Client", names)

    # ---------- metrics ----------
    def test_metric_calculations(self):
        acc = self.make_account()
        res = self.api.post(
            METRICS,
            {"account": acc.id, "month": 12, "year": 2026, "target_followers": 2000, "target_reach": 50000,
             "starting_followers": 1500, "followers": 1800, "following": 120, "actual_reach": 25000},
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        body = res.json()
        self.assertEqual(body["net_gain"], 300)
        self.assertEqual(body["follower_target_pct"], 90.0)
        self.assertEqual(body["reach_target_pct"], 50.0)
        self.assertEqual(body["following"], 120)
        self.assertRegex(body["updated_at_display"], r"^\d{2}/\d{2}/\d{4} \d{2}:\d{2} (AM|PM)$")

    def test_no_target_gives_null_pct(self):
        acc = self.make_account()
        res = self.api.post(METRICS, {"account": acc.id, "month": 12, "year": 2026, "followers": 10}, format="json")
        self.assertIsNone(res.json()["follower_target_pct"])

    def test_starting_followers_auto_from_previous_month(self):
        acc = self.make_account()
        SocialMonthlyMetric.objects.create(account=acc, month=12, year=2025, followers=900)
        res = self.api.post(METRICS, {"account": acc.id, "month": 1, "year": 2026, "followers": 1000}, format="json")
        self.assertEqual(res.json()["starting_followers"], 900)  # Dec 2025 -> Jan 2026
        self.assertEqual(res.json()["net_gain"], 100)

    def test_youtube_following_forced_null(self):
        acc = self.make_account(platform="YOUTUBE", handle="Brand TV")
        res = self.api.post(
            METRICS, {"account": acc.id, "month": 12, "year": 2026, "followers": 500, "following": 30, "views": 9000},
            format="json",
        )
        self.assertIsNone(res.json()["following"])
        self.assertEqual(res.json()["views"], 9000)

    def test_duplicate_month_rejected(self):
        acc = self.make_account()
        SocialMonthlyMetric.objects.create(account=acc, month=12, year=2026)
        res = self.api.post(METRICS, {"account": acc.id, "month": 12, "year": 2026}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_invalid_month_rejected(self):
        acc = self.make_account()
        res = self.api.post(METRICS, {"account": acc.id, "month": 13, "year": 2026}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("month", res.json())

    def test_metrics_filter_by_client_month(self):
        acc = self.make_account()
        other = self.make_account(client=self.other_client, handle="@o")
        SocialMonthlyMetric.objects.create(account=acc, month=12, year=2026)
        SocialMonthlyMetric.objects.create(account=acc, month=11, year=2026)
        SocialMonthlyMetric.objects.create(account=other, month=12, year=2026)
        body = self.api.get(METRICS, {"client": self.client_obj.id, "month": 12, "year": 2026}).json()
        self.assertEqual(body["count"], 1)

    def test_update_metric(self):
        acc = self.make_account()
        m = SocialMonthlyMetric.objects.create(account=acc, month=12, year=2026, followers=10)
        res = self.api.patch(f"{METRICS}{m.id}/", {"followers": 50, "actual_reach": 700}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        m.refresh_from_db()
        self.assertEqual((m.followers, m.actual_reach), (50, 700))
