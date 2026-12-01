from django.urls import path
from . import views

app_name = "portal"

urlpatterns = [
    path("login/", views.PortalLoginView.as_view(), name="login"),
    path("logout/", views.PortalLogoutView.as_view(), name="logout"),
    path("", views.admin_dashboard, name="admin_dashboard"),
    path("clients/", views.client_list, name="client_list"),
    path("clients/new/", views.client_create, name="client_create"),
    path("clients/<int:pk>/edit/", views.client_edit, name="client_edit"),
    path("calendar/admin/", views.admin_calendar_list, name="admin_calendar_list"),
    path("calendar/team/", views.team_calendar_list, name="team_calendar_list"),
    path("calendar/new/", views.calendar_create, name="calendar_create"),
    path("calendar/<int:pk>/", views.calendar_detail, name="calendar_detail"),
    path("calendar/<int:pk>/edit/", views.calendar_edit, name="calendar_edit"),
]
