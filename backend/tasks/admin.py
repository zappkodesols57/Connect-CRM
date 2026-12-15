from django.contrib import admin

from .models import Deliverable, Task, TaskComment, TaskEvent, TimeEntry


class EventInline(admin.TabularInline):
    model = TaskEvent
    extra = 0
    readonly_fields = ("action", "from_stage", "to_stage", "actor", "note", "round", "created_at")


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("code", "title", "client", "stage", "round", "post_at", "due_at")
    list_filter = ("stage", "client", "platform", "content_type")
    search_fields = ("title",)
    inlines = [EventInline]


admin.site.register([Deliverable, TaskComment, TimeEntry])
