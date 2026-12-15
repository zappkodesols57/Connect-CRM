import datetime

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from clients.models import Client
from content.models import CalendarItem, ItemActivity, MonthlyCalendar
from social.models import SocialAccount, SocialMonthlyMetric

User = get_user_model()
PWD = "Strong@Pass2026"


class RoleFixtures(TestCase):
    def setUp(self):
        cache.clear()  # reset login throttle between tests
        self.brand = Client.objects.create(name="Brand", slug="brand")
        self.other = Client.objects.create(name="Other", slug="other")
        self.admin = User.objects.create_user(username="admin", email="admin@agency.in", password=PWD, role="ADMIN")
        self.manager = User.objects.create_user(
            username="mgr", first_name="Mona", password=PWD, role="MANAGER", mobile_number="9000000001"
        )
        self.employee = User.objects.create_user(
            username="emp", first_name="Eshan", password=PWD, role="EMPLOYEE", mobile_number="9000000002"
        )
        self.client_user = User.objects.create_user(
            username="brandlogin", password=PWD, role="CLIENT", client_profile=self.brand
        )
        self.api = APIClient()

    def as_user(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api


class LoginTests(RoleFixtures):
    def login(self, portal, identifier, password=PWD, api=None):
        return (api or self.api).post(
            "/api/auth/login/", {"portal": portal, "identifier": identifier, "password": password}, format="json"
        )

    def test_admin_login_by_username_and_email(self):
        self.assertEqual(self.login("admin", "admin").json()["role"], "ADMIN")
        self.assertEqual(self.login("admin", "ADMIN@agency.in", api=APIClient()).status_code, 200)

    def test_team_login_by_mobile(self):
        res = self.login("team", " 90000-00002 ")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["role"], "EMPLOYEE")

    def test_client_login_returns_client(self):
        res = self.login("client", "brandlogin")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["client"]["slug"], "brand")

    def test_wrong_password_and_unknown_user_same_error(self):
        bad_pwd = self.login("admin", "admin", password="nope")
        unknown = self.login("admin", "ghost")
        self.assertEqual(bad_pwd.status_code, 400)
        self.assertEqual(bad_pwd.json(), unknown.json())

    def test_role_must_match_portal(self):
        # An employee cannot use the admin portal, a client cannot use the team portal
        self.assertEqual(self.login("admin", "emp").status_code, 400)
        self.assertEqual(self.login("team", "9000000001", api=APIClient()).status_code, 200)  # manager ok
        self.assertEqual(self.login("client", "admin", api=APIClient()).status_code, 400)

    def test_inactive_user_cannot_login(self):
        self.employee.is_active = False
        self.employee.save()
        self.assertEqual(self.login("team", "9000000002").status_code, 400)

    def test_session_me_and_logout(self):
        api = APIClient(enforce_csrf_checks=False)
        self.login("admin", "admin", api=api)
        self.assertEqual(api.get("/api/auth/me/").json()["username"], "admin")
        api.post("/api/auth/logout/")
        self.assertEqual(api.get("/api/auth/me/").status_code, 403)

    def test_login_requires_csrf_token(self):
        api = APIClient(enforce_csrf_checks=True)
        self.assertEqual(self.login("admin", "admin", api=api).status_code, 403)
        api.get("/api/auth/csrf/")
        token = api.cookies["csrftoken"].value
        res = api.post(
            "/api/auth/login/", {"portal": "admin", "identifier": "admin", "password": PWD},
            format="json", HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(res.status_code, 200)

    def test_login_rate_limited(self):
        codes = [self.login("admin", "admin", password="wrong").status_code for _ in range(12)]
        self.assertIn(429, codes)


class AnonymousBlockedTests(RoleFixtures):
    def test_all_data_apis_need_login(self):
        for url in ("/api/crm/clients/", "/api/social/accounts/", "/api/social/metrics/",
                    "/api/social/team-members/", "/api/content/calendars/", "/api/content/items/",
                    "/api/content/activities/", "/api/auth/me/"):
            self.assertEqual(self.api.get(url).status_code, 403, url)
        self.assertEqual(self.api.post("/api/crm/clients/", {"name": "x", "slug": "x"}).status_code, 403)


class ClientAccessTests(RoleFixtures):
    def test_only_admin_creates_clients(self):
        body = {"name": "New", "slug": "new", "primary_color": "#123456"}
        for user in (self.manager, self.employee, self.client_user):
            self.assertEqual(self.as_user(user).post("/api/crm/clients/", body, format="json").status_code, 403)
        self.assertEqual(self.as_user(self.admin).post("/api/crm/clients/", body, format="json").status_code, 201)

    def test_team_sees_all_clients_client_sees_own(self):
        self.assertEqual(len(self.as_user(self.employee).get("/api/crm/clients/").json()), 2)
        own = self.as_user(self.client_user).get("/api/crm/clients/").json()
        self.assertEqual([c["slug"] for c in own], ["brand"])
        self.assertEqual(self.as_user(self.client_user).get(f"/api/crm/clients/{self.other.id}/").status_code, 404)

    def test_only_admin_creates_client_login(self):
        body = {"client": self.other.id, "username": "otherlogin", "password": PWD}
        self.assertEqual(self.as_user(self.manager).post("/api/auth/client-users/", body).status_code, 403)
        res = self.as_user(self.admin).post("/api/auth/client-users/", body)
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["client"]["id"], self.other.id)

    def test_client_login_rejects_weak_password_and_duplicate(self):
        api = self.as_user(self.admin)
        weak = api.post("/api/auth/client-users/", {"client": self.other.id, "username": "x1", "password": "123"})
        self.assertEqual(weak.status_code, 400)
        dup = api.post("/api/auth/client-users/", {"client": self.other.id, "username": "BrandLogin", "password": PWD})
        self.assertEqual(dup.status_code, 400)

    def test_only_admin_sets_passwords(self):
        url = f"/api/auth/users/{self.employee.id}/set-password/"
        self.assertEqual(self.as_user(self.manager).post(url, {"password": "New@Pass2026"}).status_code, 403)
        self.assertEqual(self.as_user(self.admin).post(url, {"password": "New@Pass2026"}).status_code, 200)
        self.employee.refresh_from_db()
        self.assertTrue(self.employee.check_password("New@Pass2026"))


