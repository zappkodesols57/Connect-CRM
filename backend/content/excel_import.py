"""Read the team's monthly calendar sheet (.xlsx) into calendar items.

The team's sheets are not tidy: the same data sits in different columns from sheet to sheet, and some columns
have no header. So each cell is read like this:
  1. "DONE" / "PENDING" anywhere  -> status
  2. an http(s) link               -> reference_url (first link only)
  3. otherwise, the column header  -> the matching field (see HEADER_FIELDS)
  4. text under no known header    -> added to visual_brief as a note
"""

import datetime
import re
import zipfile
from dataclasses import dataclass, field

from django.db import transaction
from openpyxl import load_workbook

from clients.models import ClientDeliverable

from .models import CalendarItem, MonthlyCalendar
from .services import MONTH_NAMES

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_UNZIPPED_BYTES = 60 * 1024 * 1024  # an .xlsx is a zip: refuse "zip bombs" before openpyxl expands them
MAX_ZIP_RATIO = 100
MAX_COLS = 60
MAX_ROWS = 400
HEADER_SCAN_ROWS = 40

# header text (lower case, spaces squeezed) -> item field
HEADER_FIELDS = {
    "sr. no": "sr_no", "sr no": "sr_no", "sr.no": "sr_no",
    "date": "scheduled_date",
    "days": "day_of_week", "day": "day_of_week",
    "speacial day": "special_day", "special day": "special_day",
    "content pillar": "content_pillar",
    "type": "format",
    "content": "content",
    "script": "reel_bytes_script", "reel bytes": "reel_bytes_script",
    "visual": "visual_brief",
    "refrance": "reference_url", "reference": "reference_url", "link /referance": "reference_url",
    "link / reference": "reference_url", "link": "reference_url",
    "caption": "caption",
    "hashtags": "hashtags",
    "changes": "suggestion",
    "status": "status",
}
IGNORED_HEADERS = {"calandars plan by prerna"}

FORMAT_WORDS = [  # checked in this order, on the lower-case Type text
    ("carousel", "CAROUSEL"), ("crousel", "CAROUSEL"), ("carousal", "CAROUSEL"),
    ("story", "STORY"), ("stories", "STORY"),
    ("short", "SHORT"),
    ("reel", "REEL"),
    ("video", "VIDEO"),
    ("image", "IMAGE"), ("post", "IMAGE"), ("static", "IMAGE"), ("creative", "IMAGE"),
]
STATUS_WORDS = {"DONE": "PUBLISHED", "POSTED": "PUBLISHED", "PENDING": "IN_PROGRESS"}
EMPTY_STATUS = "DRAFT"

# "Content count" block at the top of the sheet -> deliverable format
COUNT_WORDS = {"creatives": "POST", "creative": "POST", "reel": "REEL", "reels": "REEL", "stories": "STORY", "story": "STORY"}

URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)
TEXT_LIMITS = {"special_day": 255, "content_pillar": 150, "day_of_week": 20}


class SheetImportError(Exception):
    """A readable reason why the whole file cannot be imported."""


@dataclass
class ParsedSheet:
    sheet: str
    rows: list = field(default_factory=list)        # dicts of item fields
    errors: list = field(default_factory=list)      # {"row": n, "message": "..."}
    counts: dict = field(default_factory=dict)      # {"POST": 20, "REEL": 10, "STORY": 30}


def _norm(text):
    return re.sub(r"\s+", " ", str(text or "")).strip().lower()


def _text(value):
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()


def open_workbook(uploaded):
    """Open an uploaded .xlsx safely (size + type checked). Returns the workbook."""
    name = (getattr(uploaded, "name", "") or "").lower()
    if not name.endswith(".xlsx"):
        raise SheetImportError("Upload an Excel .xlsx file.")
    size = getattr(uploaded, "size", None)
    if size is None:  # a plain file object (management command)
        uploaded.seek(0, 2)
        size = uploaded.tell()
        uploaded.seek(0)
    if size > MAX_FILE_BYTES:
        raise SheetImportError("File is larger than 10 MB.")
    _check_zip(uploaded, size)
    try:
        return load_workbook(uploaded, read_only=False, data_only=True)
    except Exception:  # openpyxl raises many kinds for a broken file
        raise SheetImportError("Could not read this Excel file. Save it again as .xlsx and retry.")


