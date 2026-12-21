import type { AccountKind, SessionRole } from "../../../../../../src/client/api.ts";
import type { ShellRole } from "../../../../../../src/components/shell/nav.ts";
import { resolve, shellRole } from "../../../routes";

/**
 * ARH-B3 (O4, plan ARHITEKTURA-ULOGA): a person with more than one role works in one explicit
 * space at a time. The spaces follow the session's roles in ROLE_ORDER, so the first one is the
 * default start; the choice is kept in this browser under the opaque person key (pins.personKey).
 * Shell only: the server still decides every read and write.
 */
export function spacesOf(roles: readonly SessionRole[]): ShellRole[] {
  const spaces: ShellRole[] = [];
  for (const role of roles) {
    const space = shellRole(role);
    if (space !== null && !spaces.includes(space)) spaces.push(space);
  }
  return spaces;
}

/**
 * The space a route opens in: the preferred one when it opens the route; else another space of
 * the person that opens it as its own page (a direct link switches the space); else the preferred
 * one, so a page of a space the person does not have is refused by resolve() as before.
 */
export function spaceForRoute(
  route: string,
  spaces: readonly ShellRole[],
  preferred: ShellRole | null,
  accounts: readonly AccountKind[] = [],
  institutionSlug: string | null = null,
): ShellRole | null {
  if (preferred === null || resolve(route, preferred, accounts, institutionSlug).kind !== "redirect") return preferred;
  const other = spaces.find((space) => space !== preferred && resolve(route, space, accounts, institutionSlug).kind === "page");
  return other ?? preferred;
}

export const SPACE_KEY = "ductura.aktivni-prostor.v1";

type Store = Pick<Storage, "getItem" | "setItem">;
function browserStore(): Store | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

/** The space kept for this person in this browser, if it is still one of theirs. */
export function readSpace(owner: string, spaces: readonly ShellRole[], store: Store | null = browserStore()): ShellRole | null {
  try {
    const kept = store?.getItem(`${SPACE_KEY}:${owner}`) ?? null;
    return spaces.find((space) => space === kept) ?? null;
  } catch { return null; }
}

export function writeSpace(owner: string, space: ShellRole, store: Store | null = browserStore()): void {
  try { store?.setItem(`${SPACE_KEY}:${owner}`, space); } catch { /* a full or blocked storage keeps the default */ }
}
