"""The empty calendar people download from the Import window. It must always pass excel_import's checks."""
import io

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

# column, width, needed?, what to write, example
COLUMNS = [
    ("Post Date", 14, True, "Day the post goes live, as DD/MM/YYYY. All dates must be in the month you import.", "25/12/2026"),
    ("Title", 32, False, "Short name of the task. Left empty, the first line of the description is used.", "Christmas special reel"),
    ("Description", 46, True, "Brief or script.", "Warm holiday greeting with a product showcase"),
    ("Content Type", 15, True, "Choose from the list.", "Reel"),
    ("Platform", 17, False, "Choose from the list. Left empty, the platform chosen in the Import window is used.", "Instagram"),
    ("Occasion", 18, False, "Festival or special day.", "Christmas"),
    ("Caption", 40, False, "Text published with the post.", "Merry Christmas from all of us!"),
    ("Reference URL", 30, False, "Link to an example, starting with https://", "https://instagram.com/p/example"),
    ("Image URL (Drive)", 30, False, "Link to images or videos.", "https://drive.google.com/file/d/example"),
    ("Assignee", 18, False, "Saved as a note on the task. Assign people in the app.", "Aman Verma"),
    ("Task Type (Team)", 18, False, "Team that works on it, saved as a note.", "Creative"),
    ("Status", 13, False, "Pending = still to do. Done = approved and ready to post.", "Pending"),
    ("Notes", 32, False, "Design notes.", "Use brand red and gold"),
]
LISTS = {
    "Content Type": ["Post", "Reel", "Carousel", "Story", "Video", "Short", "Blog", "Banner", "Offer"],
    "Platform": ["Instagram", "Facebook", "YouTube", "LinkedIn", "Pinterest", "Google Business", "Website"],
    "Status": ["Pending", "Done"],
}
ROWS = 100  # formatted rows
LINE = Border(*[Side(style="thin", color="D0D5DD")] * 4)
WRAP = Alignment(vertical="top", wrap_text=True)


def _header(cell, needed=False):
    cell.font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    cell.fill = PatternFill("solid", fgColor="4338CA" if needed else "667085")
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    cell.border = LINE


def build_template() -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Calendar"
    for i, (name, width, needed, _help, _example) in enumerate(COLUMNS, 1):
        _header(ws.cell(1, i, name), needed)
        ws.column_dimensions[get_column_letter(i)].width = width
        for r in range(2, ROWS + 2):
            c = ws.cell(r, i)
            c.border, c.alignment = LINE, WRAP
            if name == "Post Date":
                c.number_format = "DD/MM/YYYY"
        if name in LISTS:
            dv = DataValidation(type="list", formula1=f'"{",".join(LISTS[name])}"', allow_blank=True, showErrorMessage=True,
                                errorTitle=name, error="Please choose a value from the list.")
            dv.add(f"{get_column_letter(i)}2:{get_column_letter(i)}{ROWS + 1}")
            ws.add_data_validation(dv)
    ws.row_dimensions[1].height = 30
    ws.freeze_panes = "B2"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "1:1"

    guide = wb.create_sheet("How to fill")
    for i, (name, width) in enumerate((("Column", 20), ("Needed?", 11), ("What to write", 70), ("Example", 46)), 1):
        _header(guide.cell(1, i, name), True)
        guide.column_dimensions[get_column_letter(i)].width = width
    for r, (name, _w, needed, help_, example) in enumerate(COLUMNS, 2):
        for i, v in enumerate((name, "Yes" if needed else "Optional", help_, example), 1):
            c = guide.cell(r, i, v)
            c.border, c.alignment = LINE, WRAP
        guide.cell(r, 1).font = Font(bold=True)
    guide.freeze_panes = "A2"

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
