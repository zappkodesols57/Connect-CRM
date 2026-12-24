from django.db import migrations, models


def add_new_years_eve(apps, schema_editor):
    apps.get_model("clients", "IndustryEvent").objects.get_or_create(
        industry="All", month=12, day=31, title="New Year's Eve", defaults={"kind": "festival"})


class Migration(migrations.Migration):

    dependencies = [
        ("clients", "0007_alter_calendarimport_default_platform_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="client",
            name="contact_number",
            field=models.CharField(blank=True, default="", max_length=20),
        ),
        migrations.RunPython(add_new_years_eve, migrations.RunPython.noop),
    ]
