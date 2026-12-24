import { useEffect, useRef } from "react";
import { api } from "./api";
import { refreshAll } from "./http";
import type { LiveMarkers } from "./types";

export const COMMENTS_CHANGED = "cc:comments";
const EVERY_MS = 4000;

/** Asks the server every few seconds "is there anything new?" and reloads open data only when there is.
    Mounted once in AppShell. Stops while the browser tab is hidden and catches up when it is shown again. */
export function useLive(taskId: number | null) {
  const last = useRef<LiveMarkers | null>(null);
  useEffect(() => {
    let stopped = false, busy = false;
    let comments: string | null | undefined;
    const check = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const now = await api.live(taskId);
        if (stopped) return;
        const before = last.current;
        last.current = now;
        if (before && (before.tasks !== now.tasks || before.notes !== now.notes)) refreshAll();
        if (taskId && comments !== now.comments) window.dispatchEvent(new Event(COMMENTS_CHANGED));
        comments = now.comments;
      } catch { /* offline or signed out: try again next time */ } finally { busy = false; }
    };
    check();
    const timer = setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [taskId]);
}
