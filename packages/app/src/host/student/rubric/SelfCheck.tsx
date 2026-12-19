"use client";

// IDE-F3-WEB-RUBRIKA-SAMOPROVJERA: the student's own check against the rubric, for the part of the text under the
// cursor, and an overview per criterion. Only the logic is wired here; the look is Design Studio's. Shown only
// when the assignment has a rubric; every other answer of the read shows nothing, since this is an aid.
import type { Editor } from "@tiptap/core";
import { useEffect, useMemo, useState } from "react";

import { createApi } from "@/client/api";

import { useChapterScope } from "../../editor/comments/chapter-scope";
import { selfCheckHr as t } from "./messages.hr";
import { readRubric, type RubricRead } from "./read";
import { partOf, readSelfCheck, SELF_MARKS, selfCheckKey, setMark, summary, WHOLE, writeSelfCheck, type SelfCheck } from "./self-check";

const storage = (): Storage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

export function RubricSelfCheck({ editor, scope, assignmentId }: { editor: Editor | null; scope: string; assignmentId: string }) {
  const [read, setRead] = useState<RubricRead | null>(null);
  useEffect(() => {
    let live = true;
    void readRubric(createApi(), assignmentId).then((r) => { if (live) setRead(r); }).catch(() => undefined);
    return () => { live = false; };
  }, [assignmentId]);
  const key = read?.kind === "ok" ? selfCheckKey(scope, assignmentId, read.version) : null;
  const [check, setCheck] = useState<SelfCheck | null>(null);
  const [saved, setSaved] = useState(true);
  useEffect(() => { setCheck(key === null ? null : readSelfCheck(storage(), key)); }, [key]);
  const part = partOf(useChapterScope(editor));
  const rows = useMemo(() => (read?.kind === "ok" && check !== null ? summary(read.criteria, check) : []), [read, check]);
  if (read?.kind !== "ok" || check === null || key === null) return null;

  const mark = (criterion: string, value: (typeof SELF_MARKS)[number]) => {
    const next = setMark(check, part, criterion, value);
    setCheck(next);
    setSaved(writeSelfCheck(storage(), key, next));
  };
  const here = check.get(part);
  const name = (p: string) => (p === WHOLE ? t.wholeWork : p);
  return (
    <section aria-labelledby="rubric-self-check" data-rubric-self-check="">
      <h3 id="rubric-self-check">{t.heading}</h3>
      <p>{t.note}</p>
      {saved ? null : <p role="status">{t.notSaved}</p>}
      <p>{t.part(name(part))}</p>
      <ul>
        {read.criteria.map((criterion) => (
          <li key={criterion.id}>
            <span>{criterion.title}</span>
            {SELF_MARKS.map((value) => (
              <button key={value} type="button" aria-pressed={here?.get(criterion.id) === value}
                aria-label={t.markOf(t.marks[value], criterion.title)} onClick={() => mark(criterion.id, value)}>
                {t.marks[value]}
              </button>
            ))}
          </li>
        ))}
      </ul>
      <h4>{t.overview}</h4>
      <ul>
        {rows.map((row) => (
          <li key={row.criterion.id} data-status={row.status}>
            {row.criterion.title}: {t.status[row.status]}
            {row.parts.length === 0 ? null : <> ({t.inParts(row.parts.map(name).join(", "))})</>}
          </li>
        ))}
      </ul>
    </section>
  );
}
