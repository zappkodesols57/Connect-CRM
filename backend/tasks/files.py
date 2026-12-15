"""Upload checks: allowed types and sizes. SVG/HTML are never accepted (they can run scripts)."""
import os

from django.conf import settings
from django.http import FileResponse
from django.utils.text import get_valid_filename
from rest_framework.exceptions import ValidationError

IMAGE = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
VIDEO = {".mp4", ".mov", ".webm", ".m4v"}
FILES = {".pdf", ".xlsx", ".docx", ".pptx", ".txt", ".zip"}
MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp",
        ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".m4v": "video/mp4", ".pdf": "application/pdf"}


def kind_of(name: str) -> str:
    ext = os.path.splitext(name.lower())[1]
    if ext in IMAGE:
        return "image"
    if ext in VIDEO:
        return "video"
    if ext in FILES:
        return "file"
    raise ValidationError({"file": f"“{ext or name}” files aren’t allowed. Use images, videos, PDF or Office files."})


def check_upload(f) -> tuple[str, str]:
    """Returns (kind, safe_name) or raises ValidationError."""
    if not f:
        raise ValidationError({"file": "Choose a file."})
    name = get_valid_filename(os.path.basename(f.name))[:200] or "file"
    kind = kind_of(name)
    limit = settings.UPLOAD_LIMITS_MB[kind] * 1024 * 1024
    if f.size > limit:
        raise ValidationError({"file": f"{name} is larger than {settings.UPLOAD_LIMITS_MB[kind]} MB."})
    return kind, name


def serve(field, name):
    ext = os.path.splitext(name.lower())[1]
    inline = ext in MIME and (ext in IMAGE or ext in VIDEO or ext == ".pdf")
    resp = FileResponse(field.open("rb"), as_attachment=not inline, filename=name,
                        content_type=MIME.get(ext, "application/octet-stream"))
    resp["X-Content-Type-Options"] = "nosniff"
    resp["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'"
    return resp
