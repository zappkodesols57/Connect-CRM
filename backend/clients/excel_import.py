"""Reads a client's monthly content calendar (.xlsx) into task rows.

Built around the agency's real sheets (Nelson / Fanchat, Dec 2026):
- Row 1 is a title ("Nelson December Calendar"); the header row is found automatically.
- Column names vary ("content / script", "refrence", two "status" columns …) → matched by aliases.
- Dates 1–12 were typed dd/mm but Excel stored them as mm/dd (1 Dec → 12 Jan). They are fixed using
  the selected month and checked against the "day" column.
- Dates 13–31 are text ("13-12-2026").
- One date can have several rows (merged date cell): rows with no date belong to the date above.
"""
from __future__ import annotations

import calendar
import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from openpyxl import load_workbook

ALIASES = {
    "sr": ["sr", "sr no", "sr.", "s.no", "sno", "no", "#"],
    "date": ["date", "post date", "posting date"],
    "day": ["day", "days", "weekday"],
    "occasion": ["occasion", "festival", "event", "special day", "speacial day"],
    "title": ["title", "task title", "post title", "heading"],
    "platform": ["account", "platform", "platforms", "channel", "handle"],
    "type": ["content type", "type", "format", "post type"],
    "task_type": ["task type", "team", "department"],
    "purpose": ["purpose", "objective", "goal", "pillar", "theme"],
    "content": ["description", "desc", "brief", "content / script", "content/script", "content", "script", "copy", "content script"],
    "visuals": ["visuals", "visual", "design", "design notes", "creative notes", "notes"],
    "reference": ["reference", "reference url", "refrence", "ref", "references", "link"],
    "image_url": ["image url", "image url (drive)", "images url", "drive link", "drive url", "media url"],
    "caption": ["caption", "captions"],
    "status": ["status", "progress"],
    "assignee": ["assignee", "assigned to", "designer", "editor", "owner"],
}
WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]  # date.weekday()


class ImportError_(ValueError):
    pass


def norm(v) -> str:
    return re.sub(r"\s+", " ", str("" if v is None else v).lower()).strip()


def compact(v) -> str:
    return re.sub(r"[^a-z0-9#]", "", norm(v))


def is_alias(cell, names) -> bool:
    c = compact(cell)
    return bool(c) and any(compact(n) == c for n in names)


def has_value(v) -> bool:
    return v is not None and str(v).strip() != ""


def find_header(rows) -> int:
    for i, row in enumerate(rows[:15]):
        if any(is_alias(c, ALIASES["date"]) for c in row) and any(is_alias(c, ALIASES["content"]) or is_alias(c, ALIASES["type"]) for c in row):
            return i
    return -1


def map_columns(header, body):
    idx, used = {}, {}
    for fld, names in ALIASES.items():
        hits = [i for i, c in enumerate(header) if is_alias(c, names)]
        if not hits:
            continue
        # Several columns with the same name (Fanchat has two "status"): take the one with data
        best = max(hits, key=lambda i: sum(1 for r in body if i < len(r) and has_value(r[i])))
        filled = sum(1 for r in body if best < len(r) and has_value(r[best]))
        if filled == 0 and fld != "date":
            continue  # empty column (Nelson's "account") counts as missing
        idx[fld] = best
        used[fld] = str(header[best]).strip()
    return idx, used


def _valid(y, m, d):
    return 1 <= m <= 12 and 1 <= d <= calendar.monthrange(y, m)[1]


