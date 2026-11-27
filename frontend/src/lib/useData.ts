import { useEffect, useState, useCallback } from "react";
import { api } from "./api";
export function useData<T = any>(path: string | null, interval = 0) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    if (!path) {
      setLoading(false);
      return;
    }
    try {
      const d = await api<T>(path);
      setData(d);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    if (!path) {
      setLoading(false);
      return;
    }
    api<T>(path)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    let timer: ReturnType<typeof setInterval> | undefined;
    if (interval)
      timer = setInterval(() => {
        if (alive) void refresh();
      }, interval);
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [path, interval, refresh]);
  return { data, setData, error, loading, refresh };
}
