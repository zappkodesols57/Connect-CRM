from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ClientViewSet, industry_events

router = DefaultRouter()
router.register(r'clients', ClientViewSet, basename='client')

urlpatterns = [
    path('clients/industry-events/', industry_events),
    path('', include(router.urls)),
]
