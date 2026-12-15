import type { ReactNode } from "react";
import { PLATFORM_LABEL, STATUS_LABEL, STEP_LEVEL } from "../lib/constants";
import type { Platform, Status } from "../types";

const PATHS: Record<string, ReactNode> = {
  dashboard: <path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" />,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  clients: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  approvals: <><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>,
  tasks: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  reports: <path d="M18 20V10M12 20V4M6 20v-6" />,
  logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  menu: <path d="M3 12h18M3 6h18M3 18h18" />,
  search: <><circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" /></>,
  bell: <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />,
  left: <path d="M15 18l-6-6 6-6" />,
  right: <path d="M9 6l6 6-6 6" />,
  image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" /></>,
  video: <><rect x="2" y="6" width="14" height="12" rx="2" /><path d="M22 8l-6 4 6 4z" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></>,
  check: <path d="M5 12l5 5 9-10" />,
  play: <path d="M8 5v14l11-7z" fill="currentColor" />
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  return <span className={`badge st-${status}`}>{label ?? STATUS_LABEL[status]}</span>;
}

export function PlatformTag({ platform, small }: { platform: Platform; small?: boolean }) {
  return <span className={`pf pf-${platform}`} title={PLATFORM_LABEL[platform]} style={small ? undefined : { width: 26, height: 22 }}>{platform.toUpperCase()}</span>;
}

export function Avatar({ initials, color, size }: { initials: string; color: string; size?: "lg" }) {
  return <span className={`avatar${size === "lg" ? " avatar-lg" : ""}`} style={{ background: color }}>{initials}</span>;
}

export function Progress({ value, label, danger }: { value: number; label?: string; danger?: boolean }) {
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${value}%`, background: danger ? "#F04438" : undefined }} />
    </div>
  );
}

/** Editor → TL → Admin → Client bar used on calendar previews. */
export function StepsBar({ status }: { status: Status }) {
  const lvl = STEP_LEVEL[status];
  return (
    <div className="steps-bar">
      {[0, 1, 2, 3].map((i) => <i key={i} className={i < lvl ? "done" : i === lvl ? "current" : ""} />)}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="small muted" style={{ padding: 12 }}>{children}</p>;
}
