"""Calendar generation: turn a client's monthly deliverables into dated calendar slots."""

import calendar as pycal
import datetime

from django.db import transaction

from clients.models import Client

from .models import CalendarItem, MonthlyCalendar

MONTH_NAMES = [pycal.month_name[i] for i in range(1, 13)]  # January..December
WEEK_DAYS = ("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN")  # same order as date.weekday()

# Deliverable format -> calendar item format
FORMAT_MAP = {
    "POST": "IMAGE",
    "CAROUSEL": "CAROUSEL",
    "REEL": "REEL",
    "STORY": "STORY",
    "VIDEO": "VIDEO",
    "SHORT": "SHORT",
}
DUE_DAYS_BEFORE = 2
DEFAULT_TIME = "11:00 AM"


class GenerateError(Exception):
    """A readable reason why the calendar cannot be generated."""


def month_name(month):
    """Accept 1-12 or a month name ("dec", "December"); return the full English name."""
    if isinstance(month, int) or (isinstance(month, str) and month.strip().isdigit()):
        number = int(month)
        if 1 <= number <= 12:
            return MONTH_NAMES[number - 1]
        raise GenerateError("Month must be between 1 and 12.")
    text = str(month or "").strip().lower()
    for name in MONTH_NAMES:
        if text and (name.lower() == text or name.lower()[:3] == text[:3]):
            return name
    raise GenerateError("Unknown month.")


def _spread(count, dates):
    """Pick `count` dates spread evenly over `dates` (repeats allowed when count > len(dates))."""
    if count <= 0 or not dates:
        return []
    return [dates[(i * len(dates)) // count] for i in range(count)]


def _interleave(slots_by_key):
    """Round-robin the slot lists so the same format does not bunch together on one date."""
    out = []
    queues = [list(v) for v in slots_by_key if v]
    while queues:
        for q in list(queues):
            out.append(q.pop(0))
            if not q:
                queues.remove(q)
    return out


def build_slots(client, year, month_number):
    """Return a list of (date, platform, item_format), sorted by date. Pure: no database writes."""
    days_in_month = pycal.monthrange(year, month_number)[1]
    all_dates = [datetime.date(year, month_number, d) for d in range(1, days_in_month + 1)]
    wanted = {d.strip().upper() for d in (client.posting_days or "").split(",") if d.strip()}
    posting_dates = [d for d in all_dates if WEEK_DAYS[d.weekday()] in wanted] or all_dates

    per_deliverable = []
    for deliverable in client.deliverables.all():
        if deliverable.count_per_month <= 0:
            continue
        item_format = FORMAT_MAP[deliverable.format]
        # Stories go out daily, so they use every day of the month; the rest follow the posting days.
        dates = all_dates if deliverable.format == "STORY" else posting_dates
        per_deliverable.append(
            [(d, deliverable.platform, item_format) for d in _spread(deliverable.count_per_month, dates)]
        )

    # Stable sort keeps the interleaved order within one date.
    return sorted(_interleave(per_deliverable), key=lambda slot: slot[0])


@transaction.atomic
def generate_calendar(client: Client, year: int, month):
    """Create the client's calendar for that month with one DRAFT item per deliverable slot.

    Refuses when the calendar already has items, so running it twice never makes duplicates.
    """
    name = month_name(month)
    month_number = MONTH_NAMES.index(name) + 1
    if not 2000 <= int(year) <= 2100:
        raise GenerateError("Year looks wrong.")
    if not client.deliverables.filter(count_per_month__gt=0).exists():
        raise GenerateError("This client has no monthly deliverables. Add them in onboarding first.")

    cal, _ = MonthlyCalendar.objects.select_for_update().get_or_create(
        client=client, month=name, year=year,
        defaults={"title": f"{client.name} - {name} {year}"},
    )
    if cal.items.exists():
        raise GenerateError(f"{name} {year} already has {cal.items.count()} items for this client.")

    cal.target_creatives = client.target_creatives
    cal.target_reels = client.target_reels
    cal.target_stories = client.target_stories
    cal.save(update_fields=["target_creatives", "target_reels", "target_stories", "updated_at"])

    time_text = client.posting_time.strftime("%I:%M %p") if client.posting_time else DEFAULT_TIME
    items = [
        CalendarItem(
            calendar=cal,
            sr_no=index,
            scheduled_date=day,
            scheduled_time=time_text,
            day_of_week=day.strftime("%A"),
            platform=platform,
            format=item_format,
            media_type="video" if item_format in ("REEL", "VIDEO", "SHORT") else "image",
            status="DRAFT",
            due_date=day - datetime.timedelta(days=DUE_DAYS_BEFORE),
        )
        for index, (day, platform, item_format) in enumerate(build_slots(client, int(year), month_number), start=1)
    ]
    CalendarItem.objects.bulk_create(items)
    return cal
