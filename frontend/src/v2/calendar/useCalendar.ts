import { useEffect, useState } from "react";
import type { CalendarItem, CalendarMonth, Platform, Status } from "./types";

const cache = new Map<string, Promise<CalendarMonth>>();

function mapStatus(raw?: string): Status {
  const s = (raw ?? "").toLowerCase();
  if (s.includes("posted")) return "posted";
  if (s.includes("approved")) return "approved";
  if (s.includes("client")) return "client";
  if (s.includes("admin")) return "admin";
  if (s.includes("change")) return "changes";
  if (s.includes("tl") || s.includes("review")) return "tl";
  if (s.includes("progress")) return "progress";
  return "draft";
}

function mapPlatform(raw?: string): Platform {
  const p = (raw ?? "ig").toLowerCase();
  if (p === "fb" || p === "yt" || p === "gb" || p === "wb") return p;
  return "ig";
}

export function loadMonth(y: number, m: number): Promise<CalendarMonth> {
  const key = `${y}-${String(m + 1).padStart(2, "0")}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(`/api/content/items/`, {
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Calendar API ${r.status}`);
        const raw = await r.json();
        const list = Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : [];
        const items: CalendarItem[] = list
          .map((it: Record<string, unknown>) => {
            const dateStr = String(it.scheduled_date || it.due_date || it.date || "").slice(0, 10);
            if (!dateStr.startsWith(key)) return null;
            const cName = String(it.client_name || "Client");
            return {
              id: String(it.id),
              date: dateStr,
              time: String(it.scheduled_time || "18:30").slice(0, 5),
              client: {
                id: String(it.client ?? "1"),
                name: cName,
                initials: cName.slice(0, 2).toUpperCase(),
                color: "#4F46E5",
              },
              platform: mapPlatform(String(it.platform || "ig")),
              format: String(it.format || "Post") as CalendarItem["format"],
              title: String(it.title || "Untitled"),
              status: mapStatus(String(it.status || "draft")),
              assignee: it.assignee_name
                ? {
                    id: Number(it.assignee ?? 0),
                    name: String(it.assignee_name),
                    initials: String(it.assignee_name).slice(0, 2).toUpperCase(),
                    color: "#0E7490",
                  }
                : null,
              due: String(it.due_date || dateStr).slice(0, 10),
              postUrl: it.post_url ? String(it.post_url) : undefined,
            } as CalendarItem;
          })
          .filter(Boolean) as CalendarItem[];

        return { month: key, items, events: {} } as CalendarMonth;
      });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** Loads the given months (e.g. the visible month plus the week strip's neighbours). */
export function useMonths(keys: [number, number][]) {
  const id = keys.map(([y, m]) => `${y}-${m}`).join("|");
  const [data, setData] = useState<Record<string, CalendarMonth>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    Promise.all(keys.map(([y, m]) => loadMonth(y, m)))
      .then((months) => {
        if (!alive) return;
        setData((prev) => {
          const next = { ...prev };
          months.forEach((mo) => { next[mo.month] = mo; });
          return next;
        });
      })
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt]);

  return { data, loading, error, retry: () => setAttempt((a) => a + 1) };
}
