import type { CalItem } from "../../mocks/calendar";

export function SummaryCards({
  items,
  isClientRole,
}: {
  items: CalItem[];
  isClientRole: boolean;
}) {
  const total = items.length;
  const posts = items.filter((i) => i.status === "approved" || i.status === "posted").length;
  const awaiting = items.filter((i) => i.status === "tl" || i.status === "admin" || i.status === "client").length;
  const inProd = items.filter((i) => i.status === "draft" || i.status === "progress" || i.status === "changes").length;

  const cards = isClientRole
    ? [
        { label: "Total items", value: total },
        { label: "Posts scheduled or live", value: posts },
        { label: "Waiting for your review", value: awaiting },
      ]
    : [
        { label: "Total items", value: total },
        { label: "Posts scheduled or live", value: posts },
        { label: "Awaiting approval", value: awaiting },
        { label: "In production", value: inProd },
      ];

  return (
    <section className="cc-summary-grid" aria-label="Summary">
      {cards.map((c) => (
        <div key={c.label} className="cc-summary-card">
          <span className="cc-summary-label">{c.label}</span>
          <strong className="cc-summary-value">{c.value}</strong>
        </div>
      ))}
    </section>
  );
}
