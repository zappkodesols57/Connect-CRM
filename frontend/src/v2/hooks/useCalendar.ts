import { useCallback, useEffect, useState } from "react";
import { USE_MOCKS } from "../lib/api";
import { getMockCalendar, type CalResponse } from "../mocks/calendar";

export interface UseCalendarResult {
  data: CalResponse | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useCalendar(month: string, client: string, mine: boolean): UseCalendarResult {
  const [data, setData] = useState<CalResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refetch = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function load() {
      if (USE_MOCKS) {
        await new Promise((r) => setTimeout(r, 120));
        if (!cancelled) {
          setData(getMockCalendar(month, client, mine));
          setLoading(false);
        }
        return;
      }

      try {
        const params = new URLSearchParams({ month, client: client || "all" });
        if (mine) params.set("mine", "1");
        const res = await fetch(`/api/calendar/?${params.toString()}`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as CalResponse;
        if (!cancelled) {
          setData(json);
          setLoading(false);
        }
      } catch {
        // Fallback to typed mock until /api/calendar/ endpoint is live
        if (!cancelled) {
          setData(getMockCalendar(month, client, mine));
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [month, client, mine, tick]);

  return { data, loading, error, refetch };
}
