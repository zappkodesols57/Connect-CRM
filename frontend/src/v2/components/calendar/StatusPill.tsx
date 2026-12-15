import type { CalStatus } from "../../mocks/calendar";

export const STATUS_LABELS: Record<CalStatus, string> = {
  draft: "Draft",
  progress: "In progress",
  tl: "TL review",
  changes: "Changes requested",
  admin: "Admin review",
  client: "Client review",
  approved: "Scheduled",
  posted: "Posted",
};

export function StatusPill({ status, isClient = false }: { status: CalStatus; isClient?: boolean }) {
  const label = isClient && status === "client" ? "Needs your review" : STATUS_LABELS[status];
  return <span className={`cc-status cc-st-${status}`}>{label}</span>;
}
