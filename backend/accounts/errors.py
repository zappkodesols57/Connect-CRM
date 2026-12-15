"""One error shape for the frontend: {"detail": "...", "fields": {...}}."""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler


def exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        exc = ValidationError(exc.message_dict if hasattr(exc, "message_dict") else {"detail": exc.messages})
    if isinstance(exc, PermissionError):
        return Response({"detail": str(exc) or "Not allowed."}, status=status.HTTP_403_FORBIDDEN)
    response = drf_handler(exc, context)
    if response is None:
        return None
    data = response.data
    if isinstance(data, dict) and "detail" not in data:
        fields = {k: (v[0] if isinstance(v, list) and v else v) for k, v in data.items()}
        first = next(iter(fields.values()), "Please check the form.")
        response.data = {"detail": str(first), "fields": fields}
    elif isinstance(data, list):
        response.data = {"detail": str(data[0]) if data else "Request failed."}
    return response
