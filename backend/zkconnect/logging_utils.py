"""Simple dev logging: IST timestamps, one line per API request, frontend error intake."""

import json
import logging
import time
from datetime import datetime
from zoneinfo import ZoneInfo

from django.conf import settings
from django.http import Http404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

IST = ZoneInfo("Asia/Kolkata")

request_logger = logging.getLogger("zkconnect.requests")
frontend_logger = logging.getLogger("zkconnect.frontend")


class ISTFormatter(logging.Formatter):
    """Log time as DD/MM/YYYY hh:mm:ss AM/PM in IST."""

    def formatTime(self, record, datefmt=None):
        return datetime.fromtimestamp(record.created, IST).strftime("%d/%m/%Y %I:%M:%S %p")


class RequestLogMiddleware:
    """Writes one line per /api/ request: method, path, status, time taken, user.

    5xx -> ERROR, 4xx -> WARNING, rest -> INFO. Request bodies are never logged
    (they can hold passwords).
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not request.path.startswith("/api/"):
            return self.get_response(request)

        start = time.monotonic()
        response = self.get_response(request)
        ms = int((time.monotonic() - start) * 1000)

        user = getattr(request, "user", None)
        who = f"{user.username}({getattr(user, 'role', '?')})" if user and user.is_authenticated else "anonymous"
        query = f"?{request.META.get('QUERY_STRING')}" if request.META.get("QUERY_STRING") else ""
        line = f"{request.method} {request.path}{query} -> {response.status_code} in {ms}ms | user={who}"

        if response.status_code >= 500:
            request_logger.error(line)
        elif response.status_code >= 400:
            request_logger.warning(line)
        else:
            request_logger.info(line)
        return response


class FrontendLogThrottle(AnonRateThrottle):
    rate = "60/min"


def _clip(value, limit):
    text = value if isinstance(value, str) else json.dumps(value, default=str)
    return text[:limit]


class FrontendErrorLogView(APIView):
    """DEV ONLY: the React app posts browser errors here so they land in logs/errors.log.

    Disabled (404) when DEBUG is False.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [FrontendLogThrottle]

    def post(self, request):
        if not settings.DEBUG:
            raise Http404
        data = request.data if isinstance(request.data, dict) else {}
        frontend_logger.error(
            "[FRONTEND] %s | page=%s | kind=%s\n%s",
            _clip(data.get("message", "unknown error"), 1000),
            _clip(data.get("page", ""), 300),
            _clip(data.get("kind", "error"), 50),
            _clip(data.get("stack", ""), 5000),
        )
        return Response(status=204)
