import type { CalItem } from "../../mocks/calendar";

interface Props {
  selectedDay: string;
  itemsByDate: Map<string, CalItem[]>;
  onSelectDay: (dateStr: string) => void;
}

export function WeekStrip({ selectedDay, itemsByDate, onSelectDay }: Props) {
  const base = new Date(`${selectedDay}T00:00:00`);
  const dow = (base.getDay() + 6) % 7; // Mon=0..Sun=6
  const monday = new Date(base);
  monday.setDate(base.getDate() - dow);

  const days = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    const dateStr = `${y}-${m}-${d}`;
    const count = (itemsByDate.get(dateStr) ?? []).length;
    return {
      dateStr,
      wd: dt.toLocaleDateString("en-GB", { weekday: "short" }),
      num: dt.getDate(),
      count,
    };
  });

  return (
    <div className="cc-week-strip" role="group" aria-label="Week days">
      {days.map((d) => {
        const active = d.dateStr === selectedDay;
        const countLabel = d.count === 0 ? "—" : d.count === 1 ? "1 item" : `${d.count} items`;
        return (
          <button
            key={d.dateStr}
            type="button"
            className={`cc-week-btn ${active ? "is-active" : ""}`}
            onClick={() => onSelectDay(d.dateStr)}
            aria-pressed={active}
          >
            <span className="cc-week-wd">{d.wd}</span>
            <strong className="cc-week-num">{d.num}</strong>
            <span className="cc-week-count">{countLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
