from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("tasks", "0002_task_content_types_task_platforms"),
    ]

    operations = [
        migrations.AlterField(
            model_name="task",
            name="platform",
            field=models.CharField(choices=[("ig", "Instagram"), ("fb", "Facebook"), ("yt", "YouTube"), ("gb", "Google Business"), ("wb", "Website"), ("li", "LinkedIn"), ("pi", "Pinterest")], db_index=True, default="ig", max_length=2),
        ),
    ]