def _check_zip(uploaded, size):
    try:
        with zipfile.ZipFile(uploaded) as archive:
            unzipped = sum(info.file_size for info in archive.infolist())
    except zipfile.BadZipFile:
        raise SheetImportError("Could not read this Excel file. Save it again as .xlsx and retry.")
    finally:
        uploaded.seek(0)
    if unzipped > MAX_UNZIPPED_BYTES or (size and unzipped / size > MAX_ZIP_RATIO):
        raise SheetImportError("This Excel file is too large inside. Remove extra sheets or images and retry.")


def sheet_names(workbook):
    return [ws.title for ws in workbook.worksheets]


def _find_header(ws):
    for row in ws.iter_rows(min_row=1, max_row=HEADER_SCAN_ROWS, max_col=MAX_COLS):
        texts = [_norm(c.value) for c in row if c.value not in (None, "")]
        if any(t.startswith("sr") for t in texts) and "date" in texts:
            return row[0].row, {c.column: _norm(c.value) for c in row if c.value not in (None, "")}
    return None, {}


def _read_counts(ws, header_row):
    counts = {}
    for row in ws.iter_rows(min_row=1, max_row=header_row - 1, max_col=MAX_COLS):
        cells = [c for c in row if c.value not in (None, "")]
        for i, cell in enumerate(cells[:-1]):
            fmt = COUNT_WORDS.get(_norm(cell.value))
            if fmt:
                number = re.match(r"\d+", _text(cells[i + 1].value))
                if number:
                    counts[fmt] = counts.get(fmt, 0) + int(number.group())
    return counts


def _to_format(text):
    low = _norm(text)
    for word, fmt in FORMAT_WORDS:
        if word in low:
            return fmt
    return None


def _to_date(value):
    if isinstance(value, datetime.datetime):
        return value.date()
    if isinstance(value, datetime.date):
        return value
    text = _text(value)
    for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d", "%d.%m.%Y"):
        try:
            return datetime.datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def parse_sheet(workbook, sheet, year, month_number):
    """Read one sheet. Rows outside the month, without a date or with an unknown Type become errors."""
    match = [n for n in sheet_names(workbook) if n == sheet] or [
        n for n in sheet_names(workbook) if _norm(n) == _norm(sheet)  # sheet names often have stray spaces
    ]
    if not match:
        raise SheetImportError(f'Sheet "{sheet}" is not in this file.')
    sheet = match[0]
    ws = workbook[sheet]
    header_row, headers = _find_header(ws)
    if header_row is None:
        raise SheetImportError('Header row not found. The sheet needs a row with "Sr. No" and "Date".')

    parsed = ParsedSheet(sheet=sheet, counts=_read_counts(ws, header_row))
    seen_type = False
    columns = {}
    for col, head in sorted(headers.items()):
        if head in IGNORED_HEADERS:
            continue
        target = HEADER_FIELDS.get(head)
        if target == "format":  # only the first "Type" column is the post type
            if seen_type:
                continue
            seen_type = True
        if target:
            columns[col] = target

    for row in ws.iter_rows(min_row=header_row + 1, max_row=header_row + MAX_ROWS, max_col=MAX_COLS):
        cells = [c for c in row if c.value not in (None, "")]
        if not cells:
            continue
        row_no = row[0].row
        item, notes = {}, []
        for cell in cells:
            text = _text(cell.value)
            target = columns.get(cell.column)
            if text.upper() in STATUS_WORDS:
                item["status"] = STATUS_WORDS[text.upper()]
                continue
            if target in ("scheduled_date", "sr_no"):
                item[target] = cell.value
                continue
            link = URL_RE.fullmatch(text)
            if link and not item.get("reference_url"):
                item["reference_url"] = text[:1000]
                continue
            if target and target not in ("status", "reference_url"):
                item[target] = text
            else:
                notes.append(text)

        day = _to_date(item.pop("scheduled_date", None))
        if day is None:
            parsed.errors.append({"row": row_no, "message": "Date missing or not a date."})
            continue
        if (day.year, day.month) != (year, month_number):
            parsed.errors.append({"row": row_no, "message": f"Date {day:%d/%m/%Y} is not in {MONTH_NAMES[month_number - 1]} {year}."})
            continue
        fmt = _to_format(item.get("format"))
        if fmt is None:
            parsed.errors.append({"row": row_no, "message": f'Unknown Type "{item.get("format", "")}".'})
            continue

        item.pop("sr_no", None)  # numbers are given again in date order
        item["scheduled_date"] = day
        item["format"] = fmt
        item["day_of_week"] = day.strftime("%A")
        item.setdefault("status", EMPTY_STATUS)
        if notes:
            item["visual_brief"] = "\n".join(filter(None, [item.get("visual_brief", ""), *notes]))
        for key, limit in TEXT_LIMITS.items():
            if key in item:
                item[key] = item[key][:limit]
        item["_row"] = row_no
        parsed.rows.append(item)

    parsed.rows.sort(key=lambda r: (r["scheduled_date"], r["_row"]))
    return parsed