class SocialAccessTests(RoleFixtures):
    def setUp(self):
        super().setUp()
        self.acc = SocialAccount.objects.create(client=self.brand, platform="INSTAGRAM", handle="@brand")
        self.other_acc = SocialAccount.objects.create(client=self.other, platform="INSTAGRAM", handle="@other")
        self.metric = SocialMonthlyMetric.objects.create(account=self.acc, month=12, year=2026, followers=10)
        SocialMonthlyMetric.objects.create(account=self.other_acc, month=12, year=2026)

    def test_only_admin_writes_numbers(self):
        url = f"/api/social/metrics/{self.metric.id}/"
        for user in (self.manager, self.employee, self.client_user):
            self.assertEqual(self.as_user(user).patch(url, {"followers": 99}, format="json").status_code, 403)
        self.assertEqual(self.as_user(self.admin).patch(url, {"followers": 99}, format="json").status_code, 200)

    def test_delete_not_allowed_even_for_admin(self):
        self.assertEqual(self.as_user(self.admin).delete(f"/api/social/accounts/{self.acc.id}/").status_code, 405)

    def test_client_sees_only_own_social_data(self):
        api = self.as_user(self.client_user)
        self.assertEqual(api.get("/api/social/accounts/").json()["count"], 1)
        self.assertEqual(api.get("/api/social/metrics/", {"client": self.other.id}).json()["count"], 0)
        self.assertEqual(api.get(f"/api/social/accounts/{self.other_acc.id}/").status_code, 404)

    def test_team_member_list_hidden_from_clients(self):
        self.assertEqual(self.as_user(self.client_user).get("/api/social/team-members/").status_code, 403)
        names = [m["name"] for m in self.as_user(self.employee).get("/api/social/team-members/").json()["results"]]
        self.assertIn("Mona", names)  # manager is assignable


