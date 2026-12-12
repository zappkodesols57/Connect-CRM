from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

FRONTEND_LOG = "/api/dev/frontend-log/"


class DevLoggingTests(TestCase):
    def setUp(self):
        self.api = APIClient()

    @override_settings(DEBUG=True)
    def test_frontend_error_is_logged_in_debug(self):
        with self.assertLogs("zkconnect.frontend", level="ERROR") as logs:
            res = self.api.post(FRONTEND_LOG, {"message": "boom", "page": "/admin", "stack": "at X"}, format="json")
        self.assertEqual(res.status_code, 204)
        self.assertIn("[FRONTEND] boom | page=/admin", logs.output[0])

    @override_settings(DEBUG=False)
    def test_frontend_log_disabled_when_not_debug(self):
        self.assertEqual(self.api.post(FRONTEND_LOG, {"message": "x"}, format="json").status_code, 404)

    @override_settings(DEBUG=True)
    def test_long_frontend_message_is_clipped(self):
        with self.assertLogs("zkconnect.frontend", level="ERROR") as logs:
            self.api.post(FRONTEND_LOG, {"message": "a" * 5000}, format="json")
        self.assertLess(len(logs.output[0]), 1300)

    def test_request_line_logged_with_status_and_user(self):
        with self.assertLogs("zkconnect.requests", level="INFO") as logs:
            self.api.get("/api/crm/clients/")  # anonymous -> 403
            admin = get_user_model().objects.create_user(username="boss", role="ADMIN")
            self.api.force_login(admin)
            self.api.get("/api/crm/clients/")
        self.assertTrue(any("WARNING" in l and "-> 403" in l and "user=anonymous" in l for l in logs.output))
        self.assertTrue(any("-> 200" in l and "user=boss(ADMIN)" in l for l in logs.output))

    def test_password_never_logged(self):
        with self.assertLogs("zkconnect.requests", level="INFO") as logs:
            self.api.post("/api/auth/login/", {"portal": "admin", "identifier": "x", "password": "Secret@123"},
                          format="json")
        self.assertNotIn("Secret@123", "\n".join(logs.output))
