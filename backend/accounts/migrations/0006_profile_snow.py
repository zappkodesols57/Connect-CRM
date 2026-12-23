from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0005_team_and_seed"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="snow_enabled",
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name="profile",
            name="winter_popup_seen",
            field=models.BooleanField(default=False),
        ),
    ]
