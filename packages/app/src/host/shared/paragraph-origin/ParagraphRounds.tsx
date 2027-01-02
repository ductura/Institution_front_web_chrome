"use client";

import { useState } from "react";

import type { WordPart } from "../text-diff/word-diff";
import s from "../rounds/rounds.module.css";
import { paragraphRoundsMessages as t } from "./messages.hr";
import { paragraphChoices, paragraphHistory, readRoundBlocks, type ParagraphStep, type RoundRef, type RoundText } from "./paragraph-rounds";

function Changes({ before, text, parts }: { before: string; text: string; parts: readonly WordPart[] | null }) {
  if (!parts) return <><del>{before}</del>{" "}<ins>{text}</ins></>;
  return parts.map((part, i) => part.kind === "added" ? <ins key={i}>{part.text}</ins>
    : part.kind === "removed" ? <del key={i}>{part.text}</del> : part.text);
}

function Step({ step }: { step: ParagraphStep }) {
  return <li className={s.paper}>
    <div><b>{step.label}</b>{step.state === "changed" ? <Changes {...step} />
      : step.state === "absent" ? <em>{t.absent}</em>
      : step.state === "unavailable" ? <em>{t.withdrawn}</em>
      : step.state === "same" ? <em>{t.same}</em>
      : step.state === "added" ? <><em>{t.added}</em>{" "}<ins>{step.text}</ins></>
      : step.text}</div>
  </li>;
}

/** IDE-N12: the history of one paragraph through all submitted rounds, the same for the student and the teacher. */
export default function ParagraphRounds({ documentId, rounds }: { documentId: string; rounds: readonly RoundRef[] }) {
  const [texts, setTexts] = useState<readonly RoundText[] | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState("");
  const load = async () => {
    setBusy(true);
    const read = await Promise.all(rounds.map(async ({ label, revision }) => {
      const blocks = await readRoundBlocks(documentId, revision);
      return blocks && { label, blocks: blocks === "unavailable" ? null : blocks };
    })).catch(() => [null]);
    setTexts(read.every((round) => round !== null) ? (read as RoundText[]) : "failed");
    setBusy(false);
  };
  const ready = Array.isArray(texts) ? (texts as readonly RoundText[]) : null;
  const choices = ready ? paragraphChoices(ready) : [];
  const id = chosen || choices[0]?.id;
  return <details className={s.rounds}>
    <summary>{t.title}</summary>
    {!ready && <>
      {texts === "failed" && <p role="status">{t.unavailable}</p>}
      <button type="button" disabled={busy} onClick={load}>{busy ? t.loading : texts === "failed" ? t.retry : t.show}</button>
    </>}
    {ready && !id && <p role="status">{ready.some((round) => round.blocks) ? t.none : t.unavailable}</p>}
    {ready && id && <>
      <p><label>{t.paragraph}<select value={id} onChange={(e) => setChosen(e.target.value)}>
        {choices.map((choice) => <option key={choice.id} value={choice.id}>
          {choice.inLatest ? choice.opening : t.earlierOnly(choice.opening)}
        </option>)}
      </select></label></p>
      <ol>{paragraphHistory(ready, id).map((step) => <Step key={step.label} step={step} />)}</ol>
    </>}
  </details>;
}
