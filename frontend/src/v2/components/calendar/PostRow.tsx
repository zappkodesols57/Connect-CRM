import { Link } from "react-router";
import type { CalItem } from "../../mocks/calendar";
import { PlatformBadge } from "./PlatformBadge";
import { StatusPill } from "./StatusPill";

export function PostRow({ item, isClientRole }: { item: CalItem; isClientRole: boolean }) {
  return (
    <div className="cc-row-card">
      <div className="cc-row-time">{item.time}</div>
      <PlatformBadge platform={item.platform} />
      <div className="cc-row-main">
        <div className="cc-row-title">{item.title}</div>
        <div className="cc-row-sub">
          {item.client.name} · {item.platform.toUpperCase()} {item.format}
        </div>
      </div>
      <StatusPill status={item.status} isClient={isClientRole} />
      {item.status === "posted" && item.postUrl ? (
        <a
          href={item.postUrl}
          target="_blank"
          rel="noreferrer"
          className="cc-link-btn"
        >
          View post
        </a>
      ) : (
        <Link to={`/v2/creative/${item.id}`} className="cc-link-btn">
          Open
        </Link>
      )}
    </div>
  );
}
