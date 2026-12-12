// WEB-PREDAJA-SAZETO (Daniel 12. 12.): step 3's checks at a glance. Each check is in one of four states:
// "act" asks for the student's action (the declaration), "look" is worth a look and never holds the
// submission, "ok" is fine, and "unknown" is still being read or could not be read. Unknown is never
// shown as fine and never counts towards the ring (PRODUCT §5 rule 11: nothing here is invented).
// Pure, so the same reads give the same picture.

export type CheckKey = "declaration" | "conversations" | "places" | "pastes" | "format";
export type CheckState = "act" | "look" | "ok" | "unknown";

export type CheckInput = {
  /** The declaration gate: confirmed, missing (or another state that asks for it), still read, or unreadable. */
  readonly declaration: "confirmed" | "missing" | "loading" | "unavailable";
  /** Attached conversations; "loading" while read, null when unreadable. */
  readonly conversations: "loading" | null | number;
  /** Places left for a source; "loading" while read, null when unreadable, else how many. */
  readonly places: "loading" | null | number;
  /** Pastes above the threshold; "loading" while read, null when unreadable, else how many. */
  readonly pastes: "loading" | null | number;
  /** Deviations from the format rules; "noText" for an empty work, which is worth a look but never fine. */
  readonly format: "loading" | null | "noText" | number;
  readonly online: boolean;
  /** A newer text on this device waits for the student's choice; "Dalje" stays closed until then. */
  readonly choosing: boolean;
};

/** The newer version still waits for the student's choice: a newer text is there and no version is picked yet. */
export function choiceOpen(choosing: boolean, version: unknown): boolean {
  return choosing && version === null;
}

export type Check = { readonly key: CheckKey; readonly state: CheckState; readonly count?: number };

export type ChecksView = {
  readonly checks: readonly Check[];
  /** How many checks are fine, of all of them; the ring's "4/5". */
  readonly ok: number;
  readonly total: number;
  /** The headline: ready, the declaration still asked for, still checking, or something unreadable. */
  readonly headline: "ready" | "declaration" | "choose" | "checking" | "unknown" | "offline";
};

function counted(key: CheckKey, read: "loading" | null | number): Check {
  if (read === "loading" || read === null) return { key, state: "unknown" };
  return read === 0 ? { key, state: "ok" } : { key, state: "look", count: read };
}

export function checksView(input: CheckInput): ChecksView {
  const declaration: Check = {
    key: "declaration",
    state: input.declaration === "confirmed" ? "ok" : input.declaration === "missing" ? "act" : "unknown",
  };
  const conversations: Check = input.conversations === "loading" || input.conversations === null
    ? { key: "conversations", state: "unknown" }
    : { key: "conversations", state: "ok", count: input.conversations };
  const format: Check = input.format === "noText" ? { key: "format", state: "look" } : counted("format", input.format);
  // The order of the design: what is worth a look first, then the rest (Daniel 12. 12.).
  const checks = [counted("places", input.places), format, declaration, conversations, counted("pastes", input.pastes)];
  const ok = checks.filter((check) => check.state === "ok").length;
  const reading = input.declaration === "loading" || input.conversations === "loading" || input.places === "loading"
    || input.pastes === "loading" || input.format === "loading";
  // The headline agrees with "Dalje": never "ready" while it stays closed.
  const headline = !input.online ? "offline"
    : declaration.state === "act" ? "declaration"
    : declaration.state === "ok" && input.choosing ? "choose"
    : reading ? "checking"
    : checks.some((check) => check.state === "unknown") ? "unknown"
    : "ready";
  return { checks, ok, total: checks.length, headline };
}
