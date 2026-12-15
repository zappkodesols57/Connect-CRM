import type { CalItem } from "../../mocks/calendar";
import { CreativeRow } from "./CreativeRow";
import { PostRow } from "./PostRow";
import { WeekStrip } from "./WeekStrip";

interface Props {
  selectedDay: string;
  itemsByDate: Map<string, CalItem[]>;
  isClientRole: boolean;
  onBackToMonth: () => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onSelectDay: (dateStr: string) => void;
}

export function DayView({
  selectedDay,
  itemsByDate,
  isClientRole,
  onBackToMonth,
  onPrevDay,
  onNextDay,
  onSelectDay,
}: Props) {
  const dt = new Date(`${selectedDay}T00:00:00`);
  const bigTitle = dt.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const dayItems = [...(itemsByDate.get(selectedDay) ?? [])].sort((a, b) => a.time.localeCompare(b.time));
  const posts = dayItems.filter((i) => i.status === "approved" || i.status === "posted");
  const creatives = dayItems.filter((i) => i.status !== "approved" && i.status !== "posted");

  return (
    <div className="cc-day-view">
      <div className="cc-day-header-card">
        <div className="cc-day-header-top">
          <button type="button" className="cc-btn" onClick={onBackToMonth}>
            ← Back to month
          </button>
          <div className="cc-day-nav">
            <button type="button" className="cc-btn cc-icon-btn" onClick={onPrevDay} aria-label="Previous day">◀</button>
            <button type="button" className="cc-btn cc-icon-btn" onClick={onNextDay} aria-label="Next day">▶</button>
          </div>
        </div>
        <h2 className="cc-day-title">{bigTitle}</h2>
        <WeekStrip selectedDay={selectedDay} itemsByDate={itemsByDate} onSelectDay={onSelectDay} />
      </div>

      <div className="cc-day-columns">
        <section className="cc-day-section">
          <h3 className="cc-section-title">Posts ({posts.length})</h3>
          {posts.length === 0 ? (
            <div className="cc-empty">No posts going live on this date.</div>
          ) : (
            <div className="cc-row-list">
              {posts.map((item) => (
                <PostRow key={item.id} item={item} isClientRole={isClientRole} />
              ))}
            </div>
          )}
        </section>

        <section className="cc-day-section">
          <h3 className="cc-section-title">
            {isClientRole ? `Waiting for your review (${creatives.length})` : `Creatives in progress (${creatives.length})`}
          </h3>
          {creatives.length === 0 ? (
            <div className="cc-empty">
              {isClientRole ? "Nothing waiting for you on this date." : "No creatives in progress for this date."}
            </div>
          ) : (
            <div className="cc-row-list">
              {creatives.map((item) => (
                <CreativeRow key={item.id} item={item} isClientRole={isClientRole} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
