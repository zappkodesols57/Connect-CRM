from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient, APIRequestFactory

from .logging_utils import FrontendErrorLogView

# The /api/dev/frontend-log/ URL only exists when DEBUG is on at startup (tests run with
# DEBUG off), so the view is called directly here.
_view = FrontendErrorLogView.as_view()
_factory = APIRequestFactory()


class _DirectView:
    def post(self, _url, data, format="json", REMOTE_ADDR="127.0.0.1"):
        request = _factory.post("/api/dev/frontend-log/", data, format=format, REMOTE_ADDR=REMOTE_ADDR)
        return _view(request)


FRONTEND_LOG = "/api/dev/frontend-log/"


class DevLoggingTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.log_api = _DirectView()

    @override_settings(DEBUG=True)
    def test_frontend_error_is_logged_in_debug(self):
        with self.assertLogs("zkconnect.frontend", level="ERROR") as logs:
            res = self.log_api.post(FRONTEND_LOG, {"message": "boom", "page": "/admin", "stack": "at X"}, format="json")
        self.assertEqual(res.status_code, 204)
        self.assertIn("[FRONTEND] boom | page=/admin", logs.output[0])

    @override_settings(DEBUG=False)
    def test_frontend_log_disabled_when_not_debug(self):
        self.assertEqual(self.log_api.post(FRONTEND_LOG, {"message": "x"}, format="json").status_code, 404)

    @override_settings(DEBUG=True)
    def test_long_frontend_message_is_clipped(self):
        with self.assertLogs("zkconnect.frontend", level="ERROR") as logs:
            self.log_api.post(FRONTEND_LOG, {"message": "a" * 5000}, format="json")
        self.assertLess(len(logs.output[0]), 1300)

    @override_settings(DEBUG=True)
    def test_newlines_cannot_fake_log_lines(self):
        fake = "real\n[12/12/2026 10:00:00 AM] INFO zkconnect.requests | fake line"
        with self.assertLogs("zkconnect.frontend", level="ERROR") as logs:
            self.log_api.post(FRONTEND_LOG, {"message": fake, "page": "/a\r\nb", "stack": "line1\n[fake] line2"},
                          format="json")
        out = logs.output[0]
        first_line = out.splitlines()[0]
        self.assertIn("fake line", first_line)  # stayed on the same line
        self.assertNotIn("\n[", out)  # no line starts like a log entry
        self.assertIn("    | [fake] line2", out)

    @override_settings(DEBUG=True)
    def test_frontend_log_only_from_localhost(self):
        res = self.log_api.post(FRONTEND_LOG, {"message": "x"}, format="json", REMOTE_ADDR="203.0.113.5")
        self.assertEqual(res.status_code, 404)

    def test_request_line_logged_with_status_and_user(self):
        with self.assertLogs("zkconnect.requests", level="INFO") as logs:
            self.api.get("/api/crm/clients/")  # anonymous -> 403
            admin = get_user_model().objects.create_user(username="boss", role="ADMIN")
            self.api.force_login(admin)
            self.api.get("/api/crm/clients/")
        self.assertTrue(any("WARNING" in l and "-> 403" in l and "user=anonymous" in l for l in logs.output))
        self.assertTrue(any("-> 200" in l and "user=boss(ADMIN)" in l for l in logs.output))

    def test_frontend_log_url_not_routed_when_debug_off(self):
        self.assertEqual(self.api.post(FRONTEND_LOG, {"message": "x"}, format="json").status_code, 404)

    def test_password_never_logged(self):
        with self.assertLogs("zkconnect.requests", level="INFO") as logs:
            self.api.post("/api/auth/login/", {"portal": "admin", "identifier": "x", "password": "Secret@123"},
                          format="json")
        self.assertNotIn("Secret@123", "\n".join(logs.output))
