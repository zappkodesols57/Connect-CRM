from django.db import migrations, models
import django.db.models.deletion


DEFAULT_TEAMS = ["Social Media", "Graphic Designer", "Video Editor", "SEO"]


def seed_teams(apps, schema_editor):
    Team = apps.get_model("accounts", "Team")
    Profile = apps.get_model("accounts", "Profile")
    teams = {}
    for name in DEFAULT_TEAMS:
        t, _ = Team.objects.get_or_create(name=name)
        teams[name] = t

    for p in Profile.objects.select_related("designation").all():
        if p.role == "client" or p.team_id:
            continue
        des = (p.designation.name if p.designation else "").lower()
        if "graphic" in des or "design" in des:
            p.team = teams["Graphic Designer"]
        elif "video" in des or "editor" in des:
            p.team = teams["Video Editor"]
        elif "seo" in des:
            p.team = teams["SEO"]
        else:
            p.team = teams["Social Media"]
        p.save(update_fields=["team"])


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0004_profile_can_add_calendar_history_and_more"),
    ]

    operations = [
        migrations.CreateModel(
            name="Team",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=60, unique=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={"ordering": ["name"]},
        ),
        migrations.AddField(
            model_name="profile",
            name="team",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="members", to="accounts.team"),
        ),
        migrations.RunPython(seed_teams, migrations.RunPython.noop),
    ]
