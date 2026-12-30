import { useEffect, useState } from "react";
import { pcTime } from "@/lib/platform";
import type { PcDay } from "@/lib/pcTime";

/** The recorded on and idle time of the last `days` days, read again every half minute. */
export function usePcTime(days: number, enabled = true): PcDay[] {
  const [list, setList] = useState<PcDay[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () => void pcTime(days).then((x) => alive && setList(x)).catch(() => {});
    load();
    const iv = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [days, enabled]);
  return list;
}
