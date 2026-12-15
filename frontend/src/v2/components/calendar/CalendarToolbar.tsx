const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

interface Props {
  view: "month" | "day";
  year: number;
  monthIndex: number; // 1..12
  onPrev: () => void;
  onNext: () => void;
  onMonthChange: (monthIndex: number) => void;
  onYearChange: (year: number) => void;
  onToday: () => void;
  onViewChange: (view: "month" | "day") => void;
}

export function CalendarToolbar({
  view,
  year,
  monthIndex,
  onPrev,
  onNext,
  onMonthChange,
  onYearChange,
  onToday,
  onViewChange,
}: Props) {
  const currentYear = new Date().getFullYear();
  const years = [currentYear - 1, currentYear, currentYear + 1];
  if (!years.includes(year)) years.unshift(year);

  return (
    <div className="cc-toolbar">
      <div className="cc-toolbar-left">
        <button
          type="button"
          className="cc-btn cc-icon-btn"
          onClick={onPrev}
          aria-label={view === "month" ? "Previous month" : "Previous day"}
        >
          ◀
        </button>

        <select
          aria-label="Month"
          className="cc-select"
          value={monthIndex}
          onChange={(e) => onMonthChange(Number(e.target.value))}
        >
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>{m}</option>
          ))}
        </select>

        <select
          aria-label="Year"
          className="cc-select"
          value={year}
          onChange={(e) => onYearChange(Number(e.target.value))}
        >
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>

        <button
          type="button"
          className="cc-btn cc-icon-btn"
          onClick={onNext}
          aria-label={view === "month" ? "Next month" : "Next day"}
        >
          ▶
        </button>

        <button type="button" className="cc-btn" onClick={onToday}>
          Today
        </button>
      </div>

      <div className="cc-segmented" role="group" aria-label="Calendar view">
        <button
          type="button"
          aria-pressed={view === "month"}
          onClick={() => onViewChange("month")}
        >
          Month
        </button>
        <button
          type="button"
          aria-pressed={view === "day"}
          onClick={() => onViewChange("day")}
        >
          Day
        </button>
      </div>
    </div>
  );
}
