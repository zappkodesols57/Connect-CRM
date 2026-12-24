"""All API routes live under /api/. The React app is served separately (Vite dev / nginx)."""
from django.contrib import admin
from django.http import JsonResponse
from django.urls import path

from accounts import views as acc
from chat import views as chat
from clients import views as cl
from tasks import views as tk
from tasks.search import search

api = [
    # auth & users
    path("health/", lambda r: JsonResponse({"ok": True})),
    path("auth/csrf/", acc.csrf),
    path("auth/login/", acc.login_view),
    path("auth/logout/", acc.logout_view),
    path("auth/me/", acc.me),
    path("users/", acc.UsersView.as_view()),
    path("users/<int:pk>/", acc.user_update),
    path("designations/", acc.DesignationsView.as_view()),
    path("teams/", acc.TeamsView.as_view()),
    # clients & calendar imports
    path("clients/", cl.ClientsView.as_view()),
    path("clients/import-template/", cl.import_template),
    path("clients/industry-events/", cl.industry_events),
    path("clients/<int:pk>/", cl.ClientDetailView.as_view()),
    path("clients/<int:pk>/overview/", cl.client_overview),
    path("clients/<int:pk>/calendars/", cl.client_calendars),
    path("clients/<int:pk>/logo/", cl.client_logo),
    path("clients/<int:pk>/files/", cl.client_files),
    path("client-files/<int:pk>/", cl.client_file_item),
    path("clients/<int:pk>/generate-calendar/", cl.generate_calendar),
    path("clients/<int:pk>/export-calendar/", cl.export_calendar),
    path("calendar-imports/", cl.import_calendar),
    path("calendar-imports/<int:pk>/", cl.calendar_import_item),
    # calendar, tasks, workflow
    path("calendar/", tk.calendar_month),
    path("tasks/", tk.TasksView.as_view()),
    path("tasks/rejected/", tk.rejected_tasks),
    path("tasks/<int:pk>/", tk.TaskDetailView.as_view()),
    path("tasks/<int:pk>/transition/", tk.transition),
    path("tasks/<int:pk>/events/", tk.events),
    path("tasks/<int:pk>/links/", tk.add_link),
    path("task-links/<int:pk>/", tk.delete_link),
    path("tasks/<int:pk>/media/", tk.upload_media),
    path("media/<int:pk>/", tk.media_item),
    path("tasks/<int:pk>/timer/<str:op>/", tk.timer),
    path("tasks/<int:pk>/time/", tk.TimeView.as_view()),
    path("time-entries/<int:pk>/", tk.time_entry),
    path("tasks/<int:pk>/comments/", tk.CommentsView.as_view()),
    path("comments/<int:pk>/", tk.comment_item),
    path("queues/<str:name>/", tk.queue),
    path("dashboard/", tk.dashboard),
    path("counts/", tk.quick_counts),
    path("live/", tk.live),
    path("search/", search),
    path("notifications/", tk.notifications),
    path("notifications/read/", tk.notifications_read),
    # client portal
    path("portal/review/", tk.portal_review),
    path("portal/review/<int:pk>/<str:decision>/", tk.portal_decide),
    # team chat (internal only)
    path("chat/channels/", chat.channels),
    path("chat/channels/<int:pk>/messages/", chat.messages),
    path("chat/channels/<int:pk>/read/", chat.mark_read),
    path("chat/attachments/<int:pk>/", chat.attachment),
    path("chat/messages/<int:pk>/", chat.message_item),
    path("chat/messages/<int:pk>/react/", chat.react),
]

urlpatterns = [path("admin/", admin.site.urls)] + [path(f"api/{p.pattern}", p.callback, name=p.name) for p in api]
