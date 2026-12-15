import type { CalItem } from "../../mocks/calendar";
import { ItemChip } from "./ItemChip";

interface Props {
  dateStr: string;
  dayNum: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  holiday?: string;
  items: CalItem[];
  onOpenDay: (dateStr: string) => void;
}

export function DayCell({
  dateStr,
  dayNum,
  inCurrentMonth,
  isToday,
  isSelected,
  holiday,
  items,
  onOpenDay,
}: Props) {
  if (!inCurrentMonth) {
    return (
      <div className="cc-day-cell cc-day-outside" aria-hidden="true">
        <span className="cc-day-num">{dayNum}</span>
      </div>
    );
  }

  const sorted = [...items].sort((a, b) => a.time.localeCompare(b.time));
  const visible = sorted.slice(0, 3);
  const extra = sorted.length - visible.length;
  const dt = new Date(`${dateStr}T00:00:00`);
  const monthName = dt.toLocaleDateString("en-GB", { month: "long" });
  const itemWord = sorted.length === 1 ? "item" : "items";

  return (
    <div className={`cc-day-cell ${isSelected ? "cc-day-selected" : ""}`}>
      <div className="cc-day-top">
        <button
          type="button"
          className={`cc-day-num-btn ${isToday ? "cc-day-today" : ""}`}
          onClick={() => onOpenDay(dateStr)}
          aria-label={`${dayNum} ${monthName}, ${sorted.length} ${itemWord}, open day view`}
        >
          {dayNum}
        </button>
        {sorted.length > 0 && (
          <span className="cc-day-count">{sorted.length} {itemWord}</span>
        )}
      </div>

      {holiday && <div className="cc-holiday">{holiday}</div>}

      <div className="cc-day-chips">
        {visible.map((item) => (
          <ItemChip key={item.id} item={item} onSelect={() => onOpenDay(dateStr)} />
        ))}
        {extra > 0 && (
          <button
            type="button"
            className="cc-more-btn"
            onClick={() => onOpenDay(dateStr)}
          >
            +{extra} more
          </button>
        )}
      </div>
    </div>
  );
}
