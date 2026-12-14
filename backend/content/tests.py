import datetime
import io

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from openpyxl import Workbook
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


# ---------------------------------------------------------------------------
# Excel import (B3)
# ---------------------------------------------------------------------------


IMPORT_URL = "/api/content/calendars/import/"
SHEETS_URL = "/api/content/calendars/import/sheets/"


def team_sheet_xlsx(rows=None, sheet="kohinoor "):
    """A small workbook shaped like the team's sheets: Content count block, header row, a column with no header."""
    wb = Workbook()
    ws = wb.active
    ws.title = sheet
    ws["A6"] = "Content count"
    ws.append([])
    ws["A7"], ws["B7"], ws["C7"], ws["D7"] = 1, "Kohinoor", "creatives", 20
    ws["C8"], ws["D8"] = "reel", 10
    ws["C9"], ws["D9"] = "stories", "30+"
    header = ["Sr. No ", "Date ", "Days", "Speacial Day", "Content Pillar", "Type", "Content", "visual", None, "refrance", "TYPE"]
    for col, value in enumerate(header, start=1):
        ws.cell(row=20, column=col, value=value)
    rows = rows if rows is not None else [
        [1, datetime.datetime(2026, 11, 1), "Sunday", None, None, "Crousel Post", "Meet the heroes", "Factory images", "PENDING"],
        [None, datetime.datetime(2026, 11, 3), "Tuesday", "Diwali", None, "REEL", "Behind the press", "factory shoot", "animated reel", "https://pin.it/abc"],
        [None, datetime.datetime(2026, 11, 4), "Wednesday", None, None, "IMAGE", "कोहिनूर दिवाळी", None, "DONE"],
        [None, None, "Thursday", None, None, "IMAGE", "No date row"],
        [None, datetime.datetime(2026, 12, 1), "Tuesday", None, None, "IMAGE", "Wrong month"],
        [None, datetime.datetime(2026, 11, 6), "Friday", None, None, "Banner", "Unknown type"],
    ]
    for r, row in enumerate(rows, start=21):
        for col, value in enumerate(row, start=1):
            if value is not None:
                ws.cell(row=r, column=col, value=value)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def upload(data=None, name="november.xlsx"):
    return SimpleUploadedFile(name, data if data is not None else team_sheet_xlsx(),
                              content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


class ExcelImportApiTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.manager = User.objects.create_user(username="lead", password="x", role="MANAGER")
        self.emp = User.objects.create_user(username="emp", password="x", role="EMPLOYEE")
        self.client_obj = Client.objects.create(name="Kohinoor", slug="kohinoor", posting_time=datetime.time(11, 0))
        self.api = APIClient()
        self.api.force_authenticate(self.manager)

    def post(self, **fields):
        body = {"file": upload(), "sheet": "kohinoor", "client": self.client_obj.id, "month": 11, "year": 2026}
        body.update(fields)
        return self.api.post(IMPORT_URL, body, format="multipart")

    def test_sheet_list(self):
        res = self.api.post(SHEETS_URL, {"file": upload()}, format="multipart")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["sheets"], ["kohinoor "])

    def test_dry_run_previews_and_saves_nothing(self):
        res = self.post()
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        self.assertFalse(data["saved"])
        self.assertEqual(data["sheet"], "kohinoor ")
        self.assertEqual((data["rows_ok"], data["rows_failed"]), (3, 3))
        self.assertEqual(data["content_count"], {"POST": 20, "REEL": 10, "STORY": 30})
        messages = {e["row"]: e["message"] for e in data["errors"]}
        self.assertIn("Date missing", messages[24])
        self.assertIn("not in November 2026", messages[25])
        self.assertIn('Unknown Type "Banner"', messages[26])
        first, second, third = data["preview"]
        self.assertEqual((first["format"], first["status"], first["visual_brief"]), ("CAROUSEL", "IN_PROGRESS", "Factory images"))
        self.assertEqual(second["reference_url"], "https://pin.it/abc")
        self.assertEqual(second["special_day"], "Diwali")
        self.assertEqual(second["visual_brief"], "factory shoot\nanimated reel")  # note from the column with no header
        self.assertEqual(second["status"], "DRAFT")
        self.assertEqual((third["format"], third["status"], third["content"]), ("IMAGE", "PUBLISHED", "कोहिनूर दिवाळी"))
        self.assertEqual([r["sr_no"] for r in data["preview"]], [1, 2, 3])
        self.assertFalse(MonthlyCalendar.objects.exists())

    def test_save_creates_calendar(self):
        res = self.post(dry_run="false", platform="FACEBOOK", set_deliverables="true")
        self.assertEqual(res.status_code, 201, res.content)
        cal = MonthlyCalendar.objects.get(pk=res.json()["calendar"])
        self.assertEqual((cal.month, cal.year), ("November", 2026))
        items = list(cal.items.order_by("sr_no"))
        self.assertEqual(len(items), 3)
        self.assertTrue(all(i.platform == "FACEBOOK" for i in items))
        self.assertEqual(items[1].scheduled_time, "11:00 AM")
        self.assertEqual(items[1].media_type, "video")
        self.assertEqual(items[0].due_date, datetime.date(2026, 10, 30))
        deliverables = {(d.platform, d.format): d.count_per_month for d in self.client_obj.deliverables.all()}
        self.assertEqual(deliverables, {("FACEBOOK", "POST"): 20, ("FACEBOOK", "REEL"): 10, ("FACEBOOK", "STORY"): 30})
        self.client_obj.refresh_from_db()
        self.assertEqual((self.client_obj.target_creatives, self.client_obj.target_reels), (20, 10))

    def test_second_import_needs_replace(self):
        self.assertEqual(self.post(dry_run="false").status_code, 201)
        res = self.post(dry_run="false")
        self.assertEqual(res.status_code, 400)
        self.assertIn("already has 3 items", res.json()["detail"])
        self.assertEqual(self.post(dry_run="false", replace="true").status_code, 201)
        self.assertEqual(CalendarItem.objects.count(), 3)

    def test_bad_files(self):
        res = self.post(file=SimpleUploadedFile("notes.csv", b"a,b"))
        self.assertEqual(res.status_code, 400)
        self.assertIn(".xlsx", res.json()["detail"])
        res = self.post(file=SimpleUploadedFile("broken.xlsx", b"not a zip"))
        self.assertEqual(res.status_code, 400)
        self.assertIn("Could not read", res.json()["detail"])
        res = self.post(sheet="nope")
        self.assertEqual(res.status_code, 400)
        self.assertIn("not in this file", res.json()["detail"])
        wb = Workbook()
        buf = io.BytesIO()
        wb.save(buf)
        res = self.post(file=upload(buf.getvalue()))
        self.assertEqual(res.status_code, 400)

    def test_missing_fields(self):
        res = self.api.post(IMPORT_URL, {"sheet": "x"}, format="multipart")
        self.assertEqual(res.status_code, 400)
        for field in ("file", "client", "month", "year"):
            self.assertIn(field, res.json())

    def test_nothing_valid_is_not_saved(self):
        res = self.post(file=upload(team_sheet_xlsx(rows=[[None, None, "x", None, None, "IMAGE", "no date"]])), dry_run="false")
        self.assertEqual(res.status_code, 400)
        self.assertFalse(CalendarItem.objects.exists())

    def test_only_admin_or_manager(self):
        self.api.force_authenticate(self.emp)
        self.assertEqual(self.post().status_code, 403)
        self.assertEqual(self.api.post(SHEETS_URL, {"file": upload()}, format="multipart").status_code, 403)
