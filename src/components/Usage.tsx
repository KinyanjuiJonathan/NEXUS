import { useEffect } from "react";
import { native, usagePing } from "@/lib/platform";
import { nexus, useNexus } from "@/store";

/** "Windows 11" or "Windows 10", from the browser engine's own answer. */
export async function windowsName(): Promise<string> {
  try {
    const ua = (navigator as unknown as { userAgentData?: { getHighEntropyValues(k: string[]): Promise<{ platformVersion?: string }> } }).userAgentData;
    const major = Number((await ua?.getHighEntropyValues(["platformVersion"]))?.platformVersion?.split(".")[0]);
    return major >= 13 ? "Windows 11" : major > 0 ? "Windows 10" : "Windows";
  } catch {
    return "Windows";
  }
}

/** Whether this PC still has to be counted today (days are in UTC). */
export function countDue(usageDay: string | null, now: number): boolean {
  return usageDay !== new Date(now).toISOString().slice(0, 10);
}

/** Count this PC once a day, by itself, from the first start. What is sent is described in Settings → Backup & privacy. */
export function useUsage() {
  const ready = useNexus((s) => s.ready);
  useEffect(() => {
    if (!ready || !native) return;
    let busy = false;
    const run = async () => {
      if (busy || !countDue(nexus().settings.usageDay, Date.now())) return;
      busy = true;
      try {
        await usagePing(await windowsName());
        await nexus().setSetting("usageDay", new Date().toISOString().slice(0, 10));
      } catch {
        /* no connection: tried again every 5 minutes, and as soon as there is one */
      } finally {
        busy = false;
      }
    };
    const quiet = () => void run();
    const first = setTimeout(quiet, 5_000);
    const again = setInterval(quiet, 5 * 60_000);
    window.addEventListener("online", quiet);
    return () => {
      clearTimeout(first);
      clearInterval(again);
      window.removeEventListener("online", quiet);
    };
  }, [ready]);
}

/** Once soon after start-up and then every quarter of an hour: tasks that waited too long go to the Archive. */
export function useArchiveStale() {
  const ready = useNexus((s) => s.ready);
  useEffect(() => {
    if (!ready) return;
    const run = () => void nexus().archiveStale().catch(() => {});
    const first = setTimeout(run, 45_000);
    const again = setInterval(run, 15 * 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [ready]);
}
