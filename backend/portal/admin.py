from django.contrib import admin
from .models import CalendarComment, CalendarEntry, ClientBrandProfile

admin.site.register(ClientBrandProfile)
admin.site.register(CalendarEntry)
admin.site.register(CalendarComment)
