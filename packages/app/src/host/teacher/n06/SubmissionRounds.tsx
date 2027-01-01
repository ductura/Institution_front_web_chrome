"use client";

import { HIDDEN_TIME } from "@/client/hidden-time";
import { useEffect, useState } from "react";
import { createApi, goToSignIn } from "@/client/api";
import { unknownPrint } from "../../shared/print-versions";
import { readTeacherSubmissionStyle } from "../../shared/submission-styles";
import { useRegion } from "../../settings/region/use-region";
import DocumentText from "../submissions/DocumentText";
import { submissionsMessages } from "../submissions/messages.hr";
import { documentBlocks } from "../submissions/model";
import { submissionStyleHr } from "../../shared/submission-style/messages.hr";
import { DEFAULT_REFERENCE_STYLE, styleOf, type WorkStyleRead } from "../submissions/work-style";
import { readRound, readRounds, type Round } from "./submission-rounds";
import { ReviewDialog } from "./ReviewDialogs";
import { Icon } from "./StudioIcons";
import s from "./review-dialogs.module.css";

type Opened = { document: string; style: WorkStyleRead; newerPrint: boolean };

/** The round's text with the style it was submitted in (D-332); a failed style never hides the text. */
async function openRound(documentId: string, round: Round) {
  const [text, style] = await Promise.all([
    readRound(documentId, round), readTeacherSubmissionStyle(createApi(), documentId, round.submissionId),
  ]);
  if (text.kind !== "ready") return text;
  if (style.kind === "signedOut") return { kind: "signedOut" as const };
  const read: WorkStyleRead = style.kind === "ready" ? styleOf(style.citationStyle) : { kind: "failed" };
  return { kind: "ready" as const, data: { document: text.data, style: read, newerPrint: unknownPrint(style) } };
}

export function SubmissionRounds({ documentId, assignmentId, close, back }: {
  documentId: string; assignmentId: string; close: () => void; back: () => void;
}) {
  const region = useRegion("hr");
  const [selected, select] = useState<Round | null>(null);
  const [answer, setAnswer] = useState<Round[] | Opened | null>();
  const [retry, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    const request: Promise<{ kind: "ready"; data: Round[] | Opened } | { kind: "unavailable" | "signedOut" }> =
      selected ? openRound(documentId, selected) : readRounds(documentId, assignmentId);
    void request.then(result => {
      if (!active) return;
      if (result.kind === "signedOut") goToSignIn(window.location.pathname);
      else setAnswer(result.kind === "ready" ? result.data : null);
    });
    return () => { active = false; };
  }, [documentId, assignmentId, retry, selected]);

  const style = answer && !Array.isArray(answer) && answer.style.kind === "ready" ? answer.style.style : DEFAULT_REFERENCE_STYLE;
  const selectRound = (round: Round | null) => { setAnswer(undefined); select(round); };
  return <ReviewDialog key={selected?.submissionId ?? "list"} title={selected ? "Predaja " + selected.attempt : "Sve predaje"}
    close={close} wide={!!selected}>
    <button type="button" className={s.jump} onClick={() => selected ? selectRound(null) : back()}>
      ‹ {selected ? "Sve predaje" : "Natrag"}
    </button>
    {answer === undefined ? <p role="status">Učitavam…</p> : answer === null ? <>
      <p role="alert">{selected ? "Predaju nije moguće otvoriti. Provjeri popis predaja." : "Povijest predaja nije dostupna."}</p>
      <footer><button type="button" onClick={() => { setAnswer(undefined); refresh(retry + 1); }}>Pokušaj ponovno</button></footer>
    </> : !Array.isArray(answer) && selected ? <>
      <p className={s.hint}>V{selected.revision}, {selected.at === null ? HIDDEN_TIME : region.dateTime(selected.at)}, samo za čitanje</p>
      {answer.style.kind === "failed" && <p role="status">{submissionsMessages.styleFailed}</p>}
      {answer.newerPrint && <p role="status">{submissionStyleHr.unknownPrint}</p>}
      <div className={s.edition}>
        <DocumentText view={documentBlocks(answer.document, style)} style={style} />
      </div>
    </> : Array.isArray(answer) && <>
      <p className={s.hint}>{answer.length ? "Povučene predaje nisu prikazane. Komentari ostaju uz otvoreni rad." : "Nema dostupnih predaja."}</p>
      {answer.map(round => <button key={round.submissionId} type="button" className={s.versionRow}
        disabled={!round.readable} onClick={() => selectRound(round)}>
        <Icon name="file" size={18} />
        <span><b>Predaja {round.attempt}</b>, V{round.revision}
          <small>{round.at === null ? HIDDEN_TIME : region.dateTime(round.at)}{round.afterDeadline && ", nakon roka"}</small>
          {!round.readable && <small>Ista verzija ponovno je predana. Otvori noviju predaju.</small>}
        </span>
        {round.readable && <Icon name="right" size={16} />}
      </button>)}
    </>}
  </ReviewDialog>;
}
