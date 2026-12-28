import { useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "@/client/page-person";
import { personKey } from "../../shell/pins/pins";

// A display name does not identify a person. Never adopt the old, unscoped
// widget or file keys, even on the first sign-in after the upgrade.
export function privateStorage(storage: string, scope: string): string {
  return storage + "." + personKey({ role: "private", institutionSlug: null, displayName: scope });
}

export function usePrivateStorage(storage: string): string | null {
  const scope = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  return scope === null ? null : privateStorage(storage, scope);
}
