from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("clients", "0005_industryevent_and_seed"),
    ]

    operations = [
        migrations.AddField(
            model_name="client",
            name="state",
            field=models.CharField(blank=True, default="Maharashtra", max_length=80),
        ),
    ]
