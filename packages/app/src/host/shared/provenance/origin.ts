// "Podrijetlo teksta" (WEB-0911; P-1; N-10): the closed list of origin kinds and the composition one screen
// renders. Moved here from the unmounted teacher/origin-map (PIL-P1-PODUDARANJE-KARTA); the student's page and
// N-10 read it from here. The server answer (work.origin-composition-second.get) is turned into it by the reader of
// each screen; nothing in this file calls the server.

/**
 * The closed list of origin kinds (P-1 rule 1 and 8), in the order the screen shows them. `unknown_input` is text
 * the editor took in without a source it could confirm; the second edition of the composition and of the thresholds
 * counts it apart from pasted text. On a marked range the wire still says `pasted_unknown` with `unknownInput: true`
 * (origin-segments-v1).
 */
export const ORIGIN_KINDS = [
  "typed", "assistant_inserted", "assistant_match", "imported_file", "pasted_known", "pasted_unknown", "unknown_input",
] as const;
export type OriginKind = (typeof ORIGIN_KINDS)[number];

/**
 * The kinds a faculty may set a threshold for. A threshold only says that there is too much of something, so two kinds
 * hold none, though their share is still shown. Not `typed` (D-345): it would mark the student who wrote everything in
 * Ductura. Not `unknown_input` (D-343): a phone keyboard, a dead key or the device's dictation give it too, so a rule on
 * it would count against the way a person writes.
 */
export type ThresholdKind = Exclude<OriginKind, "typed" | "unknown_input">;
export const holdsThreshold = (kind: OriginKind): kind is ThresholdKind => kind !== "typed" && kind !== "unknown_input";
export const THRESHOLD_KINDS: readonly ThresholdKind[] = ORIGIN_KINDS.filter(holdsThreshold);

/** The kinds a marked range may have in the text: the same closed list. */
export const MARK_KINDS = ORIGIN_KINDS;
export type MarkKind = OriginKind;

export type OriginShare = { readonly kind: OriginKind; readonly codePoints: number; readonly percent: number };
export type OriginSegment = {
  readonly id: string;
  readonly text: string;
  readonly kind: OriginKind;
  /** Minute of entry, ISO time. */
  readonly at: string;
  /** Gaps in ms between inputs inside a burst (P-1 rule 4). Absent when the rhythm is off or not recorded. */
  readonly gapsMs?: readonly number[];
};
/**
 * NF-NAS-6B (API 1.252.0): the one basis of every share, all inputs recorded in the work (not the text of one
 * version; orchestrator, Ductus#2064 c.7501596642, proposal A). Only the teacher's reader keeps it.
 */
export type OriginBasis = { readonly characters: number; readonly changes: number };
export type OriginComposition = {
  readonly totalCodePoints: number;
  /** Present when the server sent counts; then `codePoints` of every share are its recorded characters. */
  readonly basis?: OriginBasis;
  readonly shares: readonly OriginShare[];
  readonly segments: readonly OriginSegment[];
  /** False: the teacher switched the rhythm off; no rhythm is shown, also not in the replay. */
  readonly rhythmRecorded: boolean;
};

export type OriginRead =
  | { readonly kind: "ready"; readonly composition: OriginComposition }
  | { readonly kind: "empty" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };
