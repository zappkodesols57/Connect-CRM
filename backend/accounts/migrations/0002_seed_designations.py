from django.db import migrations

DESIGNATIONS = [("Creative Head", True), ("Graphic Designer", False), ("Video Editor", False),
                ("Content Writer", False), ("Social Media Executive", False)]


def seed(apps, schema_editor):
    Designation = apps.get_model("accounts", "Designation")
    for name, flag in DESIGNATIONS:
        Designation.objects.get_or_create(name=name, defaults={"can_assign_and_first_approve": flag})


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
