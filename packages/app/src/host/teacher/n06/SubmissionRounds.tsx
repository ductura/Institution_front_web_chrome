"use client";

import { HIDDEN_TIME } from "@/client/hidden-time";
import { useEffect, useState } from "react";
import { goToSignIn } from "@/client/api";
import { useRegion } from "../../settings/region/use-region";
import DocumentText from "../submissions/DocumentText";
import { documentBlocks } from "../submissions/model";
import { readRound, readRounds, type Round } from "./submission-rounds";
import { ReviewDialog } from "./ReviewDialogs";
import { Icon } from "./StudioIcons";
import s from "./review-dialogs.module.css";

export function SubmissionRounds({ documentId, assignmentId, close, back }: {
  documentId: string; assignmentId: string; close: () => void; back: () => void;
}) {
  const region = useRegion("hr");
  const [selected, select] = useState<Round | null>(null);
  const [answer, setAnswer] = useState<Round[] | string | null>();
  const [retry, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    const request = selected ? readRound(documentId, selected) : readRounds(documentId, assignmentId);
    void request.then(result => {
      if (!active) return;
      if (result.kind === "signedOut") goToSignIn(window.location.pathname);
      else setAnswer(result.kind === "ready" ? result.data : null);
    });
    return () => { active = false; };
  }, [documentId, assignmentId, retry, selected]);

  const selectRound = (round: Round | null) => { setAnswer(undefined); select(round); };
  return <ReviewDialog key={selected?.submissionId ?? "list"} title={selected ? "Predaja " + selected.attempt : "Sve predaje"}
    close={close} wide={!!selected}>
    <button type="button" className={s.jump} onClick={() => selected ? selectRound(null) : back()}>
      ‹ {selected ? "Sve predaje" : "Natrag"}
    </button>
    {answer === undefined ? <p role="status">Učitavam…</p> : answer === null ? <>
      <p role="alert">{selected ? "Predaju nije moguće otvoriti. Provjeri popis predaja." : "Povijest predaja nije dostupna."}</p>
      <footer><button type="button" onClick={() => { setAnswer(undefined); refresh(retry + 1); }}>Pokušaj ponovno</button></footer>
    </> : typeof answer === "string" && selected ? <>
      <p className={s.hint}>V{selected.revision}, {selected.at === null ? HIDDEN_TIME : region.dateTime(selected.at)}, samo za čitanje</p>
      <div className={s.edition}><DocumentText view={documentBlocks(answer)} /></div>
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
