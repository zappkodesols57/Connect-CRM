from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("clients", "0006_client_state"),
    ]

    operations = [
        migrations.AlterField(
            model_name="calendarimport",
            name="default_platform",
            field=models.CharField(choices=[("ig", "Instagram"), ("fb", "Facebook"), ("yt", "YouTube"), ("gb", "Google Business"), ("wb", "Website"), ("li", "LinkedIn"), ("pi", "Pinterest")], default="ig", max_length=2),
        ),
        migrations.AlterField(
            model_name="clientdeliverable",
            name="platform",
            field=models.CharField(choices=[("ig", "Instagram"), ("fb", "Facebook"), ("yt", "YouTube"), ("gb", "Google Business"), ("wb", "Website"), ("li", "LinkedIn"), ("pi", "Pinterest")], max_length=2),
        ),
    ]
