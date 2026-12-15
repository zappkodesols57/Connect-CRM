import type { CalItem, CalStatus } from "../../mocks/calendar";
import { DayCell } from "./DayCell";
import { ItemChip } from "./ItemChip";
import { STATUS_LABELS } from "./StatusPill";

const DOWS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LEGEND_STATUSES: CalStatus[] = ["draft", "progress", "tl", "changes", "admin", "client", "approved", "posted"];

interface Props {
  year: number;
  monthIndex: number; // 1..12
  selectedDay: string;
  todayStr: string;
  items: CalItem[];
  events: Record<string, string>;
  onOpenDay: (dateStr: string) => void;
}

export function MonthGrid({
  year,
  monthIndex,
  selectedDay,
  todayStr,
  items,
  events,
  onOpenDay,
}: Props) {
  const firstDay = new Date(year, monthIndex - 1, 1);
  const daysInMonth = new Date(year, monthIndex, 0).getDate();
  const prevMonthDays = new Date(year, monthIndex - 1, 0).getDate();

  // Monday = 0 .. Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7;

  const cells: { dateStr: string; dayNum: number; inMonth: boolean }[] = [];

  for (let i = startOffset - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    cells.push({ dateStr: `prev-${d}`, dayNum: d, inMonth: false });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(monthIndex).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ dateStr, dayNum: d, inMonth: true });
  }

  const trailing = (7 - (cells.length % 7)) % 7;
  for (let d = 1; d <= trailing; d++) {
    cells.push({ dateStr: `next-${d}`, dayNum: d, inMonth: false });
  }

  const byDate = new Map<string, CalItem[]>();
  for (const item of items) {
    const arr = byDate.get(item.date) ?? [];
    arr.push(item);
    byDate.set(item.date, arr);
  }

  // Mobile (<720px) agenda dates that have items
  const agendaDates = Array.from(byDate.keys()).sort();

  return (
    <div className="cc-month-wrap">
      {/* Desktop / Tablet Grid */}
      <div className="cc-month-grid-box">
        <div className="cc-dows" aria-hidden="true">
          {DOWS.map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="cc-grid">
          {cells.map((c) => (
            <DayCell
              key={c.dateStr}
              dateStr={c.dateStr}
              dayNum={c.dayNum}
              inCurrentMonth={c.inMonth}
              isToday={c.inMonth && c.dateStr === todayStr}
              isSelected={c.inMonth && c.dateStr === selectedDay}
              holiday={c.inMonth ? events[c.dateStr] : undefined}
              items={c.inMonth ? (byDate.get(c.dateStr) ?? []) : []}
              onOpenDay={onOpenDay}
            />
          ))}
        </div>
      </div>

      {/* Mobile Agenda (<720px) */}
      <div className="cc-agenda">
        {agendaDates.length === 0 ? (
          <div className="cc-empty">No items scheduled this month.</div>
        ) : (
          agendaDates.map((dateStr) => {
            const dt = new Date(`${dateStr}T00:00:00`);
            const wd = dt.toLocaleDateString("en-GB", { weekday: "short" });
            const dayNum = dt.getDate();
            const dayItems = [...(byDate.get(dateStr) ?? [])].sort((a, b) => a.time.localeCompare(b.time));
            return (
              <div key={dateStr} className="cc-agenda-row">
                <button
                  type="button"
                  className="cc-agenda-date"
                  onClick={() => onOpenDay(dateStr)}
                  aria-label={`${dayNum} ${wd}, ${dayItems.length} items, open day view`}
                >
                  <span className="cc-agenda-wd">{wd}</span>
                  <strong className="cc-agenda-num">{dayNum}</strong>
                </button>
                <div className="cc-agenda-chips">
                  {dayItems.map((it) => (
                    <ItemChip key={it.id} item={it} onSelect={() => onOpenDay(dateStr)} />
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Status Legend */}
      <div className="cc-legend" aria-label="Status legend">
        {LEGEND_STATUSES.map((st) => (
          <span key={st} className="cc-legend-item">
            <i className={`cc-legend-dot cc-st-${st}`} />
            {STATUS_LABELS[st]}
          </span>
        ))}
      </div>
    </div>
  );
}
