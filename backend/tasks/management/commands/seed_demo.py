"""Demo data: users for every role, 5 clients, 4 months of Excel calendars and tasks at every stage.

    python manage.py seed_demo                 # password for every demo user: Connect@2026
    python manage.py seed_demo --password X --reset
"""
import io
import random
from datetime import date, datetime, timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from openpyxl import Workbook

from accounts.models import Designation, Profile, Role
from chat.models import ChatChannel, ChatMessage
from chat.views import ensure_channels
from clients.excel_import import read_workbook
from clients.models import CalendarImport, Client, ClientDeliverable
from clients.services import commit_import
from tasks.models import Deliverable, Stage, Task, TaskComment, TaskEvent, TimeEntry

User = get_user_model()

PEOPLE = [  # username, name, role, designation, color  (riya & dev are First approvers)
    ("manish", "Manish Jain", Role.ADMIN, None, "#C4320A"),
    ("priya", "Priya Menon", Role.MANAGER, None, "#3E4784"),
    ("riya", "Riya Sharma", Role.EMPLOYEE, "Creative Head", "#5925DC"),
    ("dev", "Dev Mehta", Role.EMPLOYEE, "Creative Head", "#0E7490"),
    ("neha", "Neha Kapoor", Role.EMPLOYEE, "Video Editor", "#C1215B"),
    ("aman", "Aman Verma", Role.EMPLOYEE, "Graphic Designer", "#1E7E34"),
    ("kabir", "Kabir Rao", Role.EMPLOYEE, "Content Writer", "#B54708"),
]

CLIENTS = [
    dict(name="Brew Haven Café", industry="Food & Beverage", color="#9A3412", lead="riya", team=["neha", "aman", "kabir"],
         contact=("ananya", "Ananya Desai", "ananya@brewhaven.in", "+91 98200 11223"), website="https://brewhaven.in", platforms=["ig", "fb", "gb"],
         titles=["Winter menu: hazelnut latte launch", "Behind the bar: how we roast", "Weekend brunch combo offer", "Customer of the week",
                 "Latte art in 30 seconds", "Coffee & cake pairing guide", "Meet our baristas", "Cold brew vs iced coffee",
                 "Rainy day comfort drinks", "Workspace-friendly café corner", "New outlet opening teaser", "Christmas cookie box"]),
    dict(name="Pulse Dental", industry="Healthcare", color="#0E7490", lead="dev", team=["kabir", "neha", "aman"],
         contact=("kavita", "Dr. Kavita Rao", "marketing@pulsedental.in", "+91 98111 44556"), website="https://pulsedental.in", platforms=["ig", "yt", "gb"],
         titles=["5 myths about teeth whitening", "Painless root canal explained", "Kids' first dental visit tips", "Flossing: the right way",
                 "Patient smile makeover story", "Braces vs aligners", "Why gums bleed", "Free check-up camp this Sunday",
                 "Sensitive teeth? Try this", "Meet Dr. Rao", "Night-time brushing habit", "Year-end smile offer"]),
    dict(name="UrbanNest Realty", industry="Real estate", color="#3E4784", lead="riya", team=["aman", "kabir", "neha"],
         contact=("rohit", "Rohit Kulkarni", "rohit@urbannest.in", "+91 99870 22334"), website="https://urbannest.in", platforms=["ig", "fb", "yt", "wb"],
         titles=["3BHK sample flat walkthrough", "Home loan checklist", "Site progress: Tower B", "Why buy before the new year",
                 "Amenities tour: clubhouse", "Customer handover moments", "Vastu tips for your new home", "Investment vs rent",
                 "Neighbourhood guide: Baner", "Festive booking offer", "Floor plan explainer", "Drone view of the project"]),
    dict(name="FitFuel Nutrition", industry="Health & Fitness", color="#1E7E34", lead="dev", team=["neha", "aman", "kabir"],
         contact=("sneha", "Sneha Iyer", "hello@fitfuel.in", "+91 90040 55667"), website="https://fitfuel.in", platforms=["ig", "yt"],
         titles=["High-protein breakfast bowls", "Whey vs plant protein", "5-minute desk stretches", "Client transformation: 12 weeks",
                 "Meal prep Sunday", "Hydration myths", "Pre-workout snack ideas", "Coach Q&A live",
                 "Healthy festive sweets", "Sleep and muscle recovery", "New flavour drop: mango", "New year fitness plan"]),
    dict(name="Kala Boutique", industry="Fashion", color="#9F1239", lead="riya", team=["aman", "kabir", "neha"],
         contact=("meera", "Meera Joshi", "meera@kalaboutique.in", "+91 98330 77889"), website="https://kalaboutique.in", platforms=["ig", "fb"],
         titles=["Handloom saree edit", "How to style a kurta set 3 ways", "Behind the weave: our artisans", "Festive lookbook",
                 "Customer stories in Kala", "Silk care guide", "New arrivals: winter shawls", "Bridal trunk show",
                 "Colour of the month", "Gift cards are here", "Sustainable fashion pledge", "Year-end sale teaser"]),
]
TYPES = ["post", "reel", "carousel", "story", "post", "reel", "video", "post", "carousel", "offer", "reel", "post"]
OCCASIONS = {(11, 8): "Diwali", (11, 14): "Children's Day", (12, 25): "Christmas", (12, 31): "New Year's Eve", (1, 1): "New Year", (1, 26): "Republic Day", (10, 2): "Gandhi Jayanti"}
REJECT_REASONS = ["Logo is too small — use the brand kit size.", "Caption is too long; keep it under 2 lines.",
                  "Colours don't match the brand palette.", "Please add subtitles to the video.", "Use the new product photo."]