class ContentAccessTests(RoleFixtures):
    def setUp(self):
        super().setUp()
        self.cal = MonthlyCalendar.objects.create(client=self.brand, month="December", year=2026)
        self.other_cal = MonthlyCalendar.objects.create(client=self.other, month="December", year=2026)
        day = datetime.date(2026, 12, 15)
        ready = "READY_FOR_CLIENT"
        self.item = CalendarItem.objects.create(calendar=self.cal, scheduled_date=day, assigned_to=self.employee, status=ready)
        self.unassigned = CalendarItem.objects.create(calendar=self.cal, scheduled_date=day, status=ready)
        self.draft = CalendarItem.objects.create(calendar=self.cal, scheduled_date=day)  # DRAFT: hidden from client
        self.other_item = CalendarItem.objects.create(calendar=self.other_cal, scheduled_date=day, status=ready)

    def test_calendar_write_admin_or_manager(self):
        body = {"client": self.other.id, "month": "January", "year": 2027}
        self.assertEqual(self.as_user(self.employee).post("/api/content/calendars/", body).status_code, 403)
        self.assertEqual(self.as_user(self.manager).post("/api/content/calendars/", body).status_code, 201)

    def test_client_sees_only_own_calendar_items(self):
        ids = {i["id"] for i in self.as_user(self.client_user).get("/api/content/items/").json()["results"]}
        self.assertEqual(ids, {self.item.id, self.unassigned.id})

    def test_employee_updates_only_own_item_and_allowed_fields(self):
        api = self.as_user(self.employee)
        url = f"/api/content/items/{self.item.id}/"
        self.assertEqual(api.patch(url, {"media_url": "https://drive.example/x.png"}).status_code, 400)  # in review: locked
        CalendarItem.objects.filter(pk=self.item.pk).update(status="IN_PROGRESS")
        self.assertEqual(api.patch(url, {"media_url": "https://drive.example/x.png"}).status_code, 200)
        self.assertEqual(api.patch(url, {"status": "SUBMITTED"}).status_code, 400)  # status only via /transition/
        self.assertEqual(api.patch(url, {"caption": "x"}).status_code, 403)
        self.assertEqual(api.patch(f"/api/content/items/{self.unassigned.id}/", {"media_url": "https://x.io"}).status_code, 403)
        self.assertEqual(api.delete(url).status_code, 403)

    def test_client_reviews_through_transition_only(self):
        api = self.as_user(self.client_user)
        url = f"/api/content/items/{self.item.id}/"
        self.assertEqual(api.patch(url, {"caption": "hack"}).status_code, 403)
        self.assertEqual(api.patch(url, {"status": "APPROVED"}).status_code, 400)
        self.assertEqual(api.post(url + "transition/", {"action": "reject"}).status_code, 400)  # reason required
        res = api.post(url + "transition/", {"action": "reject", "reason": "Bigger logo"})
        self.assertEqual(res.status_code, 200, res.content)
        self.item.refresh_from_db()
        self.assertEqual((self.item.status, self.item.suggestion), ("CHANGES_REQ", "Bigger logo"))
        res = api.post(f"/api/content/items/{self.unassigned.id}/transition/", {"action": "client_approve"})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["status"], "APPROVED")
        other = api.post(f"/api/content/items/{self.other_item.id}/transition/", {"action": "client_approve"})
        self.assertEqual(other.status_code, 404)
        self.assertEqual(api.get(f"/api/content/items/{self.draft.id}/").status_code, 404)

    def test_comment_author_is_logged_in_user(self):
        api = self.as_user(self.client_user)
        res = api.post("/api/content/activities/",
                       {"item": self.item.id, "action": "COMMENT", "comment_text": "Nice", "user": self.admin.id})
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(ItemActivity.objects.get(pk=res.json()["id"]).user_id, self.client_user.id)
        blocked = api.post("/api/content/activities/",
                           {"item": self.other_item.id, "action": "COMMENT", "comment_text": "x"})
        self.assertEqual(blocked.status_code, 403)


