// One permanent name of an event of the record, for everything written beside it (Ductus#2083 c.8053587999). It is made of the event
// itself: a place in a list ("pastes/0") moves when the institution changes the length from which a paste is listed.

type Span = { readonly from: string; readonly to: string };
type KeyEvent = { readonly kind: "import" | "ai-transfer"; readonly at: Span };

/**
 * Names for a whole list in the order of the record: `n` tells apart events that are otherwise the same. Give it everything the
 * record holds, before anything is sorted, joined or cut; a name computed from a part of the list may be another event's.
 */
function numbered(names: readonly string[]): readonly string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    return `${name}/${n}`;
  });
}
// The server takes lower case only.
const span = ({ from, to }: Span): string => `${from}/${to}`.toLowerCase();

export const pasteIds = (pastes: readonly { readonly at: Span; readonly characters: number }[]): readonly string[] =>
  numbered(pastes.map((p) => `paste/${span(p.at)}/${p.characters}`));
export const keyEventIds = (events: readonly KeyEvent[]): readonly string[] => numbered(events.map((e) => `${e.kind}/${span(e.at)}`));
export const gapIds = (gaps: readonly { readonly previousEndedAt: string; readonly nextStartedAt: string }[]): readonly string[] =>
  numbered(gaps.map((g) => `gap/${span({ from: g.previousEndedAt, to: g.nextStartedAt })}`));
/** Only its start: the last session grows while the student writes on. A break length that joins or splits sessions leaves a name with no session or with the one that starts there, never with another. */
export const sessionIds = (sessions: readonly { readonly from: string }[]): readonly string[] => numbered(sessions.map((s) => `session/${s.from.toLowerCase()}`));

/** What a name says about its event, for one the list on screen does not hold; null for a name of another form. */
export type Named = { readonly kind: "paste" | "import" | "ai-transfer" | "gap" | "session"; readonly at: string; readonly characters: number | null };
const MINUTE = "\\d{4}-\\d{2}-\\d{2}t\\d{2}:\\d{2}:00\\.000z";
const NAME = new RegExp(`^(?:(paste)/(${MINUTE})/${MINUTE}/(\\d+)|(import|ai-transfer|gap)/(${MINUTE})/${MINUTE}|(session)/(${MINUTE}))/\\d+$`);
export function namedEvent(eventId: string): Named | null {
  const m = NAME.exec(eventId);
  if (m === null) return null;
  return { kind: (m[1] ?? m[4] ?? m[6]) as Named["kind"], at: (m[2] ?? m[5] ?? m[7])!.toUpperCase(), characters: m[3] === undefined ? null : Number(m[3]) };
}
