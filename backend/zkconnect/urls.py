from django.contrib import admin
from django.conf import settings
from django.urls import path, include

from .logging_utils import FrontendErrorLogView

urlpatterns = [
    # Not /admin/: that address belongs to the React admin screens (/admin, /admin/login)
    path('django-admin/', admin.site.urls),
    path('api/auth/', include('accounts.urls')),
    path('api/crm/', include('clients.urls')),
    path('api/content/', include('content.urls')),
    path('api/social/', include('social.urls')),
]

# Dev only: browser errors -> backend/logs/errors.log (not even routed when DEBUG is off)
if settings.DEBUG:
    urlpatterns.append(path('api/dev/frontend-log/', FrontendErrorLogView.as_view()))
