"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Select } from "@ductura/ui";

import { createApi } from "../../../../../../src/client/api";
import { nextPath } from "../../../bases";
import { useHost } from "../../context";
import { ICONS } from "../../student/look/Look";
import look from "../../student/look/look.module.css";
import { fill } from "../tool/Tool";
import styles from "../tool/tool.module.css";
import { continueInDuctura, editorRoute, readTargets, type Continued, type Targets } from "./model";
import { nastaviMessages as t } from "./messages.hr";

const day = (iso: string) => `${iso.slice(8, 10)}. ${iso.slice(5, 7)}. ${iso.slice(0, 4)}.`;

function failure(result: Exclude<Continued, { kind: "continued" }>): string {
  return result.kind === "refused" ? t.refused[result.reason] : t.states[result.kind];
}

/**
 * LM-P1-WEB (LEKTA-MOTOR P1): the student carries the file of this report on into an assignment. Nothing is read or
 * sent until the student opens this and presses the button; the file then goes through the ordinary import.
 */
export function Nastavi({ file, call }: { file: File; call?: ReturnType<typeof createApi> }) {
  const { base } = useHost();
  const router = useRouter();
  const given = useRef(call ?? createApi());
  const selectId = useId();
  const [targets, setTargets] = useState<Targets | "loading" | null>(null);
  const [assignmentId, setAssignmentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [editorPath, setEditorPath] = useState("");

  const open = async () => {
    setMessage("");
    setTargets("loading");
    const read = await readTargets(given.current);
    setTargets(read);
    if (read.kind === "ok") setAssignmentId(read.targets[0]?.assignmentId ?? "");
  };
  const start = async () => {
    if (assignmentId === "") { setMessage(t.states.noAssignment); return; }
    setBusy(true);
    setMessage(t.working);
    const result = await continueInDuctura(file, assignmentId, given.current);
    if (result.kind === "continued") {
      const path = nextPath(base, editorRoute(result.assignmentId));
      // The student reads that the comments were not kept before leaving this page.
      if (result.comments === "notSaved") {
        setEditorPath(path);
        setMessage(t.commentsNotSaved(result.words));
        return;
      }
      setMessage(t.done(result.words));
      router.push(path);
      return;
    }
    setBusy(false);
    setMessage(failure(result));
  };

  return (
    <div className={styles.after}>
      {editorPath ? (
        <section className={styles.carry} aria-label={t.open}>
          <p role="status">{message}</p>
          <button type="button" className={`${look.btn} ${look.main}`} onClick={() => router.push(editorPath)}>{t.openEditor}</button>
        </section>
      ) : targets === null ? <button type="button" className={look.btn} onClick={() => void open()}>{t.open}{ICONS.arrow}</button> : (
        <section className={styles.carry} aria-label={t.open}>
          <h2>{t.open}</h2>
          <p className={styles.private}>{t.lead}</p>
          {targets === "loading" ? <p role="status">{t.loading}</p>
            : targets.kind === "ok" ? (
              <>
                <Select label={t.assignment} name={selectId} value={assignmentId} hint={t.assignmentHint}
                  options={targets.targets.map((a) => ({ value: a.assignmentId, label: fill(t.option, { title: a.title, course: a.courseName, due: day(a.dueAt) }) }))}
                  onChange={(e) => setAssignmentId(e.target.value)} />
                {targets.total > targets.targets.length ? <p>{fill(t.more, { shown: targets.targets.length, total: targets.total })}</p> : null}
                <div className={styles.after}>
                  <button type="button" className={`${look.btn} ${look.main}`} disabled={busy} onClick={() => void start()}>{t.start}</button>
                  <button type="button" className={look.btn} disabled={busy} onClick={() => { setTargets(null); setMessage(""); }}>{t.cancel}</button>
                </div>
              </>
            ) : <p>{targets.kind === "empty" ? t.empty : t.states[targets.kind]}</p>}
          <p role="status">{message}</p>
        </section>
      )}
    </div>
  );
}
