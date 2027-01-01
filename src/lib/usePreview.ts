import { useEffect, useState } from "react";
import { appFlavor } from "./platform";

/** Whether this is NEXUS Preview, the copy that test builds are tried in. False until known. */
export function usePreview(): boolean {
  const [preview, setPreview] = useState(false);
  useEffect(() => void appFlavor().then((f) => setPreview(f.preview)).catch(() => {}), []);
  return preview;
}
