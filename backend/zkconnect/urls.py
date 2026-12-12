from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include('accounts.urls')),
    path('api/crm/', include('clients.urls')),
    path('api/content/', include('content.urls')),
    path('api/social/', include('social.urls')),
]
