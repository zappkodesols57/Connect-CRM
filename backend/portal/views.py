from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import LoginView, LogoutView
from django.core.paginator import Paginator
from django.shortcuts import get_object_or_404, redirect, render

from .forms import CalendarCommentForm, CalendarEntryForm, ClientBrandProfileForm
from .models import CalendarComment, CalendarEntry, ClientBrandProfile


def _is_admin(user):
    return user.is_superuser or user.is_staff or getattr(user, "role", "") == "admin"


def _can_manage_calendar(user):
    if _is_admin(user):
        return True
    role = getattr(user, "role", "")
    if role in ("manager", "team_lead"):
        return True
    return user.groups.filter(name__in=["Manager", "Team Lead"]).exists()


class PortalLoginView(LoginView):
    template_name = "portal/login.html"
    redirect_authenticated_user = True


class PortalLogoutView(LogoutView):
    next_page = "portal:login"


@login_required
def admin_dashboard(request):
    """Admin Dashboard with KPI summary and recent calendar entries."""
    total_clients = ClientBrandProfile.objects.filter(is_active=True).count()
    total_calendars = CalendarEntry.objects.count()
    exceeded_count = sum(1 for entry in CalendarEntry.objects.select_related("client") if entry.is_revision_exceeded)
    recent_comments = CalendarComment.objects.select_related("calendar_entry", "author")[:5]

    paginator = Paginator(CalendarEntry.objects.select_related("client", "created_by"), 10)
    page_obj = paginator.get_page(request.GET.get("page"))

    return render(
        request,
        "portal/admin_dashboard.html",
        {
            "total_clients": total_clients,
            "total_calendars": total_calendars,
            "exceeded_count": exceeded_count,
            "recent_comments": recent_comments,
            "page_obj": page_obj,
        },
    )


@login_required
def client_list(request):
    """Paginated list of Client Brand Profiles."""
    queryset = ClientBrandProfile.objects.all()
    paginator = Paginator(queryset, 10)
    page_obj = paginator.get_page(request.GET.get("page"))
    return render(request, "portal/client_list.html", {"page_obj": page_obj})


@login_required
def client_create(request):
    """Create a new Client with Brand Hub details."""
    if request.method == "POST":
        form = ClientBrandProfileForm(request.POST)
        if form.is_valid():
            client = form.save(commit=False)
            client.created_by = request.user
            client.save()
            messages.success(request, f"Client '{client.name}' created successfully.")
            return redirect("portal:client_list")
    else:
        form = ClientBrandProfileForm()
    return render(request, "portal/client_form.html", {"form": form, "title": "Add Client & Brand Hub"})


@login_required
def client_edit(request, pk):
    """Edit an existing Client Brand Profile."""
    client = get_object_or_404(ClientBrandProfile, pk=pk)
    if request.method == "POST":
        form = ClientBrandProfileForm(request.POST, instance=client)
        if form.is_valid():
            form.save()
            messages.success(request, f"Client '{client.name}' updated.")
            return redirect("portal:client_list")
    else:
        form = ClientBrandProfileForm(instance=client)
    return render(request, "portal/client_form.html", {"form": form, "title": f"Edit {client.name}"})


@login_required
def admin_calendar_list(request):
    """Admin view of all Calendars (created by Admin or Manager/Team Lead)."""
    queryset = CalendarEntry.objects.select_related("client", "created_by")
    paginator = Paginator(queryset, 10)
    page_obj = paginator.get_page(request.GET.get("page"))
    return render(
        request,
        "portal/calendar_list.html",
        {"page_obj": page_obj, "portal_mode": "Admin", "can_manage": True},
    )


@login_required
def team_calendar_list(request):
    """Team Portal view: Manager/Team Lead can create/edit; Team Members can view & comment."""
    queryset = CalendarEntry.objects.select_related("client", "created_by")
    paginator = Paginator(queryset, 10)
    page_obj = paginator.get_page(request.GET.get("page"))
    return render(
        request,
        "portal/calendar_list.html",
        {"page_obj": page_obj, "portal_mode": "Team", "can_manage": _can_manage_calendar(request.user)},
    )


@login_required
def calendar_create(request):
    """Create a Calendar entry (Admin or Manager/Team Lead)."""
    if not _can_manage_calendar(request.user):
        messages.error(request, "Only Admin, Manager, or Team Lead can create calendar entries.")
        return redirect("portal:team_calendar_list")

    if request.method == "POST":
        form = CalendarEntryForm(request.POST)
        if form.is_valid():
            entry = form.save(commit=False)
            entry.created_by = request.user
            entry.save()
            messages.success(request, f"Calendar entry '{entry.title}' created.")
            return redirect("portal:admin_calendar_list" if _is_admin(request.user) else "portal:team_calendar_list")
    else:
        form = CalendarEntryForm()
    return render(request, "portal/calendar_form.html", {"form": form, "title": "Create Calendar Entry"})


@login_required
def calendar_edit(request, pk):
    """Update a Calendar entry (Admin or Manager/Team Lead)."""
    if not _can_manage_calendar(request.user):
        messages.error(request, "Only Admin, Manager, or Team Lead can edit calendar entries.")
        return redirect("portal:calendar_detail", pk=pk)

    entry = get_object_or_404(CalendarEntry, pk=pk)
    if request.method == "POST":
        form = CalendarEntryForm(request.POST, instance=entry)
        if form.is_valid():
            form.save()
            messages.success(request, f"Calendar entry '{entry.title}' updated.")
            return redirect("portal:calendar_detail", pk=entry.pk)
    else:
        form = CalendarEntryForm(instance=entry)
    return render(request, "portal/calendar_form.html", {"form": form, "title": f"Edit {entry.title}"})


@login_required
def calendar_detail(request, pk):
    """View Calendar entry details and post Suggestions, Requests, or Queries."""
    entry = get_object_or_404(CalendarEntry.objects.select_related("client", "created_by"), pk=pk)
    if request.method == "POST":
        comment_form = CalendarCommentForm(request.POST)
        if comment_form.is_valid():
            comment = comment_form.save(commit=False)
            comment.calendar_entry = entry
            comment.author = request.user
            comment.save()
            messages.success(request, f"{comment.get_comment_type_display()} added.")
            return redirect("portal:calendar_detail", pk=entry.pk)
    else:
        comment_form = CalendarCommentForm()

    comments_paginator = Paginator(entry.comments.select_related("author"), 10)
    comments_page = comments_paginator.get_page(request.GET.get("page"))

    return render(
        request,
        "portal/calendar_detail.html",
        {
            "entry": entry,
            "comment_form": comment_form,
            "page_obj": comments_page,
            "can_manage": _can_manage_calendar(request.user),
        },
    )