class TeamMemberApiTests(RoleFixtures):
    URL = "/api/auth/team-members/"

    def new_member(self, **extra):
        data = {
            "first_name": "  Neha ", "last_name": "Patil", "mobile_number": "98765 43210",
            "email": "Neha@Agency.in", "designation": "Graphic Designer", "role": "EMPLOYEE",
            "password": "Fresh@Pass2026",
        }
        data.update(extra)
        return self.as_user(self.admin).post(self.URL, data, format="json")

    def test_admin_creates_member_who_can_log_in_with_mobile(self):
        res = self.new_member()
        self.assertEqual(res.status_code, 201, res.data)
        self.assertNotIn("password", res.data)
        user = User.objects.get(pk=res.data["id"])
        self.assertEqual((user.first_name, user.mobile_number, user.email, user.username, user.role),
                         ("Neha", "9876543210", "neha@agency.in", "neha@agency.in", "EMPLOYEE"))
        login = self.api.post("/api/auth/login/", {"portal": "team", "identifier": "9876543210",
                                                   "password": "Fresh@Pass2026"}, format="json")
        self.assertEqual(login.status_code, 200)

    def test_username_from_mobile_when_no_email(self):
        res = self.new_member(email="")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["username"], "team9876543210")

    def test_validation_errors(self):
        self.assertIn("mobile_number", self.new_member(mobile_number="12345").data)
        self.assertIn("mobile_number", self.new_member(mobile_number="9000000001").data)  # manager's number
        self.assertIn("password", self.new_member(password="").data)
        self.assertIn("password", self.new_member(password="123").data)
        self.assertIn("first_name", self.new_member(first_name="   ").data)
        self.assertIn("role", self.new_member(role="ADMIN").data)
        self.assertIn("email", self.new_member(email="admin@agency.in").data)

    def test_only_admin_can_write(self):
        for user in (self.manager, self.employee, self.client_user):
            api = self.as_user(user)
            self.assertEqual(api.post(self.URL, {"first_name": "X"}, format="json").status_code, 403)
            self.assertEqual(api.patch(f"{self.URL}{self.employee.id}/", {"designation": "X"}, format="json").status_code, 403)
        self.assertEqual(self.api.get(self.URL).status_code, 403)

    def test_team_reads_active_only_client_blocked(self):
        self.employee.is_active = False
        self.employee.save()
        ids = lambda res: {m["id"] for m in res.data["results"]}
        self.assertEqual(ids(self.as_user(self.manager).get(self.URL)), {self.manager.id})
        self.assertEqual(ids(self.as_user(self.admin).get(self.URL)), {self.manager.id, self.employee.id})
        self.assertEqual(ids(self.as_user(self.admin).get(self.URL + "?active=false")), {self.employee.id})
        self.assertEqual(self.as_user(self.client_user).get(self.URL).status_code, 403)

    def test_admin_edits_and_deactivates_no_delete(self):
        api = self.as_user(self.admin)
        url = f"{self.URL}{self.employee.id}/"
        res = api.patch(url, {"can_assign_tasks": True, "designation": " Lead ", "password": "ignored"}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.employee.refresh_from_db()
        self.assertEqual((self.employee.can_assign_tasks, self.employee.designation), (True, "Lead"))
        self.assertTrue(self.employee.check_password(PWD))  # password not changed by PATCH
        self.assertEqual(api.patch(url, {"is_active": False}, format="json").status_code, 200)
        login = self.api.post("/api/auth/login/", {"portal": "team", "identifier": "9000000002", "password": PWD},
                              format="json")
        self.assertEqual(login.status_code, 400)
        self.assertEqual(api.delete(url).status_code, 405)

    def test_admin_and_client_users_not_reachable(self):
        api = self.as_user(self.admin)
        self.assertEqual(api.patch(f"{self.URL}{self.admin.id}/", {"is_active": False}, format="json").status_code, 404)
        self.assertEqual(api.patch(f"{self.URL}{self.client_user.id}/", {"is_active": False}, format="json").status_code, 404)
