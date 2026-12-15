import type { CalItem } from "../../mocks/calendar";
import { PlatformBadge } from "./PlatformBadge";

export function ItemChip({
  item,
  onSelect,
}: {
  item: CalItem;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`cc-item-chip cc-st-${item.status}`}
      onClick={onSelect}
      title={`${item.time} · ${item.title}`}
    >
      <PlatformBadge platform={item.platform} />
      <span className="cc-item-chip-title">{item.title}</span>
    </button>
  );
}
