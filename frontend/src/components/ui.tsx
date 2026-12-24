import type { ReactNode } from "react";
import { PLATFORM, STAGE, stageLabel, typeLabel, visual, type Visual } from "../lib/constants";
import type { Platform, Role, TaskSummary, UserBrief } from "../lib/types";

export function PlatformBadge({ p, size = "sm" }: { p: Platform; size?: "sm" | "md" }) {
  return <span className={`cc-pb cc-pb-${size}`} style={{ background: PLATFORM[p].color }} title={PLATFORM[p].name}>{PLATFORM[p].short}</span>;
}

/** Every platform of a task; older tasks have only one. */
export const platformsOf = (t: Pick<TaskSummary, "platform" | "platforms">): Platform[] => (t.platforms?.length ? t.platforms : [t.platform]);
export const platformNames = (t: Pick<TaskSummary, "platform" | "platforms">) => platformsOf(t).map((p) => PLATFORM[p].name).join(", ");

/** Badges for all platforms of a task: two at most, then "+N", so the title keeps its space. */
export function PlatformBadges({ task, size = "sm" }: { task: Pick<TaskSummary, "platform" | "platforms">; size?: "sm" | "md" }) {
  const all = platformsOf(task);
  return (
    <span className="cc-pbs" title={platformNames(task)}>
      {all.slice(0, 2).map((p) => <PlatformBadge key={p} p={p} size={size} />)}
      {all.length > 2 && <span className={`cc-pb cc-pb-${size} cc-pb-more`}>+{all.length - 2}</span>}
    </span>
  );
}

export function StagePill({ task, v, role }: { task?: Pick<TaskSummary, "stage" | "clientApproved">; v?: Visual; role?: Role | null }) {
  const key = v ?? visual(task!);
  const s = STAGE[key];
  return <span className="cc-pill" style={{ background: s.bg, color: s.fg }}><i style={{ background: s.solid }} />{stageLabel(key, role)}</span>;
}

export function Avatar({ u, size = 28 }: { u: Pick<UserBrief, "initials" | "color" | "name">; size?: number }) {
  return <span className="cc-avatar" style={{ background: u.color, width: size, height: size, fontSize: size * 0.38 }} title={u.name}>{u.initials}</span>;
}

export function Avatars({ users, max = 3 }: { users: UserBrief[]; max?: number }) {
  if (!users.length) return <span className="cc-faint">Unassigned</span>;
  return (
    <span className="cc-avatars" aria-label={users.map((u) => u.name).join(", ")}>
      {users.slice(0, max).map((u) => <Avatar key={u.id} u={u} size={26} />)}
      {users.length > max && <span className="cc-avatar cc-avatar-more">+{users.length - max}</span>}
    </span>
  );
}

export function ClientDot({ c, size = 22 }: { c: { initials: string; color: string; name: string; logoUrl?: string | null }; size?: number }) {
  const radius = size > 30 ? 10 : 6;
  if (c.logoUrl) {
    return (
      <span className="cc-client-dot" style={{ background: "#fff", width: size, height: size, borderRadius: radius, overflow: "hidden", border: "1px solid var(--cc-border)" }} aria-hidden="true">
        <img src={c.logoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </span>
    );
  }
  return <span className="cc-client-dot" style={{ background: c.color, width: size, height: size, fontSize: Math.max(9, size * 0.42), borderRadius: radius }} aria-hidden="true">{c.initials}</span>;
}

export function Bar({ pct, color = "var(--cc-primary)", label }: { pct: number; color?: string; label?: string }) {
  return <div className="cc-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}><span style={{ width: `${Math.min(100, pct)}%`, background: color }} /></div>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="cc-empty"><b>{title}</b>{children && <span>{children}</span>}</div>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="cc-alert cc-alert-danger" role="alert">{message}{onRetry && <button className="cc-btn cc-btn-sm" onClick={onRetry}>Retry</button>}</div>;
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return <div className="cc-skel" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <span key={i} />)}</div>;
}

export const TypeTag = ({ t }: { t: string }) => <span className="cc-type">{typeLabel(t)}</span>;
