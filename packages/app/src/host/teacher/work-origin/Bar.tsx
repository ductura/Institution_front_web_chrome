// The bar of one chapter. Each part is a link to the change its text came in by, once the record is read; before that, and where
// the paragraph's own history has no such change, to the paragraph. One stop of the Tab key for a bar, the arrows go along it.
import { useRef, useState, type KeyboardEvent } from "react";

import { replayLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import type { ParagraphAt } from "../work-overview/change-at";
import type { Chapter, Paragraph, Piece } from "./chapters";
import { originMessages as m } from "./messages.hr";
import WayIcon from "./WayIcon";
import styles from "./origin.module.css";

export default function Bar({ chapter, width, replayHref, from, paragraphAt }: {
  chapter: Chapter; width: number; replayHref: string | null; from: ReplayOrigin; paragraphAt: ParagraphAt | undefined;
}) {
  const [stop, setStop] = useState(0);
  const bar = useRef<HTMLSpanElement>(null);
  const move = (event: KeyboardEvent) => {
    const links = [...bar.current!.querySelectorAll("a")], last = links.length - 1;
    const to = { ArrowRight: Math.min(stop + 1, last), ArrowLeft: Math.max(stop - 1, 0), Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setStop(to);
    links[to]!.focus();
  };
  const fill = (piece: Piece) => <i data-kind={piece.way}>{piece.way !== "type" && <WayIcon way={piece.way} size={16} />}</i>;
  let count = 0;
  const part = (paragraph: Paragraph, ordinal: number, piece: Piece, i: number) => {
    const style = { flexGrow: piece.size };
    if (replayHref === null) return <span key={i} style={style}>{fill(piece)}</span>;
    const place = count++, index = paragraphAt?.(paragraph.id, piece.way) ?? null, name = m.paragraph(ordinal, m.way[piece.way]);
    return <a key={i} style={style} aria-label={name} title={name} tabIndex={place === stop ? 0 : -1} onFocus={() => setStop(place)}
      href={replayLink(replayHref, from, index === null ? { kind: "paragraph", id: paragraph.id } : { kind: "step", index })}>{fill(piece)}</a>;
  };
  return (
    <span ref={bar} className={styles.bar} onKeyDown={replayHref === null ? undefined : move}
      {...(replayHref === null ? { "aria-hidden": true } : { role: "group", "aria-label": m.parts(chapter.title) })}>
      <span style={{ width: `${width}%` }}>{chapter.paragraphs.map((p, i) => (
        <span key={p.id} className={styles.paragraph} style={{ flexGrow: p.size }}>{p.pieces.map((piece, n) => part(p, i + 1, piece, n))}</span>
      ))}</span>
    </span>
  );
}
