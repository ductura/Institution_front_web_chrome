"use client";

// IDE-F3-WEB-RUBRIKA-SAMOPROVJERA: the student's own check against the rubric, for the part of the text under the
// cursor, and an overview per criterion. The look is that of the other lists of "Pregled" (PregledViews). Shown only
// when the assignment has a rubric; every other answer of the read shows nothing, since this is an aid.
import type { Editor } from "@tiptap/core";
import { useEffect, useMemo, useState } from "react";

import { Chip } from "@ductura/ui";
import { createApi } from "@/client/api";

import { useChapterScope } from "../../editor/comments/chapter-scope";
import { useLocale } from "../../../i18n";
import v from "../../editor/right/PregledViews.module.css";
import { defaultExerciseCriteria } from "../../exercise-rubric/publication";
import { selfCheckHr as t } from "./messages.hr";
import { readRubric, type RubricCriterion, type RubricRead } from "./read";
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
  const { exerciseRubricDefaults } = useLocale().app;
  if (read?.kind !== "ok" || check === null || key === null) return null;

  const mark = (criterion: string, value: (typeof SELF_MARKS)[number]) => {
    const next = setMark(check, part, criterion, value);
    setCheck(next);
    setSaved(writeSelfCheck(storage(), key, next));
  };
  // Version 0 is the built-in criteria: the server sends message keys, so the names come from the app (as in RubricCard).
  const builtIns = read.version === 0 ? defaultExerciseCriteria(exerciseRubricDefaults) : [];
  const titleOf = (c: RubricCriterion) => builtIns.find((b) => b.id === c.id)?.title ?? c.title;
  const here = check.get(part);
  const name = (p: string) => (p === WHOLE ? t.wholeWork : p);
  return (
    <section className={v.view} aria-labelledby="rubric-self-check" data-rubric-self-check="">
      <h3 id="rubric-self-check">{t.heading}</h3>
      <p className={v.intro}>{t.note}</p>
      {saved ? null : <p role="status">{t.notSaved}</p>}
      <p>{t.part(name(part))}</p>
      <ul className={v.list}>
        {read.criteria.map((criterion) => (
          <li key={criterion.id} className={v.item}>
            <strong>{titleOf(criterion)}</strong>
            <div role="group" aria-label={titleOf(criterion)} className={v.scope}>
              {SELF_MARKS.map((value) => (
                <Chip key={value} pressed={here?.get(criterion.id) === value}
                  aria-label={t.markOf(t.marks[value], titleOf(criterion))} onClick={() => mark(criterion.id, value)}>
                  {t.marks[value]}
                </Chip>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <h4>{t.overview}</h4>
      <ul className={v.list}>
        {rows.map((row) => (
          <li key={row.criterion.id} data-status={row.status} className={v.item}>
            <strong>{titleOf(row.criterion)}:</strong> {t.status[row.status]}
            {row.parts.length === 0 ? null : <> ({t.inParts(row.parts.map(name).join(", "))})</>}
          </li>
        ))}
      </ul>
    </section>
  );
}
