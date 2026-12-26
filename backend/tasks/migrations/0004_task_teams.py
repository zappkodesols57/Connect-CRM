from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0007_designation_team_and_seo"),
        ("tasks", "0003_alter_task_platform"),
    ]

    operations = [
        migrations.AddField(
            model_name="task",
            name="teams",
            field=models.ManyToManyField(blank=True, related_name="tasks", to="accounts.team"),
        ),
    ]