def date_candidates(v):
    """Possible (y, m, d, swapped) readings of a date cell."""
    if isinstance(v, (datetime, date)):
        y, m, d = v.year, v.month, v.day
        out = [(y, m, d, False)]
        if d <= 12:
            out.append((y, d, m, True))  # typed dd/mm, stored as mm/dd
        return out
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        dt = datetime(1899, 12, 30) + timedelta(days=round(v))
        return date_candidates(dt)
    s = str(v or "").strip()
    if not s:
        return []
    mt = re.match(r"^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})", s)
    if mt:
        return [(int(mt[1]), int(mt[2]), int(mt[3]), False)]
    mt = re.match(r"^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$", s)
    if mt:
        y = int(mt[3]) + (2000 if len(mt[3]) == 2 else 0)
        a, b = int(mt[1]), int(mt[2])
        out = [(y, b, a, False)]
        if a <= 12 and b <= 31:
            out.append((y, a, b, True))
        return out
    for fmt in ("%d %b %Y", "%d %B %Y", "%B %d, %Y", "%b %d, %Y", "%d-%b-%Y"):
        try:
            dt = datetime.strptime(s, fmt)
            return [(dt.year, dt.month, dt.day, False)]
        except ValueError:
            pass
    return []


def pick_date(v, day_name, year, month):
    cands = [c for c in date_candidates(v) if _valid(c[0], c[1], c[2])]
    if not cands:
        return None
    wd = WEEKDAYS.index(norm(day_name)) if norm(day_name) in WEEKDAYS else -1

    def score(c):
        y, m, d, _ = c
        s = 2 if (m == month and y == year) else 1 if m == month else 0
        if wd >= 0 and date(y, m, d).weekday() == wd:
            s += 2
        return s

    best = sorted(cands, key=score, reverse=True)[0]
    y, m, d, swapped = best
    return {"date": date(y, m, d), "swapped": swapped, "weekday_ok": wd < 0 or date(y, m, d).weekday() == wd}


def normalise_type(v) -> str | None:
    """None = a word we don't know. Empty cells count as a post."""
    s = norm(v)
    if not s:
        return "post"
    for pat, out in ((r"caro|crou|cruse|slide", "carousel"), (r"reel", "reel"), (r"story|stories", "story"), (r"short", "short"),
                     (r"video|yt", "video"), (r"blog|article", "blog"), (r"banner", "banner"), (r"offer", "offer"),
                     (r"post|image|static|creative|graphic|photo|picture|gif", "post")):
        if re.search(pat, s):
            return out
    return None


def normalise_platform(v, fallback: str | None) -> str | None:
    s = norm(v)
    for pat, out in ((r"insta|^ig\b", "ig"), (r"face|^fb\b|meta", "fb"), (r"you ?tube|^yt\b", "yt"),
                     (r"linked ?in|^li\b", "li"), (r"pinterest|^pi\b", "pi"),
                     (r"google|gmb|gbp|business", "gb"), (r"web|blog|site", "wb")):
        if re.search(pat, s):
            return out
    return fallback


def sheet_status_to_stage(v) -> tuple[str, bool]:
    """Sheet status → (stage, client_approved).

    Assumption (confirm with the agency): "Done" = creative finished and approved, ready to post.
    "Pending"/empty = not started yet (Task created, needs assignment).
    """
    s = norm(v)
    if not s:
        return "created", False
    if re.search(r"post(ed)?$|publish|live|uploaded", s):
        return "posted", True
    if re.search(r"done|complete|approved|final|ready|scheduled", s):
        return "client_approval", True
    if re.search(r"client", s):
        return "client_approval", False
    if re.search(r"change|rework|revis|reject", s):
        return "changes_requested", False
    if re.search(r"review", s):
        return "approval_1", False
    return "created", False


LABELLED = re.compile(r"(?:creative headline|question for creative|main heading|main text|hook|slide 1)\s*:?\s*\n*\s*\"?([^\n\"]{6,})", re.I)


def make_title(content: str, caption: str, ctype: str) -> str:
    def pick(txt):
        t = (txt or "").replace("**", "").replace("\r", "")
        m = LABELLED.search(t)
        if m:
            return m.group(1)
        t = re.sub(r"^(comment|script|caption)\s*:\s*", "", t, flags=re.I)
        return next((ln.strip() for ln in t.split("\n") if len(ln.strip()) > 3), "")

    title = pick(content) or pick(caption) or ctype.title()
    title = title.strip("\"“”' ").strip()
    return title[:137].rstrip() + "…" if len(title) > 140 else title


