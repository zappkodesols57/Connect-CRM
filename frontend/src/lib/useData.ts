import { useCallback, useEffect, useRef, useState } from "react";

/** Loads data, reloads when deps change or when anything calls refreshAll(). */
export function useData<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    const n = ++seq.current;
    setLoading(true);
    load().then(
      (d) => { if (n === seq.current) { setData(d); setError(null); setLoading(false); } },
      (e: Error) => { if (n === seq.current) { setError(e.message); setLoading(false); } }
    );
  }, deps);
  useEffect(() => {
    run();
    window.addEventListener("cc:data", run);
    return () => window.removeEventListener("cc:data", run);
  }, [run]);
  return { data, error, loading, reload: run, setData };
}
