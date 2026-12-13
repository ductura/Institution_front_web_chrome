// P2 (final review of a submitted work): the pure model. Mirrors the package's FolioModel (publicPreview, complete,
// different) without any storage: the draft and the published packet live on the server, the host passes them in.
// Only `question` and `feedback` notes ever reach the packet; `personal` never does (the student must not see them).

export type NoteType = "personal" | "question" | "feedback";

/** One teacher's note on a passage of the submitted version. */
export type OsvrtNote = {
  readonly id: string;
  /** The block (paragraph) the note is anchored in; `blockName` is its readable name, for example the chapter. */
  readonly block: string;
  readonly blockName: string;
  readonly quote: string;
  readonly type: NoteType;
  readonly text: string;
};

/** A row of the packet the student sees. No id, no private data. */
export type PacketItem = {
  readonly block: string;
  readonly blockName: string;
  readonly quote: string;
  readonly type: "question" | "feedback";
  readonly text: string;
};

/** What a teacher confirms and the student later reads: the message and the notes shared with the text. */
export type Packet = {
  readonly version: number;
  readonly body: string;
  readonly items: readonly PacketItem[];
};

/** The packet as it was confirmed. `at` is the server's time of confirmation (ISO). */
export type Published = Packet & { readonly at: string };

const clean = (s: string): string => s.trim();

/** The packet the draft would give now: trimmed message and the shareable notes with text. */
export function publicPreview(notes: readonly OsvrtNote[], body: string, version: number): Packet {
  const items: PacketItem[] = [];
  for (const n of notes) {
    if ((n.type === "question" || n.type === "feedback") && clean(n.text) !== "" && clean(n.quote) !== "") {
      items.push({ block: n.block, blockName: n.blockName, quote: n.quote, type: n.type, text: clean(n.text) });
    }
  }
  return { version, body: clean(body), items };
}

/** A review can be confirmed only with a message or at least one shareable note. */
export const canPublish = (packet: Packet): boolean => packet.body !== "" || packet.items.length > 0;

const same = (a: Packet, b: Packet): boolean =>
  a.version === b.version && a.body === b.body && a.items.length === b.items.length &&
  a.items.every((x, i) => {
    const y = b.items[i]!;
    return x.block === y.block && x.quote === y.quote && x.type === y.type && x.text === y.text;
  });

/** True while nothing is confirmed, or the draft has moved on from the confirmed packet. */
export const differs = (published: Published | null, current: Packet): boolean => published === null || !same(published, current);

/** The review counts as done only when the confirmed packet equals the current draft. */
export const isDone = (published: Published | null, current: Packet): boolean => published !== null && !differs(published, current);

/** The part of a Published that goes back to the server: never the time, which the server sets. */
export const toPacket = ({ version, body, items }: Packet): Packet => ({ version, body, items });
