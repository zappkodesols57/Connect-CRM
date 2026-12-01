from django import forms
from .models import CalendarComment, CalendarEntry, ClientBrandProfile


class ClientBrandProfileForm(forms.ModelForm):
    """Form for creating and updating Client Brand Hub profiles."""

    class Meta:
        model = ClientBrandProfile
        fields = [
            "name",
            "industry",
            "logo_url",
            "brand_values",
            "guidelines",
            "color_palette",
            "cta",
            "moto",
            "max_revision_limit",
            "is_active",
        ]
        widgets = {
            "name": forms.TextInput(attrs={"class": "form-control"}),
            "industry": forms.TextInput(attrs={"class": "form-control"}),
            "logo_url": forms.URLInput(attrs={"class": "form-control", "placeholder": "https://drive.google.com/..."}),
            "brand_values": forms.Textarea(attrs={"class": "form-control", "rows": 2}),
            "guidelines": forms.Textarea(attrs={"class": "form-control", "rows": 3}),
            "color_palette": forms.TextInput(attrs={"class": "form-control", "placeholder": "#1E293B, #3B82F6"}),
            "cta": forms.TextInput(attrs={"class": "form-control"}),
            "moto": forms.TextInput(attrs={"class": "form-control"}),
            "max_revision_limit": forms.NumberInput(attrs={"class": "form-control", "min": 1, "max": 10}),
            "is_active": forms.CheckboxInput(attrs={"class": "form-check-input"}),
        }

    def clean_name(self):
        return (self.cleaned_data.get("name") or "").strip()


class CalendarEntryForm(forms.ModelForm):
    """Form for Admin or Manager/Team Lead to create/update Calendar entries."""

    class Meta:
        model = CalendarEntry
        fields = [
            "client",
            "title",
            "content_type",
            "scheduled_date",
            "scheduled_time",
            "caption",
            "media_drive_url",
            "status",
            "revision_count",
        ]
        widgets = {
            "client": forms.Select(attrs={"class": "form-select"}),
            "title": forms.TextInput(attrs={"class": "form-control"}),
            "content_type": forms.Select(attrs={"class": "form-select"}),
            "scheduled_date": forms.DateInput(attrs={"class": "form-control", "type": "date"}),
            "scheduled_time": forms.TimeInput(attrs={"class": "form-control", "type": "time"}),
            "caption": forms.Textarea(attrs={"class": "form-control", "rows": 3}),
            "media_drive_url": forms.URLInput(attrs={"class": "form-control", "placeholder": "https://drive.google.com/..."}),
            "status": forms.Select(attrs={"class": "form-select"}),
            "revision_count": forms.NumberInput(attrs={"class": "form-control", "min": 0}),
        }

    def clean_title(self):
        return (self.cleaned_data.get("title") or "").strip()


class CalendarCommentForm(forms.ModelForm):
    """Form for posting Suggestions, Requests, or Queries on a Calendar entry."""

    class Meta:
        model = CalendarComment
        fields = ["comment_type", "message"]
        widgets = {
            "comment_type": forms.Select(attrs={"class": "form-select"}),
            "message": forms.Textarea(attrs={"class": "form-control", "rows": 2, "placeholder": "Add suggestion, request, or query..."}),
        }

    def clean_message(self):
        return (self.cleaned_data.get("message") or "").strip()
