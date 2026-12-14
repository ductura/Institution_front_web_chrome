"use client";

import { useEffect, useState } from "react";
import { DiffView } from "@ductura/ui";
import { goToSignIn } from "@/client/api";
import { formatDateHr, formatDateTimeHr } from "../../../../../../src/lib/i18n/hr";
import { diffRows, loadComparison, submittedVersions, type N11Compare, type N11Version } from "../n11/model";
import { n11Port } from "../n11/port";
import { n11Messages as t } from "../n11/messages.hr";
import type { Facts } from "./model";
import { Icon } from "./StudioIcons";
import { ReviewDialog } from "./ReviewDialogs";
import s from "./review-dialogs.module.css";

type Pair = { from: number; to: number; compare: boolean };

function SubmissionDate({ at }: { at: string }) {
  const date = formatDateHr(at);
  const clock = formatDateTimeHr(at).slice(date.length).trim();
  return <time dateTime={at}>{date}{clock && <small>{clock}</small>}</time>;
}

// The comparison contains every block in order. The earlier text excludes all additions.
// Never replace the live reader or attach comments to the earlier revision.
function EarlierText({ documentId, pair }: { documentId: string; pair: Pair }) {
  const [read, setRead] = useState<N11Compare | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    void loadComparison(n11Port, documentId, pair.from, pair.to).then(result => {
      if (!current) return;
      if (result.kind === "signedOut") goToSignIn(window.location.pathname);
      else setRead(result);
    });
    return () => { current = false; };
  }, [documentId, pair, attempt]);
  if (!read) return <p role="status">{t.loadingComparison}</p>;
  if (read.kind !== "ready") return <div role="alert">
    <p>{read.kind === "notFound" ? t.notFound : t.compareError}</p>
    <button onClick={() => { setRead(null); retry(attempt + 1); }}>{t.retry}</button>
  </div>;
  return <article className={s.edition}>
    {pair.compare ? diffRows(read.blocks).map((row, i) => row.change === "unchanged"
      ? <p key={i}>{row.text}</p>
      : <DiffView key={i} parts={row.change === "changed" ? row.parts : [{ kind: row.change, text: row.text }]} />)
      : read.blocks.filter(b => b.change !== "added").map((b, i) => b.kind === "heading"
        ? <h3 key={i}>{b.text}</h3> : <p key={i}>{b.kind === "bulletItem" && "• "}{b.text}</p>)}
  </article>;
}

export default function VersionsDialog({ receipt, documentId, versions, close, facts }: {
  receipt: NonNullable<Facts["receipt"]>; documentId: string; versions: readonly N11Version[];
  close: () => void; facts: () => void;
}) {
  const list = submittedVersions([...versions.filter(v => v.revision < receipt.version),
    {kind: "submission", revision: receipt.version, savedMinute: receipt.submittedAt}]);
  const [choose, setChoose] = useState(false);
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState(receipt.version);
  const [pair, setPair] = useState<Pair | null>(null);
  const older = from ?? list[1]?.revision;
  const title = pair ? (pair.compare ? "V" + pair.from + " i V" + pair.to : "Verzija " + pair.from)
    : choose ? "Usporedi predane verzije" : "Predane verzije";
  const options = (rows: readonly N11Version[]) => rows.map(v =>
    <option key={v.revision} value={v.revision}>Verzija {v.revision}, {formatDateTimeHr(v.savedMinute)}</option>);
  return <ReviewDialog key={title} title={title} wide={!!pair} close={close}>
    {pair ? <>
      <button className={s.jump} onClick={() => setPair(null)}>‹ {pair.compare ? "Odaberi verzije" : "Predane verzije"}</button>
      <EarlierText documentId={documentId} pair={pair} />
    </> : choose && older !== undefined ? <>
      <p className={s.hint}>Razlike prikazujemo od starije prema novijoj verziji.</p>
      <label>Starija verzija<select value={older} onChange={e => setFrom(Number(e.target.value))}>{options(list.slice(1))}</select></label>
      <label>Novija verzija<select value={to} onChange={e => setTo(Number(e.target.value))}>{options(list.slice(0,-1))}</select></label>
      {older >= to && <p role="alert">Odaberi stariju verziju prije novije.</p>}
      <footer><button onClick={() => setChoose(false)}>Natrag</button>
        <button className={s.primary} disabled={older >= to} onClick={() => setPair({from: older, to, compare: true})}>Usporedi</button></footer>
    </> : <>
      <p>Ranije verzije možeš otvoriti za čitanje. Komentari ostaju uz otvoreni rad.</p>
      {list.map(v => <button className={s.versionRow} key={v.revision} aria-current={v.revision === receipt.version}
        onClick={() => v.revision === receipt.version ? close() : setPair({from:v.revision, to:receipt.version, compare:false})}>
        <b>V{v.revision}</b><SubmissionDate at={v.savedMinute} />
        {v.revision === receipt.version ? <Icon name="check" size={18} /> : <Icon name="right" size={16} />}
      </button>)}
      <footer><button onClick={facts}>Podaci o radu</button>
        {list.length > 1 && <button className={s.primary} onClick={() => setChoose(true)}>
          <Icon name="compare" />Usporedi verzije</button>}</footer>
    </>}
  </ReviewDialog>;
}
