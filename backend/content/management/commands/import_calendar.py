from django.core.management.base import BaseCommand, CommandError

from clients.models import Client
from content.models import CalendarItem
from content.excel_import import SheetImportError, open_workbook, parse_sheet, save_import


class Command(BaseCommand):
    help = "Import one sheet of the team's monthly calendar Excel into a client's calendar."

    def add_arguments(self, parser):
        parser.add_argument("file")
        parser.add_argument("--sheet", required=True)
        parser.add_argument("--client", required=True, help="Client slug")
        parser.add_argument("--month", type=int, required=True)
        parser.add_argument("--year", type=int, required=True)
        parser.add_argument("--platform", default="INSTAGRAM")
        parser.add_argument("--replace", action="store_true", help="Overwrite the month's existing items")
        parser.add_argument("--set-deliverables", action="store_true", help="Copy the sheet's Content count")
        parser.add_argument("--dry-run", action="store_true", help="Only show what would be imported")

    def handle(self, *args, **opts):
        try:
            client = Client.objects.get(slug=opts["client"])
        except Client.DoesNotExist:
            raise CommandError(f'No client with slug "{opts["client"]}".')
        platforms = [code for code, _ in CalendarItem.PLATFORM_CHOICES]
        if opts["platform"] not in platforms:
            raise CommandError(f"Platform must be one of: {', '.join(platforms)}.")
        try:
            fh = open(opts["file"], "rb")
        except OSError as exc:
            raise CommandError(f"Cannot open file: {exc}")
        try:
            workbook = open_workbook(fh)
            parsed = parse_sheet(workbook, opts["sheet"], opts["year"], opts["month"])
            self.stdout.write(f'Sheet "{parsed.sheet}": {len(parsed.rows)} rows ok, {len(parsed.errors)} failed.')
            self.stdout.write(f"Content count: {parsed.counts}")
            for err in parsed.errors:
                self.stdout.write(f'  row {err["row"]}: {err["message"]}')
            if opts["dry_run"]:
                return
            cal = save_import(
                parsed, client, opts["year"], opts["month"], opts["platform"],
                replace=opts["replace"], set_deliverables=opts["set_deliverables"],
            )
        except SheetImportError as exc:
            raise CommandError(str(exc))
        finally:
            fh.close()
        self.stdout.write(self.style.SUCCESS(f"Saved calendar {cal.id}: {cal} with {cal.items.count()} items."))
