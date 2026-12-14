import datetime
import io
import zipfile
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from openpyxl import Workbook
from rest_framework.test import APIClient

from clients.models import Client, ClientDeliverable

from .models import CalendarItem, ItemActivity, MonthlyCalendar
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
        self.client_obj = Client.objects.create(
            name="Kohinoor", slug="kohinoor", posting_time=datetime.time(11, 0), team_lead=self.manager
        )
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

    def test_other_manager_cannot_replace_or_set_deliverables(self):
        other = get_user_model().objects.create_user(username="lead2", password="x", role="MANAGER")
        self.api.force_authenticate(other)
        self.assertEqual(self.post(dry_run="false").status_code, 201)  # a plain import is fine
        self.assertEqual(self.post(dry_run="false", replace="true").status_code, 403)
        self.assertEqual(self.post(dry_run="false", set_deliverables="true").status_code, 403)
        self.assertFalse(self.client_obj.deliverables.exists())

    def test_zip_bomb_refused(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("xl/huge.xml", b"0" * (61 * 1024 * 1024))
        res = self.post(file=upload(buf.getvalue()))
        self.assertEqual(res.status_code, 400)
        self.assertIn("too large inside", res.json()["detail"])

    def test_only_admin_or_manager(self):
        self.api.force_authenticate(self.emp)
        self.assertEqual(self.post().status_code, 403)
        self.assertEqual(self.api.post(SHEETS_URL, {"file": upload()}, format="multipart").status_code, 403)


# ---------------------------------------------------------------------------
# Approval workflow (B4)
# ---------------------------------------------------------------------------


class WorkflowApiTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(username="boss", password="x", role="ADMIN")
        self.lead = User.objects.create_user(username="lead", password="x", role="MANAGER")
        self.other_lead = User.objects.create_user(username="lead2", password="x", role="MANAGER")
        self.emp = User.objects.create_user(username="emp", password="x", role="EMPLOYEE")
        self.emp2 = User.objects.create_user(username="emp2", password="x", role="EMPLOYEE")
        self.brand = Client.objects.create(name="Prerna", slug="prerna", team_lead=self.lead)
        self.client_user = User.objects.create_user(username="prerna", password="x", role="CLIENT", client_profile=self.brand)
        self.cal = MonthlyCalendar.objects.create(client=self.brand, month="December", year=2026)
        self.item = CalendarItem.objects.create(
            calendar=self.cal, scheduled_date=datetime.date(2026, 12, 10), assigned_to=self.emp,
            media_url="https://drive.example/creative.png",
        )
        self.api = APIClient()

    def act(self, user, action, item=None, **extra):
        self.api.force_authenticate(user)
        item = item or self.item
        return self.api.post(f"/api/content/items/{item.id}/transition/", {"action": action, **extra}, format="json")

    def test_full_happy_path_writes_audit_trail(self):
        steps = [
            (self.emp, "start", "IN_PROGRESS"),
            (self.emp, "submit", "SUBMITTED"),
            (self.lead, "tl_approve", "INTERNAL_APPROVED"),
            (self.admin, "admin_approve", "READY_FOR_CLIENT"),
            (self.client_user, "client_approve", "APPROVED"),
        ]
        for user, action, expected in steps:
            res = self.act(user, action)
            self.assertEqual(res.status_code, 200, (action, res.content))
            self.assertEqual(res.json()["status"], expected)
        res = self.act(self.lead, "publish", posted_url="https://instagram.com/p/abc")
        self.assertEqual(res.status_code, 200, res.content)
        self.item.refresh_from_db()
        self.assertEqual((self.item.status, self.item.posted_url), ("PUBLISHED", "https://instagram.com/p/abc"))
        self.assertIsNotNone(self.item.status_changed_at)
        log = list(self.item.activities.order_by("id").values_list("action", "user__username"))
        self.assertEqual(log, [
            ("START", "emp"), ("SUBMIT", "emp"), ("TL_APPROVE", "lead"), ("ADMIN_APPROVE", "boss"),
            ("CLIENT_APPROVE", "prerna"), ("PUBLISH", "lead"),
        ])

    def test_wrong_people_are_blocked(self):
        self.assertEqual(self.act(self.emp2, "start").status_code, 403)          # not assigned
        self.assertEqual(self.act(self.client_user, "start").status_code, 404)   # client cannot even see a draft
        self.act(self.emp, "submit")
        self.assertEqual(self.act(self.emp, "tl_approve").status_code, 403)
        self.assertEqual(self.act(self.other_lead, "tl_approve").status_code, 403)  # not this client's Team Lead
        self.act(self.lead, "tl_approve")
        self.assertEqual(self.act(self.lead, "admin_approve").status_code, 403)    # admin step
        self.assertEqual(self.act(self.lead, "reject", reason="x").status_code, 403)
        self.act(self.admin, "admin_approve")
        self.assertEqual(self.act(self.lead, "client_approve").status_code, 403)
        self.act(self.client_user, "client_approve")
        self.assertEqual(self.act(self.emp, "publish", posted_url="https://x.io").status_code, 403)

    def test_wrong_status_and_missing_data(self):
        res = self.act(self.admin, "tl_approve")  # still DRAFT
        self.assertEqual(res.status_code, 400)
        self.assertIn("action", res.json())
        self.item.media_url = ""
        self.item.save()
        res = self.act(self.emp, "submit")
        self.assertEqual(res.status_code, 400)
        self.assertIn("media_url", res.json())
        self.assertEqual(self.act(self.emp, "fly").status_code, 400)

    def test_reject_needs_reason_and_goes_back(self):
        self.act(self.emp, "submit")
        res = self.act(self.lead, "reject", reason="   ")
        self.assertEqual(res.status_code, 400)
        self.assertIn("reason", res.json())
        res = self.act(self.lead, "reject", reason="Logo too close to the edge")
        self.assertEqual(res.json()["status"], "CHANGES_REQ")
        self.assertIn("Logo too close", self.item.activities.get(action="REJECT").comment_text)
        self.assertEqual(self.act(self.emp, "submit").json()["status"], "SUBMITTED")  # resubmit after changes

    def test_publish_needs_link(self):
        self.item.status = "APPROVED"
        self.item.save()
        res = self.act(self.lead, "publish", posted_url="instagram.com/p/x")
        self.assertEqual(res.status_code, 400)
        self.assertIn("posted_url", res.json())

    def test_allowed_actions_follow_the_user(self):
        self.api.force_authenticate(self.emp)
        self.assertEqual(self.api.get(f"/api/content/items/{self.item.id}/").json()["allowed_actions"], ["start", "submit"])
        self.api.force_authenticate(self.emp2)
        self.assertEqual(self.api.get(f"/api/content/items/{self.item.id}/").json()["allowed_actions"], [])

    def test_patch_cannot_change_status(self):
        self.api.force_authenticate(self.admin)
        res = self.api.patch(f"/api/content/items/{self.item.id}/", {"status": "PUBLISHED"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.api.post("/api/content/items/", {"calendar": self.cal.id, "scheduled_date": "2026-12-11", "status": "APPROVED"}, format="json")
        self.assertEqual(res.status_code, 400)

    def make_submitted(self, n):
        items = []
        for i in range(n):
            items.append(CalendarItem.objects.create(
                calendar=self.cal, scheduled_date=datetime.date(2026, 12, 12 + i), status="SUBMITTED",
                media_url="https://x.io/a.png",
            ))
        return items

    def test_approval_queue(self):
        a, b = self.make_submitted(2)
        other_brand = Client.objects.create(name="Other", slug="other", team_lead=self.other_lead)
        other_cal = MonthlyCalendar.objects.create(client=other_brand, month="December", year=2026)
        CalendarItem.objects.create(calendar=other_cal, scheduled_date=datetime.date(2026, 12, 1), status="SUBMITTED")
        self.api.force_authenticate(self.lead)
        res = self.api.get("/api/content/items/approvals/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual([r["id"] for r in res.json()["results"]], [a.id, b.id])  # only my clients, oldest first
        self.assertIn("waiting_hours", res.json()["results"][0])
        self.api.force_authenticate(self.admin)
        self.assertEqual(self.api.get("/api/content/items/approvals/", {"step": "tl"}).json()["count"], 3)
        self.assertEqual(self.api.get("/api/content/items/approvals/").json()["count"], 0)  # admin step empty
        self.assertEqual(self.api.get("/api/content/items/approvals/", {"step": "x"}).status_code, 400)
        self.api.force_authenticate(self.emp)
        self.assertEqual(self.api.get("/api/content/items/approvals/").status_code, 403)
        self.api.force_authenticate(self.client_user)
        self.assertEqual(self.api.get("/api/content/items/approvals/", {"step": "tl"}).status_code, 403)

    def test_bulk_approve(self):
        a, b = self.make_submitted(2)
        self.api.force_authenticate(self.lead)
        res = self.api.post("/api/content/items/bulk-transition/",
                            {"ids": [a.id, b.id, self.item.id, 99999, a.id], "action": "tl_approve"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        body = res.json()
        self.assertEqual(body["done"], [a.id, b.id])
        self.assertEqual({f["id"] for f in body["failed"]}, {self.item.id, 99999})
        a.refresh_from_db()
        self.assertEqual(a.status, "INTERNAL_APPROVED")
        res = self.api.post("/api/content/items/bulk-transition/", {"ids": [b.id], "action": "reject"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_client_sees_only_review_ready_items(self):
        ready = CalendarItem.objects.create(calendar=self.cal, scheduled_date=datetime.date(2026, 12, 20), status="READY_FOR_CLIENT")
        self.api.force_authenticate(self.client_user)
        ids = [r["id"] for r in self.api.get("/api/content/items/").json()["results"]]
        self.assertEqual(ids, [ready.id])
        cal = self.api.get(f"/api/content/calendars/{self.cal.id}/").json()
        self.assertEqual([i["id"] for i in cal["items"]], [ready.id])
        row = self.api.get("/api/content/calendars/").json()[0]
        self.assertEqual(row["items_count"], 1)
        self.assertEqual(self.api.get("/api/content/items/approvals/").json()["count"], 1)


# ---------------------------------------------------------------------------
# Comments / chat (B5) and the review lock
# ---------------------------------------------------------------------------


class CommentsApiTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(username="boss", password="x", role="ADMIN")
        self.lead = User.objects.create_user(username="lead", password="x", role="MANAGER", first_name="Shreya")
        self.emp = User.objects.create_user(username="emp", password="x", role="EMPLOYEE")
        self.brand = Client.objects.create(name="Prerna", slug="prerna", team_lead=self.lead)
        self.client_user = User.objects.create_user(username="prerna", password="x", role="CLIENT", client_profile=self.brand)
        cal = MonthlyCalendar.objects.create(client=self.brand, month="December", year=2026)
        self.item = CalendarItem.objects.create(
            calendar=cal, scheduled_date=datetime.date(2026, 12, 10), assigned_to=self.emp,
            media_url="https://drive.example/v1.png",
        )
        self.api = APIClient()

    def url(self, item=None):
        return f"/api/content/items/{(item or self.item).id}/comments/"

    def as_(self, user):
        self.api.force_authenticate(user)
        return self.api

    def test_team_chat_is_internal_by_default(self):
        res = self.as_(self.lead).post(self.url(), {"text": "  @emp check PDF p.4 ", "attachment_url": "https://drive.example/g.pdf"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        data = res.json()
        self.assertEqual((data["visibility"], data["text"], data["action"]), ("INTERNAL", "@emp check PDF p.4", "COMMENT"))
        self.assertEqual(data["user"]["name"], "Shreya")

    def test_bad_comments(self):
        api = self.as_(self.emp)
        self.assertEqual(api.post(self.url(), {"text": "   "}, format="json").status_code, 400)
        res = api.post(self.url(), {"text": "x", "attachment_url": "javascript:alert(1)"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("attachment_url", res.json())
        self.assertEqual(api.get(self.url(), {"visibility": "secret"}).status_code, 400)

    def test_client_never_sees_internal_chat(self):
        self.as_(self.emp).post(self.url(), {"text": "internal note"}, format="json")
        self.as_(self.emp).post(self.url(), {"text": "dear client", "visibility": "CLIENT"}, format="json")
        # still in internal review: the client cannot see the item or its comments at all
        self.assertEqual(self.as_(self.client_user).get(self.url()).status_code, 404)
        self.assertEqual(self.as_(self.client_user).get("/api/content/activities/").json(), [])
        self.item.status = "READY_FOR_CLIENT"
        self.item.save()
        api = self.as_(self.client_user)
        texts = [c["text"] for c in api.get(self.url()).json()["results"]]
        self.assertEqual(texts, ["dear client"])
        self.assertEqual(api.get(self.url(), {"visibility": "INTERNAL"}).json()["results"], [])
        acts = [a["comment_text"] for a in api.get("/api/content/activities/").json()]
        self.assertEqual(acts, ["dear client"])
        # a client post always lands in the client thread, even if it asks for INTERNAL
        res = api.post(self.url(), {"text": "Show the price", "visibility": "INTERNAL"}, format="json")
        self.assertEqual(res.json()["visibility"], "CLIENT")
        item = api.get(f"/api/content/items/{self.item.id}/").json()
        self.assertEqual(item["comment_counts"], {"internal": None, "client": 2})
        team_view = self.as_(self.lead).get(f"/api/content/items/{self.item.id}/").json()
        self.assertEqual(team_view["comment_counts"], {"internal": 1, "client": 2})

    def test_workflow_events_land_in_the_right_thread(self):
        self.item.status = "SUBMITTED"
        self.item.save()
        apply = lambda user, action, **kw: self.as_(user).post(  # noqa: E731
            f"/api/content/items/{self.item.id}/transition/", {"action": action, **kw}, format="json")
        apply(self.lead, "reject", reason="Logo too close")   # TL reject: internal
        apply(self.emp, "submit")
        apply(self.lead, "tl_approve")
        apply(self.admin, "admin_approve")                    # client thread
        apply(self.client_user, "reject", reason="Add price")  # client thread
        rows = list(self.item.activities.order_by("id").values_list("action", "visibility"))
        self.assertEqual(rows, [
            ("REJECT", "INTERNAL"), ("SUBMIT", "INTERNAL"), ("TL_APPROVE", "INTERNAL"),
            ("ADMIN_APPROVE", "CLIENT"), ("REJECT", "CLIENT"),
        ])

    def test_client_cannot_post_via_activities_on_hidden_item(self):
        res = self.as_(self.client_user).post(
            "/api/content/activities/", {"item": self.item.id, "action": "COMMENT", "comment_text": "x"})
        self.assertEqual(res.status_code, 403)

    def test_content_locked_while_in_review(self):
        url = f"/api/content/items/{self.item.id}/"
        self.item.status = "INTERNAL_APPROVED"
        self.item.save()
        for user in (self.emp, self.lead, self.admin):
            res = self.as_(user).patch(url, {"media_url": "https://drive.example/swapped.png"}, format="json")
            self.assertEqual(res.status_code, 400, user.username)
        res = self.as_(self.lead).patch(url, {"caption": "new"}, format="json")
        self.assertIn("Request changes first", res.json()["detail"])
        # planning fields stay editable for the Team Lead
        self.assertEqual(self.as_(self.lead).patch(url, {"due_date": "2026-12-09"}, format="json").status_code, 200)
        self.item.status = "CHANGES_REQ"
        self.item.save()
        self.assertEqual(self.as_(self.emp).patch(url, {"media_url": "https://drive.example/v2.png"}, format="json").status_code, 200)


# ---------------------------------------------------------------------------
# Dashboard (B7)
# ---------------------------------------------------------------------------

DASH_URL = "/api/content/dashboard/"


class DashboardApiTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(username="boss", password="x", role="ADMIN")
        self.lead = User.objects.create_user(username="lead", password="x", role="MANAGER")
        self.emp = User.objects.create_user(username="emp", password="x", role="EMPLOYEE", first_name="Prachi")
        self.a = Client.objects.create(name="Alpha", slug="alpha", team_lead=self.lead)
        self.b = Client.objects.create(name="Beta", slug="beta")
        self.client_user = User.objects.create_user(username="alpha", password="x", role="CLIENT", client_profile=self.a)
        cal_a = MonthlyCalendar.objects.create(client=self.a, month="December", year=2026)
        cal_b = MonthlyCalendar.objects.create(client=self.b, month="December", year=2026)
        d = datetime.date
        mk = CalendarItem.objects.create
        self.late = mk(calendar=cal_a, scheduled_date=d(2026, 12, 5), due_date=d(2026, 12, 3), status="IN_PROGRESS", assigned_to=self.emp)
        mk(calendar=cal_a, scheduled_date=d(2026, 12, 20), due_date=d(2026, 12, 18), status="SUBMITTED", assigned_to=self.emp)
        mk(calendar=cal_a, scheduled_date=d(2026, 12, 2), status="PUBLISHED", assigned_to=self.emp)
        self.reviewed_ok = mk(calendar=cal_a, scheduled_date=d(2026, 12, 6), status="APPROVED")
        self.reviewed_bad = mk(calendar=cal_a, scheduled_date=d(2026, 12, 7), status="CHANGES_REQ")
        mk(calendar=cal_b, scheduled_date=d(2026, 12, 9), due_date=d(2026, 12, 1), status="DRAFT")
        mk(calendar=cal_b, scheduled_date=d(2026, 12, 10), status="INTERNAL_APPROVED")
        mk(calendar=cal_b, scheduled_date=d(2026, 11, 30), status="PUBLISHED")  # other month
        for item in (self.reviewed_ok, self.reviewed_bad):
            ItemActivity.objects.create(item=item, action="ADMIN_APPROVE", comment_text="ok", visibility="CLIENT")
        ItemActivity.objects.create(item=self.reviewed_bad, action="REJECT", comment_text="no", visibility="CLIENT")
        self.api = APIClient()
        patcher = mock.patch("content.dashboard.today_ist", return_value=d(2027, 1, 14))
        patcher.start()
        self.addCleanup(patcher.stop)

    def get(self, user, **params):
        self.api.force_authenticate(user)
        params = {"month": 12, "year": 2026, **params}
        return self.api.get(DASH_URL, params)

    def test_admin_sees_everything(self):
        res = self.get(self.admin)
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        k = data["kpis"]
        self.assertEqual(data["scope"], "all")
        self.assertEqual((k["items"], k["posted"], k["active_clients"]), (7, 1, 2))
        self.assertEqual(k["posted_pct"], 14)
        self.assertEqual((k["overdue"], k["overdue_clients"]), (2, 2))
        self.assertEqual(k["waiting_for_me"], 1)  # INTERNAL_APPROVED waits for the admin
        self.assertEqual(k["first_time_client_approval_pct"], 50)
        pipeline = {p["status"]: p["count"] for p in data["pipeline"]}
        self.assertEqual(pipeline["DRAFT"], 1)
        self.assertEqual(pipeline["PUBLISHED"], 1)
        self.assertEqual(len(data["pipeline"]), 8)
        alpha = next(c for c in data["clients"] if c["slug"] == "alpha")
        self.assertEqual((alpha["done"], alpha["total"], alpha["late"], alpha["pct"]), (1, 5, 1, 20))
        prachi = next(t for t in data["team"] if t["id"] == self.emp.id)
        self.assertEqual((prachi["open"], prachi["late"], prachi["clients"]), (2, 1, 1))

    def test_manager_sees_only_its_clients(self):
        data = self.get(self.lead).json()
        self.assertEqual(data["scope"], "my_clients")
        self.assertEqual([c["slug"] for c in data["clients"]], ["alpha"])
        self.assertEqual(data["kpis"]["items"], 5)
        self.assertEqual(data["kpis"]["waiting_for_me"], 1)  # the SUBMITTED one
        self.assertIsNone(data["kpis"]["onboarded_this_month"])

    def test_employee_sees_own_items(self):
        data = self.get(self.emp).json()
        self.assertEqual(data["scope"], "my_items")
        self.assertEqual(data["kpis"]["items"], 3)
        self.assertEqual(data["kpis"]["waiting_for_me"], 1)  # its open to-do
        self.assertEqual(data["team"], [])

    def test_client_and_bad_input(self):
        self.assertEqual(self.get(self.client_user).status_code, 403)
        self.api.force_authenticate(None)
        self.assertEqual(self.api.get(DASH_URL).status_code, 403)
        self.assertEqual(self.get(self.admin, month=13).status_code, 400)
        self.assertEqual(self.get(self.admin, year="20x6").status_code, 400)

    def test_defaults_to_this_month(self):
        self.api.force_authenticate(self.admin)
        data = self.api.get(DASH_URL).json()
        self.assertEqual((data["period"]["month"], data["period"]["year"]), (1, 2027))


# ---------------------------------------------------------------------------
# Versions (B6)
# ---------------------------------------------------------------------------


class VersionApiTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(username="boss", password="x", role="ADMIN")
        self.lead = User.objects.create_user(username="lead", password="x", role="MANAGER")
        self.emp = User.objects.create_user(username="emp", password="x", role="EMPLOYEE", first_name="Prachi")
        self.emp2 = User.objects.create_user(username="emp2", password="x", role="EMPLOYEE")
        brand = Client.objects.create(name="Prerna", slug="prerna", team_lead=self.lead)
        self.client_user = User.objects.create_user(username="prerna", password="x", role="CLIENT", client_profile=brand)
        cal = MonthlyCalendar.objects.create(client=brand, month="December", year=2026)
        self.item = CalendarItem.objects.create(calendar=cal, scheduled_date=datetime.date(2026, 12, 10), assigned_to=self.emp)
        self.url = f"/api/content/items/{self.item.id}/versions/"
        self.api = APIClient()

    def as_(self, user):
        self.api.force_authenticate(user)
        return self.api

    def upload(self, user, url, note=""):
        return self.as_(user).post(self.url, {"file_url": url, "note": note}, format="json")

    def test_versions_number_up_and_set_media(self):
        res = self.upload(self.emp, "https://drive.example/v1.png", "first cut")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual((res.json()["version_no"], res.json()["uploaded_by"]["name"]), (1, "Prachi"))
        self.assertEqual(self.upload(self.lead, "https://drive.example/v2.png").json()["version_no"], 2)
        self.item.refresh_from_db()
        self.assertEqual(self.item.media_url, "https://drive.example/v2.png")
        listed = self.as_(self.emp).get(self.url).json()
        self.assertEqual([v["version_no"] for v in listed], [2, 1])
        item = self.as_(self.emp).get(f"/api/content/items/{self.item.id}/").json()
        self.assertEqual(item["latest_version"]["version_no"], 2)
        log = self.item.activities.filter(action="VERSION").order_by("id")
        self.assertEqual([a.comment_text for a in log], ["Uploaded v1: first cut", "Uploaded v2"])
        self.assertTrue(all(a.visibility == "INTERNAL" for a in log))
        # submit works now that a version exists
        res = self.as_(self.emp).post(f"/api/content/items/{self.item.id}/transition/", {"action": "submit"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)

    def test_who_can_upload(self):
        self.assertEqual(self.upload(self.emp2, "https://x.io/a.png").status_code, 403)
        self.assertEqual(self.upload(self.admin, "https://x.io/a.png").status_code, 201)
        self.assertEqual(self.upload(self.client_user, "https://x.io/a.png").status_code, 404)  # draft is hidden

    def test_locked_in_review_and_bad_links(self):
        self.assertEqual(self.upload(self.emp, "ftp://x.io/a.png").status_code, 400)
        self.assertEqual(self.upload(self.emp, "not a link").status_code, 400)
        self.item.status = "SUBMITTED"
        self.item.save()
        res = self.upload(self.emp, "https://x.io/a.png")
        self.assertEqual(res.status_code, 400)
        self.assertIn("Request changes first", res.json()["file_url"][0])

    def test_client_sees_only_latest(self):
        self.upload(self.emp, "https://drive.example/v1.png")
        self.upload(self.emp, "https://drive.example/v2.png", "client hated blue, swapped")
        self.item.status = "READY_FOR_CLIENT"
        self.item.save()
        api = self.as_(self.client_user)
        rows = api.get(self.url).json()
        self.assertEqual([v["version_no"] for v in rows], [2])
        self.assertNotIn("note", rows[0])  # internal note stays internal
        self.assertNotIn("uploaded_by", rows[0])
        self.assertEqual(api.post(self.url, {"file_url": "https://x.io/a.png"}, format="json").status_code, 403)
