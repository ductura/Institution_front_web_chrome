"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card, Tag, TaskCard, TaskCardList } from "@ductura/ui";

import { NO_QUOTES, changeItems, matchesPill, pillCounts, CHANGE_PILLS, markMessage, markWorkReviewed, otherMoves, reviewLine, type ChangePill, type ChangeQuotes, type ChangesPort, type ChangesRead, type ReviewPosition } from "./model";
import { changesMessages as text } from "./messages.hr";
import { ReviewBlockContent } from "./ReviewBlockContent";
import styles from "./changes.module.css";

const PILL_TEXT = { all: text.pillAll, related: text.pillRelated, added: text.pillAdded, removed: text.pillRemoved, incoming: text.pillIncoming } as const;

const position = ({ position, heading }: ReviewPosition) => `${heading || text.noHeading}, ${text.position} ${position + 1}`;

/**
 * "Promjene od zadnjeg pregleda" on one work (WEB-1704; M6.7): opens on request and lists the blocks
 * exactly as the server gives them. "Označi kao pregledano" is shown only when the port has the
 * route, and the work counts as reviewed only once the server confirmed it; the list is then read
 * again from the server, never changed on the client's own guess.
 */
export default function ChangesSinceReview({ documentId, port, quotes = NO_QUOTES }: {
  documentId: string; port: ChangesPort;
  /** NAST-3: the quoted words of the open and of the answered comments; a block holding one of them counts as "Uz komentare". */
  quotes?: ChangeQuotes;
}) {
  const [shown, setShown] = useState(false);
  const [read, setRead] = useState<ChangesRead | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [pill, setPill] = useState<ChangePill>("all");
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    // r.503: "Sljedeća promjena" moves focus through the changed blocks of the list, wrapping at the end.
  const nextChange = () => {
    const changed = [...(list.current?.querySelectorAll<HTMLElement>(`li:not([data-change="unchanged"])`) ?? [])];
    if (changed.length === 0) { setNote(text.noChangeLeft); return; }
    const at = changed.indexOf(document.activeElement as HTMLElement);
    const target = changed[(at + 1) % changed.length]!;
    target.focus();
    target.scrollIntoView?.({ block: "center" });
  };

  if (!shown) return;
    let active = true;
    void port.read(documentId)
      .then((answer) => { if (active) setRead(answer); })
      .catch(() => { if (active) setRead({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [shown, documentId, port, attempt]);

  const mark = async () => {
    setMarking(true);
    setNote(text.marking);
    const result = await markWorkReviewed(port, documentId);
    setMarking(false);
    setNote(markMessage(result));
    if (result.kind === "marked") setAttempt((n) => n + 1);
  };

  // r.503: "Sljedeća promjena" moves focus through the changed blocks of the list, wrapping at the end.
  const nextChange = () => {
    const changed = [...(list.current?.querySelectorAll<HTMLElement>(`li:not([data-change="unchanged"])`) ?? [])];
    if (changed.length === 0) { setNote(text.noChangeLeft); return; }
    const at = changed.indexOf(document.activeElement as HTMLElement);
    const target = changed[(at + 1) % changed.length]!;
    target.focus();
    target.scrollIntoView?.({ block: "center" });
  };

  if (!shown) return <Button onClick={() => setShown(true)}>{text.open}</Button>;

  const items = read?.kind === "ready" ? changeItems(read.snapshot) : [];
  const moves = read?.kind === "ready" ? otherMoves(read.snapshot, items) : [];
  const counts = pillCounts(items, quotes);

  return (
    <Card title={text.title} busy={read === null}>
      {read?.kind === "signedOut" ? <p role="alert">{text.signedOut}</p>
        : read?.kind === "unavailable" ? (
          <>
            <p role="alert">{text.unavailable}</p>
            <Button onClick={() => { setRead(null); setAttempt((n) => n + 1); }}>{text.retry}</Button>
          </>
        ) : read?.kind === "ready" ? (
          <div className={styles.body}>
            <div className={styles.facts}>
              <p>{reviewLine(read.snapshot)}</p>
              {read.snapshot.fromRevision !== undefined && read.snapshot.toRevision !== undefined && (
                <p>{read.snapshot.fromRevision !== null && read.snapshot.toRevision !== null && read.snapshot.fromRevision < read.snapshot.toRevision
                  ? `${text.submittedRange} ${read.snapshot.fromRevision} – ${read.snapshot.toRevision}.`
                  : text.noSubmittedRange}</p>
              )}
              {!read.snapshot.changed && read.snapshot.fromRevision !== null && read.snapshot.toRevision !== null && <p>{text.none}</p>}
            </div>
            <div role="group" aria-label={text.pillsLabel} className={styles.pills}>
              {CHANGE_PILLS.map((value) => (
                <button key={value} type="button" aria-pressed={pill === value} onClick={() => setPill(value)}>
                  {PILL_TEXT[value]} <b>{counts[value]}</b>
                </button>
              ))}
            </div>
            <div role="toolbar" aria-label={text.title} className={styles.tools}>
              <label className={styles.only}><input type="checkbox" checked={onlyChanges} onChange={(e) => setOnlyChanges(e.target.checked)} /> {text.onlyChanges}</label>
              <Button tone="secondary" size="dense" onClick={nextChange}>{text.nextChange}</Button>
            </div>
            {/* DIZ-KARTICE-PROMJENE: each block reads as the work first and its state after it, on the right. */}
            <ol ref={list} className={styles.blocks}>
              {items.filter((item) => (!onlyChanges || item.change !== "unchanged") && matchesPill(item, pill, quotes)).map((item) => (
                <li key={item.key} data-change={item.change} tabIndex={-1}>
                  <div className={styles.content}>
                    {item.change === "movedFrom" && item.move ? <span className={styles.where}>{text.movedToPlace} {position(item.move.to)}.</span>
                      : (
                        <>
                          <div className={item.block.kind === "heading" ? styles.heading : undefined}><ReviewBlockContent block={item.block} /></div>
                          {item.change === "movedTo" && item.move && <span className={styles.where}>{text.movedFromPlace} {position(item.move.from)}.</span>}
                        </>
                      )}
                  </div>{" "}
                  <span className={styles.state}><Tag tone={item.change === "unchanged" ? "neutral" : "accent"}>{item.label}</Tag></span>
                </li>
              ))}
            </ol>
            {moves.length > 0 && (
              <section aria-label={text.moves} className={styles.moves}>
                <h4>{text.moves}</h4>
                {/* DIZ-KARTICE-PROMJENE: each move is a card, its kind as the title and the two places under it; the
                    content of the blocks above stays as the work has it (its tables are the student's, not a list). */}
                <TaskCardList label={text.moves}>
                  {moves.map((move) => (
                    <TaskCard key={move.nodeId} as="li" slot={move.state === "moved" ? 0 : 1}
                      title={move.state === "moved" ? text.moved : text.changed}
                      meta={<span>{position(move.from)} → {position(move.to)}</span>} />
                  ))}
                </TaskCardList>
              </section>
            )}
            {port.markReviewed !== undefined && read.snapshot.changed && (
              <span className={styles.mark}><Button size="dense" busy={marking} onClick={() => void mark()}>{text.markReviewed}</Button></span>
            )}
          </div>
        ) : null}
      <p role="status" aria-live="polite">{note}</p>
    </Card>
  );
}
