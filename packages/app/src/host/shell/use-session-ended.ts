import { useEffect, useState } from "react";

import type { SessionRead } from "../../../../../src/client/api.ts";
import { watchSessionEnd } from "../../../../../src/client/session-end";
import { shellSession } from "../shell-session";

/**
 * Whether the session `read` opened the shell under has ended since: a sign-out in another tab, or another person
 * signing in there. A newer read starts again. The page keeps its place: only the shell's own parts ask this.
 */
export function useSessionEnded(read: SessionRead | null): boolean {
  const [ended, setEnded] = useState<SessionRead | null>(null);
  useEffect(() => {
    if (read?.kind !== "signedIn") return;
    const watch = watchSessionEnd(shellSession(), () => setEnded(read));
    return () => watch.close();
  }, [read]);
  return read !== null && ended === read;
}