@dataclass
class ParsedRow:
    row: int
    date: date
    platform: str
    content_type: str
    title: str
    stage: str
    client_approved: bool
    sr: str = ""
    occasion: str = ""
    purpose: str = ""
    content: str = ""
    caption: str = ""
    visuals: str = ""
    reference: str = ""
    sheet_status: str = ""


@dataclass
class ParseResult:
    title: str | None
    suggested_client_name: str | None
    rows: list[ParsedRow] = field(default_factory=list)
    events: dict = field(default_factory=dict)
    warnings: list = field(default_factory=list)
    skipped: list = field(default_factory=list)  # rows with an error; the API refuses the file until they are fixed
    columns: dict = field(default_factory=dict)
    fixed_dates: int = 0
    month_in_file: str | None = None  # most dates belong to this month, not to the selected one


# Every calendar needs these columns: (name shown to the user, fields that satisfy it)
REQUIRED = [("Date", ["date"]), ("Content type", ["type"]), ("Content / script or Title", ["content", "title"])]
MONTH_WORDS = r"\b(january|february|march|april|may|june|july|august|september|october|november|december|calend[ae]r|content|plan|\d{4})\b"


def parse_rows(rows, year: int, month: int, default_platform: str = "ig") -> ParseResult:
    """month is 1–12."""
    h = find_header(rows)
    if h < 0:
        raise ImportError_("Couldn’t find the header row. The sheet needs the columns Date, Content type and Content.")
    missing = [label for label, fields in REQUIRED if not any(is_alias(c, ALIASES[f]) for f in fields for c in rows[h])]
    if missing:
        raise ImportError_(f"Missing column: {', '.join(missing)}. Add it to row {h + 1}, or start from the template.")
    title = next((str(c).strip() for r in rows[:h] for c in r if c is not None and len(str(c).strip()) > 2), None)
    suggested = re.sub(r"\s{2,}", " ", re.sub(MONTH_WORDS, "", title or "", flags=re.I)).strip() or None

    body = rows[h + 1:]
    idx, used = map_columns(rows[h], body)

    def get(r, f):
        i = idx.get(f)
        return r[i] if i is not None and i < len(r) else None

    def text(r, f):
        v = get(r, f)
        return "" if v is None else str(v).replace("\r\n", "\n").replace("\r", "\n").strip()

    res = ParseResult(title=title, suggested_client_name=suggested, columns=used)
    current = None
    other_months = Counter()
    unknown_platforms = set()
    for i, r in enumerate(body):
        row_no = h + 2 + i
        has_content = any(text(r, f) for f in ("title", "content", "caption", "type", "visuals"))
        cell = get(r, "date")
        if has_value(cell):
            picked = pick_date(cell, text(r, "day"), year, month)
            if not picked:
                res.skipped.append({"row": row_no, "message": f"Couldn’t read the date “{cell}”."})
                current = None
                continue
            if picked["swapped"]:
                res.fixed_dates += 1
            if not picked["weekday_ok"]:
                res.warnings.append({"row": row_no, "message": f"Date {picked['date']:%d/%m/%Y} doesn’t match the day “{text(r, 'day')}”. Please check."})
            current = {"date": picked["date"], "occasion": text(r, "occasion")}
        elif current and text(r, "occasion") and not current["occasion"]:
            current["occasion"] = text(r, "occasion")

        if not has_content:
            continue
        if not current:
            res.skipped.append({"row": row_no, "message": "Row has content but no date above it."})
            continue
        if (current["date"].year, current["date"].month) != (year, month):
            other_months[current["date"].strftime("%B %Y")] += 1
            res.skipped.append({"row": row_no, "message": f"Date {current['date']:%d/%m/%Y} is not in {date(year, month, 1):%B %Y}."})
            continue

        ctype = normalise_type(text(r, "type"))
        if not ctype:
            res.skipped.append({"row": row_no, "message": f"Unknown content type “{text(r, 'type')}”. Use Post, Reel, Carousel, Story, Video, Short, Blog, Banner or Offer."})
            continue
        if text(r, "platform") and not normalise_platform(text(r, "platform"), None):
            unknown_platforms.add(text(r, "platform"))
        content, caption, status = text(r, "content"), text(r, "caption"), text(r, "status")
        explicit_title = text(r, "title")
        stage, approved = sheet_status_to_stage(status)
        ref_parts = [x for x in [text(r, "reference"), text(r, "image_url")] if x]
        visual_parts = [text(r, "visuals")] if text(r, "visuals") else []
        if text(r, "task_type"):
            visual_parts.append(f"Team / Task Type: {text(r, 'task_type')}")
        if text(r, "assignee"):
            visual_parts.append(f"Assignee: {text(r, 'assignee')}")
        mapped_cols = set(idx.values())
        for ci, cell_val in enumerate(r):
            if ci not in mapped_cols and has_value(cell_val):
                col_name = str(rows[h][ci] or f"Column {ci + 1}").strip()
                visual_parts.append(f"{col_name}: {str(cell_val).strip()}")
        res.rows.append(ParsedRow(
            row=row_no, date=current["date"], platform=normalise_platform(text(r, "platform"), default_platform),
            content_type=ctype, title=explicit_title or make_title(content, caption, ctype), stage=stage, client_approved=approved,
            sr=text(r, "sr"), occasion=current["occasion"], purpose=text(r, "purpose"), content=content,
            caption=caption, visuals="\n".join(visual_parts), reference="\n".join(ref_parts), sheet_status=status,
        ))

    # an occasion written on any row of a date applies to the whole date
    for pr in res.rows:
        if pr.occasion:
            res.events[pr.date.isoformat()] = pr.occasion
    for pr in res.rows:
        if not pr.occasion and pr.date.isoformat() in res.events:
            pr.occasion = res.events[pr.date.isoformat()]

    if other_months and other_months.most_common(1)[0][1] > len(res.rows):
        res.month_in_file = other_months.most_common(1)[0][0]
    for name in sorted(unknown_platforms):
        res.warnings.append({"row": h + 1, "message": f"Platform “{name[:60]}” is not known, so the default platform is used."})
    if not res.rows and not res.skipped:
        res.warnings.append({"row": h + 1, "message": "No content rows found under the header."})
    if "platform" not in idx:
        res.warnings.append({"row": h + 1, "message": "No platform/account column — all items use the default platform."})
    if "status" not in idx:
        res.warnings.append({"row": h + 1, "message": "No status column — all items start as “Task created”."})
    return res


def read_workbook(fileobj, year: int, month: int, default_platform: str = "ig") -> ParseResult:
    try:
        wb = load_workbook(fileobj, read_only=True, data_only=True)
    except Exception as e:  # noqa: BLE001 — any unreadable file
        raise ImportError_("This file can’t be read as Excel (.xlsx).") from e
    try:
        found = []
        for ws in wb.worksheets:
            rows = [list(r) for r in ws.iter_rows(values_only=True)]
            if find_header(rows) >= 0:
                found.append((ws.title.strip(), rows))
        if not found:
            raise ImportError_("This is not a content calendar: no sheet has a header row with Date, Content type and Content. Use “Download template” to get the right format.")
        res = parse_rows(found[0][1], year, month, default_platform)
        if len(found) > 1:
            res.warnings.insert(0, {"row": 1, "message": f"The file has {len(found)} calendars. Only the sheet “{found[0][0]}” is imported."})
        return res
    finally:
        wb.close()