COMMENTS = ["First cut is uploaded, please check the hook.", "Can we try a warmer colour grade?", "Client liked the last reel — keep that style.",
            "Adding the reference from last month's best post.", "Done, sharing v2 now."]


def month_add(d, n):
    m = d.month - 1 + n
    return date(d.year + m // 12, m % 12 + 1, 1)


class Command(BaseCommand):
    help = "Create demo users, clients, imported calendars and tasks at every stage."

    def add_arguments(self, parser):
        parser.add_argument("--password", default="Connect@2026")
        parser.add_argument("--reset", action="store_true", help="Delete existing clients, tasks and chat first")

    @transaction.atomic
    def handle(self, *args, **opts):
        rnd = random.Random(42)
        if opts["reset"]:
            Client.objects.all().delete()
            ChatChannel.objects.all().delete()
            User.objects.filter(username__in=[p[0] for p in PEOPLE] + [c["contact"][0] for c in CLIENTS]).delete()
        users = {}
        for username, name, role, desig, color in PEOPLE:
            users[username] = self.user(username, name, f"{username}@connectcrm.in", opts["password"], role, color,
                                        designation=Designation.objects.get(name=desig) if desig else None,
                                        first_approver=username in ("riya", "dev"))
        today = timezone.localdate()
        now = timezone.now()
        months = [month_add(today.replace(day=1), n) for n in (-2, -1, 0, 1)]

        for spec in CLIENTS:
            c, _ = Client.objects.get_or_create(name=spec["name"])
            c.industry, c.color, c.website, c.platforms = spec["industry"], spec["color"], spec["website"], spec["platforms"]
            uname, cname, email, phone = spec["contact"]
            c.contact_name, c.contact_email, c.contact_phone = cname, email, phone
            c.team_lead = users[spec["lead"]]
            c.approving_manager = users.get("priya")
            c.contract_start = today.replace(day=1)
            c.contract_end = month_add(today.replace(day=1), 6)
            c.about = f"{spec['name']} — {spec['industry']} brand."
            c.audience = "Urban professionals and families aged 22–45."
            c.goals = "Grow organic reach, engagement, and monthly inbound leads."
            c.tone = ["Warm", "Authentic", "Clear"]
            c.posting_days = ["mon", "wed", "fri", "sat"]
            c.posting_time = datetime.strptime("18:30", "%H:%M").time()
            c.brand_colors = [spec["color"], "#111827", "#F9FAFB"]
            c.fonts = "Space Grotesk, Inter"
            c.dos = "Use natural lighting, clear CTAs, and brand colours."
            c.donts = "Avoid stock clichés, heavy text overlays, or unapproved claims."
            c.handles = {p: f"{spec['website'].rstrip('/')}/{p}" for p in spec["platforms"]}
            c.save()
            c.members.set([users[spec["lead"]]] + [users[u] for u in spec["team"]])
            DEFAULT_DELIVERABLES = {
                "ig": [("post", 6), ("reel", 4), ("story", 8)],
                "fb": [("post", 4)],
                "yt": [("video", 2), ("short", 4)],
                "gb": [("offer", 2)],
                "wb": [("blog", 2)],
            }
            for plat in spec["platforms"]:
                for ctype, pm in DEFAULT_DELIVERABLES.get(plat, []):
                    ClientDeliverable.objects.update_or_create(
                        client=c, platform=plat, content_type=ctype, defaults={"per_month": pm}
                    )
            client_user = self.user(uname, cname, email, opts["password"], Role.CLIENT, "#7A2E0E", client=c)
            users[uname] = client_user

            for mi, first in enumerate(months):
                if CalendarImport.objects.filter(client=c, year=first.year, month=first.month).exists():
                    continue
                n = 6 if mi == 3 else rnd.randint(9, 12)
                xlsx, name = self.make_sheet(spec, first, n, rnd)
                parsed = read_workbook(io.BytesIO(xlsx), first.year, first.month, spec["platforms"][0])
                imp = commit_import(parsed, io.BytesIO(xlsx), name, first.year, first.month, spec["platforms"][0],
                                    users[spec["lead"]], client=c)
                CalendarImport.objects.filter(pk=imp.pk).update(imported_at=timezone.make_aware(datetime.combine(month_add(first, -1).replace(day=26), datetime.min.time())) if first <= today.replace(day=1) else now)
                tasks = list(imp.tasks.order_by("post_at"))
                upcoming = [t for t in tasks if t.post_at > now][:2] if mi == 2 else []
                for t in tasks:  # 2 creatives per client wait for the client's review this month
                    self.progress(t, spec, users, client_user, now, rnd, force="client_approval" if t in upcoming else None)

        self.chat(users, rnd)
        self.stdout.write(self.style.SUCCESS(
            f"Demo ready. Log in with any of: {', '.join(users)} — password: {opts['password']}"))

    # ------------------------------------------------------------------ helpers
    def user(self, username, name, email, password, role, color, designation=None, client=None, first_approver=False):
        first, _, last = name.partition(" ")
        u, created = User.objects.get_or_create(username=username, defaults={"email": email, "first_name": first, "last_name": last})
        if created:
            u.set_password(password)
            u.save()
        # Users made without the post_save signal (older data, other tools) have no profile yet.
        p, _ = Profile.objects.get_or_create(user=u)
        p.role, p.designation, p.client, p.color, p.is_first_approver = role, designation, client, color, first_approver
        p.save()
        return u

    def make_sheet(self, spec, first, n, rnd):
        """Writes an .xlsx in the agency's format (title row, header, one row per item)."""
        wb = Workbook()
        ws = wb.active
        ws.append([f"{spec['name']} {first:%B} Calendar"])
        ws.append(["sr", "date", "day", "occasion", "account", "content type", "content / script", "visuals", "reference", "caption", "status"])
        days = sorted(rnd.sample(range(1, 29), n))
        for i, d in enumerate(days):
            dt = date(first.year, first.month, d)
            title = spec["titles"][(i + first.month) % len(spec["titles"])]
            ctype = TYPES[(i + first.month) % len(TYPES)]
            ws.append([i + 1, dt.strftime("%d-%m-%Y"), dt.strftime("%A"), OCCASIONS.get((dt.month, dt.day), ""),
                       {"ig": "Instagram", "fb": "Facebook", "yt": "YouTube", "gb": "Google Business", "wb": "Website"}[rnd.choice(spec["platforms"])],
                       ctype.title(), f"Hook: {title}\nKey message for {spec['name']} — keep it short and friendly.",
                       "Brand colours, product close-up, logo bottom-right", "https://www.pinterest.com/" if i % 3 == 0 else "",
                       f"{title} ✨ #{spec['name'].split()[0].lower()}", ""])
        for (m, d), occ in OCCASIONS.items():
            if m == first.month and d not in days:
                dt = date(first.year, m, d)
                ws.append([None, dt.strftime("%d-%m-%Y"), dt.strftime("%A"), occ, "Instagram", "Post",
                           f"Hook: {occ} wishes from {spec['name']}", "Festive creative", "", f"Happy {occ}!", ""])
        buf = io.BytesIO()
        wb.save(buf)
        import unicodedata
        slug = unicodedata.normalize("NFKD", spec["name"]).encode("ascii", "ignore").decode().lower().replace(" ", "_")
        return buf.getvalue(), f"{slug}_{first:%B}_{first.year}_calendar.xlsx".lower()

    def target_stage(self, t, now, rnd):
        days = (t.post_at - now).days
        if days < -3:
            return rnd.choice(["posted"] * 6 + ["ready"])
        if days < 0:
            return rnd.choice(["posted", "ready", "client_approval", "approval_3"])
        if days <= 4:
            return rnd.choice(["client_approval", "approval_3", "approval_2", "approval_1", "working", "changes_requested", "ready"])
        if days <= 12:
            return rnd.choice(["approval_1", "working", "working", "assigned", "changes_requested"])
        return rnd.choice(["created", "created", "assigned"])

    def progress(self, t, spec, users, client_user, now, rnd, force=None):
        """Replays a believable history up to a target stage, with timestamps before 'now'."""
        target = force or self.target_stage(t, now, rnd)
        lead, priya, manish = users[spec["lead"]], users["priya"], users["manish"]
        worker = users["neha"] if t.content_type in ("reel", "video", "short") else users["kabir"] if t.content_type == "blog" else users["aman"]
        rejected_once = target != "created" and rnd.random() < 0.25

        steps = []  # (action, from, to, actor, note)
        order = ["assigned", "working", "approval_1", "approval_2", "approval_3", "client_approval", "ready", "posted"]
        stop = {"created": -1, "assigned": 0, "working": 1, "changes_requested": 2}.get(target, order.index(target) if target in order else 2)

        def cycle(final_idx):
            steps.append(("assign", "created", "assigned", lead, ""))
            if final_idx >= 1:
                steps.append(("start", "assigned", "working", worker, ""))
            if final_idx >= 2:
                steps.append(("submit", "working", "done", worker, ""))
                steps.append(("auto", "done", "approval_1", None, "Sent for first approval"))

        if stop >= 0:
            cycle(stop if target != "changes_requested" else 2)
            if rejected_once or target == "changes_requested":
                steps.append(("reject", "approval_1", "changes_requested", lead, rnd.choice(REJECT_REASONS)))
                if target != "changes_requested":
                    steps.append(("reassign", "changes_requested", "assigned", lead, ""))
                    steps.append(("start", "assigned", "working", worker, ""))
                    if stop >= 2:
                        steps.append(("submit", "working", "done", worker, ""))
                        steps.append(("auto", "done", "approval_1", None, "Sent for first approval"))
            if stop >= 3 and target != "changes_requested":
                steps.append(("approve", "approval_1", "approval_2", lead, ""))
            if stop >= 4 and target != "changes_requested":
                steps.append(("approve", "approval_2", "approval_3", priya, "Looks good"))
            if stop >= 5 and target != "changes_requested":
                steps.append(("send_to_client", "approval_3", "client_approval", manish, ""))
            if stop >= 6 and target != "changes_requested":
                steps.append(("client_approve", "client_approval", "client_approval", client_user, "Approved by client — ready to post"))
            if stop >= 7 and target != "changes_requested":
                steps.append(("posted", "client_approval", "posted", priya, f"https://www.instagram.com/p/demo{t.pk}/"))

        end = min(now - timedelta(minutes=30), t.post_at - timedelta(hours=1))
        start = min(t.post_at - timedelta(days=14), end - timedelta(hours=6 * (len(steps) + 1)))
        gap = (end - start) / (len(steps) + 1) if steps else timedelta(hours=1)
        round_no, version = 1, 0
        at = start
        TaskEvent.objects.filter(task=t).update(created_at=start - timedelta(hours=2))
        for action, frm, to, actor, note in steps:
            at = at + gap * rnd.uniform(0.6, 1.0)
            if action in ("assign", "reassign"):
                t.assignees.set([worker] + ([users[spec["team"][1]]] if action == "reassign" and rnd.random() < 0.4 else []))
                t.assigned_by = lead
                t.due_at = t.post_at - timedelta(days=2, hours=rnd.randint(0, 6))
            if action == "submit":
                version += 1
                d = Deliverable.objects.create(task=t, version=version, round=round_no, submitted_by=worker,
                                               links=[f"https://drive.google.com/demo/{t.pk}-v{version}"], note=f"v{version} ready for review")
                Deliverable.objects.filter(pk=d.pk).update(submitted_at=at)
                TimeEntry.objects.create(task=t, user=worker, started_at=at - timedelta(hours=3), ended_at=at - timedelta(minutes=40),
                                         minutes=140 + rnd.randint(0, 120), note="Design + edits")
            if action == "reject":
                t.deliverables.filter(result="pending").update(result="rejected", result_note=note)
                round_no += 1
            if action == "client_approve":
                t.deliverables.filter(result="pending").update(result="approved")
            e = TaskEvent.objects.create(task=t, actor=actor, action=action, from_stage=frm, to_stage=to, note=note, round=round_no,
                                         assignees_snapshot=[u.get_full_name() for u in t.assignees.all()])
            TaskEvent.objects.filter(pk=e.pk).update(created_at=at)

        final = {"ready": "client_approval"}.get(target, target)
        Task.objects.filter(pk=t.pk).update(
            stage=final, round=round_no, client_approved=target in ("ready", "posted"), assigned_by=t.assigned_by,
            due_at=t.due_at, stage_changed_at=at if steps else t.created_at,
            posted_url=f"https://www.instagram.com/p/demo{t.pk}/" if target == "posted" else "",
            estimate_minutes=rnd.choice([120, 180, 240, 360]) if steps else None)
        if steps and rnd.random() < 0.35:
            for i in range(rnd.randint(1, 3)):
                c = TaskComment.objects.create(task=t, author=rnd.choice([lead, worker, priya]), body=rnd.choice(COMMENTS))
                TaskComment.objects.filter(pk=c.pk).update(created_at=at - timedelta(hours=i + 1))

    def chat(self, users, rnd):
        ensure_channels()
        general = ChatChannel.objects.get(kind="general")
        if general.messages.exists():
            return
        lines = [("priya", "Morning team! Client reviews are due by 5 PM today."), ("riya", "Brew Haven reels are in first approval 👀"),
                 ("neha", "Uploading the FitFuel transformation video now."), ("manish", "Great work on the Diwali campaign, everyone 🎉"),
                 ("aman", "Need the new Kala Boutique brand kit — who has it?"), ("dev", "Shared it in #kala-boutique.")]
        base = timezone.now() - timedelta(hours=len(lines) * 2)
        for i, (u, text) in enumerate(lines):
            m = ChatMessage.objects.create(channel=general, author=users[u], body=text)
            ChatMessage.objects.filter(pk=m.pk).update(created_at=base + timedelta(hours=i * 2))
        for ch in ChatChannel.objects.filter(kind="client")[:3]:
            m = ChatMessage.objects.create(channel=ch, author=users["riya"], body=f"Kick-off for {ch.client.name} next month: calendar draft by Friday.")
