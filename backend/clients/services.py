"""Saving a parsed Excel calendar as tasks (used by the API and the demo seed)."""
from datetime import datetime, time

from django.core.files.base import File
from django.db import transaction
from django.utils import timezone

from tasks.models import Task, TaskEvent

from .models import CalendarImport, Client


@transaction.atomic
def commit_import(parsed, fileobj, file_name, year, month, platform, user, client=None, new_client_name=""):
    if not client:
        client = Client.objects.filter(name__iexact=new_client_name).first() or Client.objects.create(name=new_client_name)
    imp = CalendarImport.objects.filter(client=client, year=year, month=month).first()
    if imp:
        imp.tasks.all().delete()  # re-import replaces that month's imported items
        imp.file.delete(save=False)
    else:
        imp = CalendarImport(client=client, year=year, month=month)
    imp.source = "excel"
    imp.file_name = file_name[:255]
    imp.file.save(file_name, File(fileobj), save=False)
    imp.title = (parsed.title or "")[:255]
    imp.default_platform = platform
    imp.item_count = len(parsed.rows)
    imp.events = parsed.events
    imp.columns = parsed.columns
    imp.warnings = parsed.warnings + parsed.skipped
    imp.imported_by = user
    imp.save()

    tz = timezone.get_current_timezone()
    for r in parsed.rows:
        visuals = r.visuals
        if r.reference and not r.reference.startswith(("http://", "https://")):
            visuals = (visuals + "\n\nReference: " + r.reference).strip()
        t = Task.objects.create(
            client=client, calendar_import=imp, title=r.title[:200], description=r.content, caption=r.caption,
            platform=r.platform, content_type=r.content_type, stage=r.stage, client_approved=r.client_approved,
            post_at=timezone.make_aware(datetime.combine(r.date, time(10, 0)), tz),
            sr=r.sr[:20], occasion=r.occasion[:120], purpose=r.purpose[:255], visuals=visuals,
            sheet_status=r.sheet_status[:60], source_row=r.row, created_by=user)
        TaskEvent.objects.create(task=t, actor=user, action="import", to_stage=t.stage,
                                 note=f"Imported from {imp.file_name} (row {r.row})", round=1)
        if r.reference.startswith(("http://", "https://")):
            t.links.create(url=r.reference[:1000], title="Reference (from sheet)", added_by=user)
    return imp
