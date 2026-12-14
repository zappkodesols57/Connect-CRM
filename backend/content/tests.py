import datetime

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from clients.models import Client, ClientDeliverable

from .models import CalendarItem, MonthlyCalendar
from .services import build_slots

GENERATE_URL = "/api/content/calendars/generate/"


def make_client(slug="prerna", posting_days="MON,WED,FRI,SAT", posting_time=datetime.time(18, 30), **counts):
    client = Client.objects.create(name=slug.title(), slug=slug, posting_days=posting_days, posting_time=posting_time)
    rows = counts or {"INSTAGRAM:POST": 20, "INSTAGRAM:REEL": 10, "INSTAGRAM:STORY": 30}
    for key, count in rows.items():
        platform, fmt = key.split(":")
        ClientDeliverable.objects.create(client=client, platform=platform, format=fmt, count_per_month=count)
    return client


class BuildSlotsTests(TestCase):
    def test_counts_and_days(self):
        client = make_client()
        slots = build_slots(client, 2026, 12)
        self.assertEqual(len(slots), 60)
        fmts = [s[2] for s in slots]
        self.assertEqual((fmts.count("IMAGE"), fmts.count("REEL"), fmts.count("STORY")), (20, 10, 30))
        for day, _, fmt in slots:
            self.assertEqual((day.year, day.month), (2026, 12))
            if fmt != "STORY":  # posts and reels only on posting days
                self.assertIn(day.strftime("%a").upper()[:3], ("MON", "WED", "FRI", "SAT"))
        self.assertEqual([s[0] for s in slots], sorted(s[0] for s in slots))

    def test_stories_use_every_day(self):
        client = make_client(slug="daily", **{"INSTAGRAM:STORY": 31})
        days = {s[0].day for s in build_slots(client, 2026, 12)}
        self.assertEqual(days, set(range(1, 32)))

    def test_no_posting_days_means_any_day(self):
        client = make_client(slug="any", posting_days="", **{"FACEBOOK:POST": 4})
        slots = build_slots(client, 2026, 2)
        self.assertEqual(len(slots), 4)
        self.assertEqual([s[0].day for s in slots], [1, 8, 15, 22])


class GenerateCalendarApiTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(username="boss", password="x", role="ADMIN")
        self.manager = User.objects.create_user(username="lead", password="x", role="MANAGER")
        self.emp = User.objects.create_user(username="emp", password="x", role="EMPLOYEE")
        self.client_obj = make_client()
        self.client_user = User.objects.create_user(
            username="prerna", password="x", role="CLIENT", client_profile=self.client_obj
        )
        self.api = APIClient()
        self.api.force_authenticate(self.manager)

    def generate(self, **overrides):
        body = {"client": self.client_obj.id, "month": 12, "year": 2026}
        body.update(overrides)
        return self.api.post(GENERATE_URL, body, format="json")

    def test_generate_creates_draft_items(self):
        res = self.generate()
        self.assertEqual(res.status_code, 201, res.content)
        data = res.json()
        self.assertEqual((data["month"], data["year"]), ("December", 2026))
        self.assertEqual(len(data["items"]), 60)
        first = data["items"][0]
        self.assertEqual(first["status"], "DRAFT")
        self.assertEqual(first["scheduled_time"], "06:30 PM")
        self.assertEqual(first["platform"], "INSTAGRAM")
        self.assertEqual(first["sr_no"], 1)
        item = CalendarItem.objects.get(pk=first["id"])
        self.assertEqual(item.due_date, item.scheduled_date - datetime.timedelta(days=2))
        self.assertEqual(item.day_of_week, item.scheduled_date.strftime("%A"))
        cal = MonthlyCalendar.objects.get(pk=data["id"])
        self.assertEqual((cal.target_creatives, cal.target_reels, cal.target_stories), (15, 10, 30))

    def test_generate_twice_makes_no_duplicates(self):
        self.assertEqual(self.generate().status_code, 201)
        res = self.generate()
        self.assertEqual(res.status_code, 400)
        self.assertIn("already has 60 items", res.json()["detail"])
        self.assertEqual(CalendarItem.objects.count(), 60)

    def test_generate_needs_deliverables(self):
        empty = Client.objects.create(name="Empty", slug="empty")
        res = self.generate(client=empty.id)
        self.assertEqual(res.status_code, 400)
        self.assertIn("no monthly deliverables", res.json()["detail"])
        self.assertFalse(MonthlyCalendar.objects.filter(client=empty).exists())

    def test_bad_input(self):
        res = self.generate(month=13, client=9999)
        self.assertEqual(res.status_code, 400)
        self.assertIn("month", res.json())
        self.assertIn("client", res.json())

    def test_only_admin_or_manager_can_generate(self):
        for user in (self.emp, self.client_user):
            self.api.force_authenticate(user)
            self.assertEqual(self.generate().status_code, 403)
        self.api.force_authenticate(self.admin)
        self.assertEqual(self.generate().status_code, 201)

    def test_calendar_list_filters_and_counts(self):
        self.generate()
        other = make_client(slug="kohinoor", **{"FACEBOOK:POST": 4})
        self.generate(client=other.id, month=11)
        res = self.api.get("/api/content/calendars/", {"client": self.client_obj.id, "month": "dec", "year": 2026})
        self.assertEqual(res.status_code, 200)
        rows = res.json()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["items_count"], 60)
        self.assertEqual(rows[0]["posted_count"], 0)
        self.assertNotIn("items", rows[0])
        self.assertEqual(self.api.get("/api/content/calendars/", {"month": "xyz"}).status_code, 400)

    def test_item_filters_and_pagination(self):
        cal_id = self.generate().json()["id"]
        res = self.api.get("/api/content/items/", {"calendar": cal_id, "item_format": "reel,story", "page_size": 20})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["count"], 40)
        self.assertEqual(len(body["results"]), 20)
        self.assertTrue(all(r["format"] in ("REEL", "STORY") for r in body["results"]))
        self.assertEqual(self.api.get("/api/content/items/", {"calendar": "abc"}).status_code, 400)

    def test_assign_item_shows_brief(self):
        item_id = self.generate().json()["items"][0]["id"]
        res = self.api.patch(f"/api/content/items/{item_id}/", {"assigned_to": self.emp.id}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["assigned_to"]["id"], self.emp.id)
        res = self.api.patch(f"/api/content/items/{item_id}/", {"assigned_to": self.client_user.id}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_client_sees_only_own_calendar(self):
        self.generate()
        other = make_client(slug="kohinoor", **{"FACEBOOK:POST": 4})
        self.generate(client=other.id)
        self.api.force_authenticate(self.client_user)
        rows = self.api.get("/api/content/calendars/").json()
        self.assertEqual({r["client"] for r in rows}, {self.client_obj.id})
