"use client";

import { Button } from "@ductura/ui";
import { useState, type ReactNode } from "react";

import type { N10Port } from "../../teacher/n10/model";
import { replayLink } from "../replay-entry/entry";
import { momentQuestionsHr as t } from "./messages.hr";
import styles from "./MomentQuestions.module.css";
import { momentQuestionsOf, type MomentQuestion } from "./questions";

export type MomentPort = Pick<N10Port, "summary" | "details">;

type Props = {
  port: MomentPort;
  documentId: string;
  /** Null where the reader has no replay of this work. */
  replayHref: string | null;
  note: string;
  /** What the reader can do with a question besides opening its moment. */
  action?: (question: MomentQuestion) => ReactNode;
};

/** Closed until asked for, so a page that is not used for it reads nothing. */
export default function MomentQuestions({ port, documentId, replayHref, note, action }: Props) {
  const [read, setRead] = useState<readonly MomentQuestion[] | "loading" | "unavailable" | null>(null);
  const load = async () => {
    setRead("loading");
    try {
      const [summary, details] = await Promise.all([port.summary(documentId), port.details(documentId)]);
      // Without the details the list would silently lack the assistant and the imports, and two readers could see two lists.
      setRead(summary.kind === "ok" && details.kind === "ok" ? momentQuestionsOf(summary.summary, details.details) : "unavailable");
    } catch {
      setRead("unavailable");
    }
  };
  return (
    <section className={styles.block}>
      <h3>{t.title}</h3>
      <p>{note}</p>
      {(read === null || read === "unavailable") && <p><Button tone="quiet" onClick={() => void load()}>{t.title}</Button></p>}
      {read === "loading" && <p role="status">{t.loading}</p>}
      {read === "unavailable" && <p role="status">{t.unavailable}</p>}
      {Array.isArray(read) && (read.length === 0 ? <p role="status">{t.none}</p> : (
        <ol>
          {(read as readonly MomentQuestion[]).map((q) => (
            <li key={`${q.at} ${q.text}`}>
              <p>{q.text}</p>
              <div className={styles.acts}>
                {replayHref !== null && <a href={replayLink(replayHref, "work", { kind: "place", at: q.at })}>{t.open}</a>}
                {action?.(q)}
              </div>
            </li>
          ))}
        </ol>
      ))}
    </section>
  );
}
