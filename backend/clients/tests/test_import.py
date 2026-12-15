"""Excel import: the agency's real sheets (Nelson / Fanchat, Dec 2026) and the import API."""
import io
from datetime import date
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from openpyxl import Workbook
from rest_framework.test import APIClient

from accounts.models import Role
from clients.excel_import import parse_rows
from clients.models import Client
from tasks.models import Task

User = get_user_model()
SAMPLES = Path(__file__).resolve().parents[3] / "samples"


def sheet(rows):
    wb = Workbook()
    for r in rows:
        wb.active.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


class ParserTests(TestCase):
    def test_swapped_dates_and_merged_rows(self):
        from datetime import datetime
        rows = [["Nelson December Calendar"],
                ["sr", "date", "day", "occasion", "content type", "content / script", "caption", "status"],
                [1, datetime(2026, 1, 12), "Tuesday", None, "Post", "comment : My BP was high", "cap", "Done"],
                [2, None, None, None, "Reel", "Second item same day", "", "Pending"],
                [3, "25-12-2026", "Friday", "X-mass", "Post", "Merry Christmas", "", ""]]
        r = parse_rows(rows, 2026, 12)
        self.assertEqual([x.date for x in r.rows], [date(2026, 12, 1), date(2026, 12, 1), date(2026, 12, 25)])
        self.assertEqual(r.fixed_dates, 1)
        self.assertEqual(r.rows[0].title, "My BP was high")
        self.assertEqual((r.rows[0].stage, r.rows[0].client_approved), ("client_approval", True))
        self.assertEqual(r.events, {"2026-12-25": "X-mass"})
        self.assertEqual(r.suggested_client_name, "Nelson")

    def test_real_samples_if_present(self):
        for name, count, fixed in (("nelson_december_2026_calender.xlsx", 49, 11), ("Fanchat_decemer_2026_calender.xlsx", 18, 9)):
            p = SAMPLES / name
            if not p.exists():
                continue
            from clients.excel_import import read_workbook
            r = read_workbook(p.open("rb"), 2026, 12)
            self.assertEqual((len(r.rows), r.fixed_dates), (count, fixed), name)


class ImportApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user("manish", password="x-Connect-123")
        self.admin.profile.role = Role.ADMIN
        self.admin.profile.save()
        self.api = APIClient()
        self.api.force_authenticate(self.admin)
        self.xlsx = sheet([["Acme December Calendar"], ["date", "day", "content type", "content"],
                           ["14-12-2026", "Monday", "Reel", "Hook: Winter sale"], ["15-12-2026", "Tuesday", "Post", "New arrivals"]])

    def post(self, **extra):
        data = {"file": SimpleUploadedFile("acme.xlsx", self.xlsx), "year": 2026, "month": 12, "defaultPlatform": "ig", **extra}
        return self.api.post("/api/calendar-imports/", data)

    def test_preview_then_import_then_reimport(self):
        r = self.post(dryRun="1")
        self.assertEqual((r.status_code, r.data["count"], r.data["suggestedClientName"]), (200, 2, "Acme"))
        self.assertFalse(Client.objects.exists())
        r = self.post(newClientName="Acme")
        self.assertEqual(r.status_code, 201)
        cid = r.data["clientId"]
        self.assertEqual(Task.objects.filter(client_id=cid).count(), 2)
        r = self.post(clientId=cid, dryRun="1")
        self.assertEqual(r.data["replaces"]["itemCount"], 2)
        self.post(clientId=cid)
        self.assertEqual(Task.objects.filter(client_id=cid).count(), 2)  # replaced, not doubled
        cal = self.api.get(f"/api/calendar/?month=2026-12&client={cid}").data
        self.assertEqual([i["date"] for i in cal["items"]], ["2026-12-14", "2026-12-15"])

    def test_rejects_non_excel(self):
        r = self.api.post("/api/calendar-imports/", {"file": SimpleUploadedFile("x.csv", b"a,b"), "year": 2026, "month": 12})
        self.assertEqual(r.status_code, 400)
