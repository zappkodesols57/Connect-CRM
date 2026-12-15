"""Creative Head designation flag → per-user "First approver" checkbox."""
from django.db import migrations, models


def copy_flag(apps, schema_editor):
    Profile = apps.get_model("accounts", "Profile")
    Profile.objects.filter(role="employee", designation__can_assign_and_first_approve=True).update(is_first_approver=True)


class Migration(migrations.Migration):
    dependencies = [("accounts", "0002_seed_designations")]
    operations = [
        migrations.AddField("profile", "is_first_approver", models.BooleanField(
            default=False, help_text="Employees: may assign tasks and give the First approval (approve / reject submitted work)")),
        migrations.RunPython(copy_flag, migrations.RunPython.noop),
        migrations.RemoveField("designation", "can_assign_and_first_approve"),
        migrations.AlterModelOptions("designation", {"ordering": ["name"]}),
    ]
