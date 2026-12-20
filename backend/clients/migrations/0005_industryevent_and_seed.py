import django.core.validators
from django.db import migrations, models


SEED_EVENTS = [
    # Universal ("All")
    ("All", 1, 1, "New Year's Day", "festival"),
    ("All", 1, 26, "Republic Day", "festival"),
    ("All", 3, 8, "International Women's Day", "day"),
    ("All", 6, 21, "International Yoga Day", "day"),
    ("All", 6, 30, "World Social Media Day", "day"),
    ("All", 8, 15, "Independence Day", "festival"),
    ("All", 10, 2, "Gandhi Jayanti", "festival"),
    ("All", 12, 25, "Christmas", "festival"),

    # Education / Academy
    ("Education / Academy", 1, 12, "National Youth Day", "day"),
    ("Education / Academy", 1, 24, "International Day of Education", "day"),
    ("Education / Academy", 2, 28, "National Science Day", "day"),
    ("Education / Academy", 4, 23, "World Book Day", "day"),
    ("Education / Academy", 9, 5, "Teachers' Day", "festival"),
    ("Education / Academy", 9, 8, "International Literacy Day", "day"),
    ("Education / Academy", 10, 15, "World Students' Day", "day"),
    ("Education / Academy", 11, 11, "National Education Day", "day"),
    ("Education / Academy", 11, 14, "Children's Day", "festival"),
    ("Education / Academy", 12, 22, "National Mathematics Day", "day"),

    # Healthcare
    ("Healthcare", 2, 4, "World Cancer Day", "day"),
    ("Healthcare", 3, 24, "World Tuberculosis Day", "day"),
    ("Healthcare", 4, 7, "World Health Day", "day"),
    ("Healthcare", 5, 12, "International Nurses Day", "day"),
    ("Healthcare", 6, 14, "World Blood Donor Day", "day"),
    ("Healthcare", 7, 1, "National Doctors' Day", "day"),
    ("Healthcare", 9, 29, "World Heart Day", "day"),
    ("Healthcare", 10, 10, "World Mental Health Day", "day"),
    ("Healthcare", 11, 14, "World Diabetes Day", "day"),
    ("Healthcare", 12, 1, "World AIDS Day", "day"),

    # Food & Beverage
    ("Food & Beverage", 2, 9, "National Pizza Day", "day"),
    ("Food & Beverage", 6, 7, "World Food Safety Day", "day"),
    ("Food & Beverage", 7, 7, "World Chocolate Day", "day"),
    ("Food & Beverage", 9, 29, "National Coffee Day", "day"),
    ("Food & Beverage", 10, 1, "International Coffee Day", "day"),
    ("Food & Beverage", 10, 16, "World Food Day", "day"),
    ("Food & Beverage", 10, 20, "International Chefs Day", "day"),
    ("Food & Beverage", 11, 21, "World Hello / Hospitality Day", "day"),
    ("Food & Beverage", 12, 4, "National Cookie Day", "day"),

    # Fashion & Retail
    ("Fashion & Retail", 2, 14, "Valentine's Day", "festival"),
    ("Fashion & Retail", 4, 22, "Earth Day (Sustainable Fashion)", "day"),
    ("Fashion & Retail", 5, 10, "Mother's Day", "festival"),
    ("Fashion & Retail", 6, 21, "Father's Day", "festival"),
    ("Fashion & Retail", 8, 7, "National Handloom Day", "day"),
    ("Fashion & Retail", 11, 11, "Singles' Day Sale", "day"),
    ("Fashion & Retail", 11, 27, "Black Friday", "day"),
    ("Fashion & Retail", 11, 30, "Cyber Monday", "day"),

    # Fitness & Wellness
    ("Fitness & Wellness", 1, 1, "New Year Fitness Resolutions", "day"),
    ("Fitness & Wellness", 4, 7, "World Health Day", "day"),
    ("Fitness & Wellness", 5, 1, "Global Fitness Day", "day"),
    ("Fitness & Wellness", 6, 3, "World Bicycle Day", "day"),
    ("Fitness & Wellness", 6, 21, "International Yoga Day", "day"),
    ("Fitness & Wellness", 8, 29, "National Sports Day", "day"),
    ("Fitness & Wellness", 10, 10, "World Mental Health Day", "day"),

    # Real Estate
    ("Real Estate", 3, 15, "World Consumer Rights Day", "day"),
    ("Real Estate", 6, 5, "World Environment Day", "day"),
    ("Real Estate", 10, 5, "World Habitat Day", "day"),
    ("Real Estate", 10, 31, "World Cities Day", "day"),

    # Tech & SaaS
    ("Tech & SaaS", 2, 11, "Safer Internet Day", "day"),
    ("Tech & SaaS", 5, 11, "National Technology Day", "day"),
    ("Tech & SaaS", 9, 13, "Programmers' Day", "day"),
    ("Tech & SaaS", 11, 30, "Computer Security Day", "day"),

    # Beauty & Salon
    ("Beauty & Salon", 3, 8, "International Women's Day", "day"),
    ("Beauty & Salon", 5, 10, "Mother's Day", "festival"),
    ("Beauty & Salon", 9, 9, "International Beauty Day", "day"),
    ("Beauty & Salon", 11, 19, "International Men's Day", "day"),
]


def seed_industry_events(apps, schema_editor):
    IndustryEvent = apps.get_model("clients", "IndustryEvent")
    for industry, month, day, title, kind in SEED_EVENTS:
        IndustryEvent.objects.get_or_create(
            industry=industry,
            month=month,
            day=day,
            title=title,
            defaults={"kind": kind},
        )


class Migration(migrations.Migration):
    dependencies = [
        ("clients", "0004_client_brand_values_client_cta_client_guidelines_and_more"),
    ]

    operations = [
        migrations.CreateModel(
            name="IndustryEvent",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("industry", models.CharField(db_index=True, help_text='Industry name or "All" for universal days', max_length=80)),
                ("month", models.PositiveSmallIntegerField(validators=[django.core.validators.MinValueValidator(1), django.core.validators.MaxValueValidator(12)])),
                ("day", models.PositiveSmallIntegerField(validators=[django.core.validators.MinValueValidator(1), django.core.validators.MaxValueValidator(31)])),
                ("title", models.CharField(max_length=120)),
                ("kind", models.CharField(choices=[("day", "Social Media Day"), ("festival", "Festival")], default="day", max_length=20)),
            ],
            options={
                "ordering": ["month", "day", "title"],
                "constraints": [models.UniqueConstraint(fields=("industry", "month", "day", "title"), name="unique_industry_event")],
            },
        ),
        migrations.RunPython(seed_industry_events, migrations.RunPython.noop),
    ]
