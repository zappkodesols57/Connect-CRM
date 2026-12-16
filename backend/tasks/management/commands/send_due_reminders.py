from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from tasks.models import Notification, Stage, Task


WINDOWS = [
    ("1h", timedelta(hours=1), "1 hour"),
    ("5h", timedelta(hours=5), "5 hours"),
    ("24h", timedelta(hours=24), "1 day"),
]


class Command(BaseCommand):
    help = "Send due-date reminder notifications (1 day, 5 hours, 1 hour before due_at) for unsubmitted tasks."

    def handle(self, *args, **options):
        now = timezone.now()
        qs = Task.objects.filter(
            client__is_active=True,
            stage__in=[Stage.ASSIGNED, Stage.WORKING, Stage.CHANGES],
            due_at__isnull=False,
            due_at__gt=now,
        ).prefetch_related("assignees")

        created = 0
        for t in qs:
            remaining = t.due_at - now
            for code, delta, label in WINDOWS:
                if remaining <= delta:
                    text = f"Reminder ({label} left): {t.title} is due soon"
                    for u in t.assignees.all():
                        if not Notification.objects.filter(user=u, task=t, kind=f"due_{code}").exists():
                            Notification.objects.create(user=u, task=t, kind=f"due_{code}", text=text)
                            created += 1
                    break
        self.stdout.write(f"Sent {created} due-date reminder(s).")
