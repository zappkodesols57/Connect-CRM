import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { CalendarToolbar } from "../components/calendar/CalendarToolbar";
import { DayView } from "../components/calendar/DayView";
import { FiltersBar } from "../components/calendar/FiltersBar";
import { MonthGrid } from "../components/calendar/MonthGrid";
import { SummaryCards } from "../components/calendar/SummaryCards";
import { useCalendar } from "../hooks/useCalendar";
import { MOCK_CLIENTS, type CalItem, type CalPlatform } from "../mocks/calendar";
import "../styles/calendar.css";

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function clampDay(year: number, month: number, dayNum: number): string {
  const max = new Date(year, month, 0).getDate();
  const clamped = Math.min(dayNum, max);
  return `${year}-${String(month).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
}

function shiftDate(iso: string, deltaDays: number): string {
  const dt = new Date(`${iso}T00:00:00`);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export default function CalendarPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const role = (user?.role ?? "admin").toLowerCase();
  const isClientRole = role === "client";
  const isEmployeeRole = role === "employee" || role === "designer" || role === "editor" || role === "writer";

  const today = todayIso();
  const defaultMonth = today.slice(0, 7);

  const month = searchParams.get("month") || defaultMonth;
  const day = searchParams.get("day") || today;
  const view = (searchParams.get("view") === "day" ? "day" : "month") as "month" | "day";
  const selectedClient = isClientRole ? "all" : (searchParams.get("client") || "all");

  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr) || new Date().getFullYear();
  const monthIndex = Number(monthStr) || new Date().getMonth() + 1;

  const [mine, setMine] = useState<boolean>(isEmployeeRole);
  const [activePlatforms, setActivePlatforms] = useState<CalPlatform[]>(["ig", "fb", "yt", "gb", "wb"]);

  const { data, loading, error, refetch } = useCalendar(month, selectedClient, isEmployeeRole && mine);

  const updateUrl = (next: Record<string, string>) => {
    const merged = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(next)) {
      merged.set(k, v);
    }
    setSearchParams(merged);
  };

  // Role-based filtering (client only sees client_review, approved, posted)
  const visibleItems = useMemo(() => {
    const raw = data?.items ?? [];
    return raw.filter((item) => {
      if (!activePlatforms.includes(item.platform)) return false;
      if (isClientRole) {
        return item.status === "client" || item.status === "approved" || item.status === "posted";
      }
      return true;
    });
  }, [data, activePlatforms, isClientRole]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalItem[]>();
    for (const item of visibleItems) {
      const arr = map.get(item.date) ?? [];
      arr.push(item);
      map.set(item.date, arr);
    }
    return map;
  }, [visibleItems]);

  const summaryItems = useMemo(() => {
    if (view === "day") return itemsByDate.get(day) ?? [];
    return visibleItems;
  }, [view, itemsByDate, day, visibleItems]);

  const handleMonthChange = (newMonthIdx: number) => {
    const newMonth = `${year}-${String(newMonthIdx).padStart(2, "0")}`;
    const dayNum = Number(day.split("-")[2]) || 1;
    updateUrl({ month: newMonth, day: clampDay(year, newMonthIdx, dayNum), view: "month" });
  };

  const handleYearChange = (newYear: number) => {
    const newMonth = `${newYear}-${String(monthIndex).padStart(2, "0")}`;
    const dayNum = Number(day.split("-")[2]) || 1;
    updateUrl({ month: newMonth, day: clampDay(newYear, monthIndex, dayNum), view: "month" });
  };

  const handlePrev = () => {
    if (view === "day") {
      const nextDay = shiftDate(day, -1);
      updateUrl({ day: nextDay, month: nextDay.slice(0, 7) });
    } else {
      const d = new Date(year, monthIndex - 2, 1);
      const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      updateUrl({ month: m, day: clampDay(d.getFullYear(), d.getMonth() + 1, Number(day.split("-")[2]) || 1) });
    }
  };

  const handleNext = () => {
    if (view === "day") {
      const nextDay = shiftDate(day, 1);
      updateUrl({ day: nextDay, month: nextDay.slice(0, 7) });
    } else {
      const d = new Date(year, monthIndex, 1);
      const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      updateUrl({ month: m, day: clampDay(d.getFullYear(), d.getMonth() + 1, Number(day.split("-")[2]) || 1) });
    }
  };

  const handleToday = () => {
    updateUrl({ month: defaultMonth, day: today });
  };

  const handleOpenDay = (dateStr: string) => {
    updateUrl({ day: dateStr, month: dateStr.slice(0, 7), view: "day" });
  };

  const togglePlatform = (pf: CalPlatform) => {
    setActivePlatforms((prev) =>
      prev.includes(pf) ? prev.filter((x) => x !== pf) : [...prev, pf]
    );
  };

  return (
    <div className="cc-page">
      <div className="cc-page-head">
        <h1 className="cc-page-title">Content calendar</h1>
        {(role === "admin" || role === "manager") && (
          <button type="button" className="cc-btn cc-btn-primary">
            + New creative
          </button>
        )}
      </div>

      <CalendarToolbar
        view={view}
        year={year}
        monthIndex={monthIndex}
        onPrev={handlePrev}
        onNext={handleNext}
        onMonthChange={handleMonthChange}
        onYearChange={handleYearChange}
        onToday={handleToday}
        onViewChange={(v) => updateUrl({ view: v })}
      />

      <FiltersBar
        isClientRole={isClientRole}
        isEmployeeRole={isEmployeeRole}
        clients={MOCK_CLIENTS}
        selectedClient={selectedClient}
        onClientChange={(c) => updateUrl({ client: c })}
        activePlatforms={activePlatforms}
        onTogglePlatform={togglePlatform}
        mine={mine}
        onMineChange={setMine}
      />

      <SummaryCards items={summaryItems} isClientRole={isClientRole} />

      {loading ? (
        <div className="cc-skeleton" aria-label="Loading calendar" />
      ) : error ? (
        <div className="cc-empty">
          <p>{error}</p>
          <button type="button" className="cc-btn" onClick={refetch} style={{ marginTop: 10 }}>
            Try again
          </button>
        </div>
      ) : view === "month" ? (
        <MonthGrid
          year={year}
          monthIndex={monthIndex}
          selectedDay={day}
          todayStr={today}
          items={visibleItems}
          events={data?.events ?? {}}
          onOpenDay={handleOpenDay}
        />
      ) : (
        <DayView
          selectedDay={day}
          itemsByDate={itemsByDate}
          isClientRole={isClientRole}
          onBackToMonth={() => updateUrl({ view: "month" })}
          onPrevDay={() => {
            const d = shiftDate(day, -1);
            updateUrl({ day: d, month: d.slice(0, 7) });
          }}
          onNextDay={() => {
            const d = shiftDate(day, 1);
            updateUrl({ day: d, month: d.slice(0, 7) });
          }}
          onSelectDay={(d) => updateUrl({ day: d, month: d.slice(0, 7) })}
        />
      )}
    </div>
  );
}
