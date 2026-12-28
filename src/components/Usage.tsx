import { useEffect } from "react";
import { native, usagePing } from "@/lib/platform";
import { nexus, useNexus } from "@/store";
import { Toggle } from "./ui";

/** After the notice appears, wait this long before the first message, so there is time to say no. */
const NOTICE_MS = 10 * 60_000;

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

/** Whether to tell the user, send today's message, or do nothing now. */
export function usageStep(s: { shareUsage: boolean; usageNoticeAt: number | null; usageDay: string | null }, now: number): "notice" | "send" | "wait" {
  if (!s.shareUsage) return "wait";
  if (s.usageNoticeAt == null) return "notice";
  if (now - s.usageNoticeAt < NOTICE_MS) return "wait";
  return s.usageDay === new Date(now).toISOString().slice(0, 10) ? "wait" : "send";
}

/** Once a day: count this PC. The user is told first, and nothing is sent when it is turned off. */
export function useUsage() {
  const ready = useNexus((s) => s.ready);
  useEffect(() => {
    if (!ready || !native) return;
    const run = async () => {
      const s = nexus();
      const step = usageStep(s.settings, Date.now());
      if (step === "notice") {
        await s.setSetting("usageNoticeAt", Date.now());
        s.toast({
          kind: "info",
          title: "NEXUS counts how many PCs use it",
          body: "Once a day it sends a random number for this PC, the NEXUS version and the Windows version. Never your name, tasks, accounts, chats or anything you type. You can change this in Settings → About.",
          action: { label: "That's fine", run: () => {} },
          secondary: { label: "Turn it off", run: () => void nexus().setSetting("shareUsage", false) },
          keep: true,
          ttl: 0,
        });
      } else if (step === "send") {
        await usagePing(await windowsName());
        await s.setSetting("usageDay", new Date().toISOString().slice(0, 10));
      }
    };
    const quiet = () => void run().catch(() => {}); // no connection: the next try is in a quarter of an hour
    const first = setTimeout(quiet, 60_000);
    const again = setInterval(quiet, 15 * 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(again);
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

export function UsageToggle() {
  const on = useNexus((s) => s.settings.shareUsage);
  return <Toggle checked={on} onChange={(v) => void nexus().setSetting("shareUsage", v)} label="Count this PC as a NEXUS user" description="Once a day NEXUS sends a random number for this PC, the NEXUS version and the Windows version, so the number of users is known. Never your name, tasks, accounts, chats or anything you type." />;
}
