"use client";

// ED-POB-23: the abstract limits of the assignment's faculty profile, loaded only when there is a profile.
import { useEffect, useState } from "react";

import type { AbstractMax } from "./abstract-limits";

export function useAbstractMax(profileId: string | null): AbstractMax | null {
  const [found, setFound] = useState<{ id: string; max: AbstractMax | null } | null>(null);
  useEffect(() => {
    if (!profileId) return;
    let live = true;
    // Without the data (no network) the default range holds.
    void import("./abstract-limits").then((m) => { if (live) setFound({ id: profileId, max: m.abstractMaxOf(profileId) }); }, () => {});
    return () => { live = false; };
  }, [profileId]);
  return found && found.id === profileId ? found.max : null;
}