def preview(parsed):
    """JSON-safe preview rows for the frontend."""
    out = []
    for i, row in enumerate(parsed.rows, start=1):
        data = {k: v for k, v in row.items() if not k.startswith("_")}
        data["scheduled_date"] = row["scheduled_date"].isoformat()
        data["sr_no"] = i
        data["row"] = row["_row"]
        out.append(data)
    return out


@transaction.atomic
def save_import(parsed, client, year, month_number, platform, replace=False, set_deliverables=False):
    """Write the parsed rows as the client's calendar for that month.

    replace=False refuses when the month already has items, so an import never doubles a calendar.
    set_deliverables=True copies the sheet's "Content count" into the client's deliverables for that platform.
    """
    name = MONTH_NAMES[month_number - 1]
    cal, _ = MonthlyCalendar.objects.select_for_update().get_or_create(
        client=client, month=name, year=year, defaults={"title": f"{client.name} - {name} {year}"},
    )
    existing = cal.items.count()
    if existing and not replace:
        raise SheetImportError(f"{name} {year} already has {existing} items for this client. Send replace=true to overwrite.")
    if existing:
        cal.items.all().delete()

    if set_deliverables and parsed.counts:
        for fmt, count in parsed.counts.items():
            ClientDeliverable.objects.update_or_create(
                client=client, platform=platform, format=fmt, defaults={"count_per_month": count}
            )
        client.target_creatives = parsed.counts.get("POST", client.target_creatives)
        client.target_reels = parsed.counts.get("REEL", client.target_reels)
        client.target_stories = parsed.counts.get("STORY", client.target_stories)
        client.save(update_fields=["target_creatives", "target_reels", "target_stories", "updated_at"])

    cal.target_creatives = parsed.counts.get("POST", client.target_creatives)
    cal.target_reels = parsed.counts.get("REEL", client.target_reels)
    cal.target_stories = parsed.counts.get("STORY", client.target_stories)
    cal.save(update_fields=["target_creatives", "target_reels", "target_stories", "updated_at"])

    time_text = client.posting_time.strftime("%I:%M %p") if client.posting_time else "11:00 AM"
    items = []
    for i, row in enumerate(parsed.rows, start=1):
        data = {k: v for k, v in row.items() if not k.startswith("_")}
        items.append(CalendarItem(
            calendar=cal, sr_no=i, platform=platform, scheduled_time=time_text,
            media_type="video" if data["format"] in ("REEL", "VIDEO", "SHORT") else "image",
            due_date=data["scheduled_date"] - datetime.timedelta(days=2),
            **data,
        ))
    CalendarItem.objects.bulk_create(items)
    return cal
