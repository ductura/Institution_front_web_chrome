"use client";

// V11-PREMJESTENO-WEB: for the teacher or mentor, a comment whose text is gone offers two things:
// the place in the submitted version the comment was written on, and a link to a new place chosen
// by hand. The link lives only in this component's state: it is never sent, so it is lost on reload
// and the student never sees it (owner decision 4. 12.: the moved anchor is not stored on the server).
import { useState } from "react";
import { Button } from "@ductura/ui";

import type { TextRange } from "@/components/teacher/comment-place";
import type { TextAnchor } from "@/domain/collaboration";
import { readEarlierPlace, type EarlierPlace as Place } from "./earlier-place";
import { commentsHr } from "./messages.hr";

const t = commentsHr.earlier;

export default function EarlierPlace({
  documentId, anchor, revision, selected, locate, onShow, read = readEarlierPlace,
}: {
  documentId: string;
  anchor: TextAnchor;
  /** The revision the comment was written on (the thread's own); null when not known. */
  revision: number | null;
  /** The place selected in the text on screen now, if any. */
  selected: TextAnchor | null;
  /** Where an anchor stands in the text on screen; absent, a link cannot be shown. */
  locate?: (anchor: TextAnchor) => TextRange | null;
  onShow: (range: TextRange) => void;
  read?: typeof readEarlierPlace;
}) {
  const [place, setPlace] = useState<Place | "reading" | null>(null);
  const [linked, setLinked] = useState<TextAnchor | null>(null);
  const [hint, setHint] = useState(false);

  const open = async () => {
    setPlace("reading");
    try { setPlace(await read(documentId, anchor, revision)); } catch { setPlace({ kind: "unavailable" }); }
  };
  const link = () => {
    if (!selected) return setHint(true);
    setHint(false);
    setLinked(selected);
  };
  const linkedRange = linked && locate ? locate(linked) : null;

  return (
    <div data-earlier-place>
      <div>
        {place === null && <Button tone="quiet" onClick={() => void open()}>{t.open}</Button>}
        {!linked && <Button tone="quiet" onClick={link}>{t.link}</Button>}
      </div>
      {place === "reading" && <p role="status">{t.reading}</p>}
      {place !== null && place !== "reading" && (place.kind === "found" ? (
        <blockquote>
          <span>{t.inVersion(place.revision)}</span>{" "}
          {place.before}<mark>{place.quote}</mark>{place.after}
        </blockquote>
      ) : <p role="status">{t[place.kind]}</p>)}
      {hint && <p role="status">{t.linkHint}</p>}
      {linked && (
        <div>
          <p role="status">{t.linked} „{linked.quote}”</p>
          {linkedRange && <Button tone="quiet" onClick={() => onShow(linkedRange)}>{t.showLinked}</Button>}
          <Button tone="quiet" onClick={() => setLinked(null)}>{t.unlink}</Button>
        </div>
      )}
    </div>
  );
}
