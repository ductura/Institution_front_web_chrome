import { useCallback, useEffect, useMemo, useState } from "react";

import type { AccountKind, SessionRole } from "../../../../../../src/client/api.ts";
import type { ShellRole } from "../../../../../../src/components/shell/nav.ts";
import { readSpace, spaceForRoute, spacesOf, writeSpace } from "./active-space";

/**
 * ARH-B3: the active space of the signed-in person for the shell's navigation and menu. A direct
 * link to a page of another of the person's spaces switches to it and keeps the switch.
 */
export function useActiveSpace(owner: string | undefined, roles: readonly SessionRole[] | null, route: string, institutionSlug: string | null, accounts: readonly AccountKind[] = roles ?? []) {
  const spaces = useMemo(() => spacesOf(roles ?? []), [roles]);
  // `from`: the route a choice was made on; until the shell leaves it, the choice holds over the route's own space.
  const [picked, setPicked] = useState<{ owner: string; space: ShellRole; from: string | null } | null>(null);
  const mine = owner !== undefined && picked?.owner === owner ? picked : null;
  const kept = owner === undefined ? null : mine !== null ? mine.space : readSpace(owner, spaces);
  const preferred = kept !== null && spaces.includes(kept) ? kept : spaces[0] ?? null;
  const space = roles === null ? null
    : mine !== null && mine.from === route ? preferred
    : spaceForRoute(route, spaces, preferred, accounts, institutionSlug);

  // Once the shell has left the route of the choice, a later return to it (the browser's back) switches as a link does.
  useEffect(() => {
    if (mine !== null && mine.from !== null && mine.from !== route) setPicked({ ...mine, from: null });
  }, [mine, route]);

  useEffect(() => {
    if (owner === undefined || space === null || space === preferred) return;
    writeSpace(owner, space);
    setPicked({ owner, space, from: null });
  }, [owner, space, preferred]);

  const choose = useCallback((next: ShellRole) => {
    if (owner === undefined) return;
    writeSpace(owner, next);
    setPicked({ owner, space: next, from: route });
  }, [owner, route]);

  return { space, spaces, choose };
}
