from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0007_designation_team_and_seo"),
        ("clients", "0008_client_contact_number_new_years_eve"),
    ]

    operations = [
        migrations.AddField(
            model_name="client",
            name="teams",
            field=models.ManyToManyField(blank=True, related_name="clients", to="accounts.team"),
        ),
    ]
