import { create } from "zustand";
import { native, releaseKeyStatus } from "./platform";

/**
 * Whether this is the manager's own computer: the one with the GitHub key that approves and releases NEXUS (1.1.74).
 * Only there does NEXUS show Accounts. Null while it is not known yet.
 */
export const useManagerPc = create<{ is: boolean | null }>(() => ({ is: native ? null : import.meta.env.DEV }));

/** Look again: at start-up, and when the key is connected or removed. */
export async function checkManagerPc(): Promise<void> {
  if (!native) return;
  useManagerPc.setState({ is: await releaseKeyStatus().catch(() => false) });
}
