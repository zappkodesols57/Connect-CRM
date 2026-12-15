import { Link } from "react-router";
import type { CalItem, CalStatus } from "../../mocks/calendar";
import { PlatformBadge } from "./PlatformBadge";
import { StatusPill } from "./StatusPill";

function formatTime12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${mStr} ${suffix}`;
}

function approvalStage(status: CalStatus): number {
  if (status === "draft" || status === "progress" || status === "changes") return 0; // Editor
  if (status === "tl") return 1; // Review
  if (status === "admin") return 2; // Admin
  return 3; // Client / Approved / Posted
}

export function CreativeRow({ item, isClientRole }: { item: CalItem; isClientRole: boolean }) {
  const stage = approvalStage(item.status);

  return (
    <div className="cc-row-card">
      <PlatformBadge platform={item.platform} />
      <div className="cc-row-main">
        <div className="cc-row-title">{item.title}</div>
        <div className="cc-row-sub">
          {item.client.name} · {item.platform.toUpperCase()} {item.format} · posts {formatTime12(item.time)}
        </div>
        {!isClientRole && (
          <div className="cc-row-meta">
            {item.assignee && (
              <span className="cc-assignee">
                <span className="cc-avatar" style={{ background: item.assignee.color }}>
                  {item.assignee.initials}
                </span>
                {item.assignee.name}
              </span>
            )}
            <div className="cc-4bar" aria-label="Approval progress">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={
                    idx < stage ? "is-done" : idx === stage ? "is-current" : "is-upcoming"
                  }
                />
              ))}
            </div>
          </div>
        )}
      </div>
      <StatusPill status={item.status} isClient={isClientRole} />
      <Link to={`/v2/creative/${item.id}`} className="cc-link-btn">
        {isClientRole ? "Review" : "Open"}
      </Link>
    </div>
  );
}
