from django.db import migrations, models
import django.db.models.deletion

# Same grouping that 0005 used to place existing people into teams
DESIGNATION_TEAM = {
    "Social Media Executive": "Social Media", "Creative Head": "Social Media", "Content Writer": "Social Media",
    "Graphic Designer": "Graphic Designer", "Video Editor": "Video Editor", "SEO": "SEO",
}


def link_teams(apps, schema_editor):
    Designation = apps.get_model("accounts", "Designation")
    Team = apps.get_model("accounts", "Team")
    if not Designation.objects.filter(name__iexact="SEO").exists():
        Designation.objects.create(name="SEO")
    for designation, team in DESIGNATION_TEAM.items():
        Designation.objects.filter(name__iexact=designation, team=None).update(team=Team.objects.filter(name=team).first())


class Migration(migrations.Migration):
    dependencies = [("accounts", "0006_profile_snow")]

    operations = [
        migrations.AddField(
            model_name="designation",
            name="team",
            field=models.ForeignKey(blank=True, help_text="People with this designation normally join this team", null=True,
                                    on_delete=django.db.models.deletion.SET_NULL, related_name="designations", to="accounts.team"),
        ),
        migrations.RunPython(link_teams, migrations.RunPython.noop),
    ]
