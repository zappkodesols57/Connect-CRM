from django.apps import AppConfig


class AccountsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "accounts"

    def ready(self):
        from django.contrib.auth import get_user_model
        from django.db.models.signals import post_save

        from .models import Profile

        def ensure_profile(sender, instance, created, **kwargs):
            if created:
                Profile.objects.get_or_create(user=instance, defaults={"role": "admin" if instance.is_superuser else "employee"})

        # weak=False: ensure_profile is a local function; a weak reference could let it be garbage-collected.
        post_save.connect(ensure_profile, sender=get_user_model(), dispatch_uid="accounts.ensure_profile", weak=False)
