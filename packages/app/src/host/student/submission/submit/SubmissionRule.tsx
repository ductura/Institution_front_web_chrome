"use client";

import { useEffect, useState } from "react";
import { readWorkRetention, type WorkRetention } from "../../../../../../../src/client/work-retention";
import { submitText } from "./messages.hr";

const t = submitText.retention;

export function SubmissionRule({ documentId, view }: { documentId: string; view: "submission" | "archive" }) {
  const next = view === "submission" ? " " + t.next : "";
  const [rule, setRule] = useState<WorkRetention | null>();
  useEffect(() => {
    let current = true;
    void readWorkRetention(documentId).then(value => { if (current) setRule(value); });
    return () => { current = false; };
  }, [documentId]);
  if (rule === undefined) return <p role="status">{t.checking}</p>;
  if (rule === null) return <p role="status">{t.missing}</p>;
  if (rule.state === "not_submitted") return <p role="status">{t.notSubmitted}</p>;
  if (rule.state === "not_set") return <p role="status">{t.notSet}{next}</p>;
  return <div role="status" style={{ overflowWrap: "anywhere" }}>
    <strong>{t.previous}</strong>
    <p>{rule.kind === "years" ? t.years(rule.years) + " " + t.starts[rule.starts] : t[rule.kind]}</p>
    <p>{t.list(rule.listName, rule.listMark)}</p>
    <p>{t.noDeletion}{next}</p>
  </div>;
}
