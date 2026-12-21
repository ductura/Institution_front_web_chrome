"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ActionRow, Button, Card, Notice, Select } from "@ductura/ui";

import { createApi } from "../../../../../../src/client/api";
import { nextPath } from "../../../bases";
import { useHost } from "../../context";
import { continueInDuctura, editorRoute, readTargets, type Continued, type Targets } from "./model";
import { nastaviMessages as t } from "./messages.hr";

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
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
      setMessage(t.done(result.words));
      router.push(nextPath(base, editorRoute(result.assignmentId)));
      return;
    }
    setBusy(false);
    setMessage(failure(result));
  };

  return (
    <Card level={2} title={t.open}>
      {targets === null ? <Button tone="secondary" onClick={() => void open()}>{t.open}</Button> : (
        <>
          <p>{t.lead}</p>
          {targets === "loading" ? <p role="status">{t.loading}</p>
            : targets.kind === "ok" ? (
              <>
                <Select label={t.assignment} name={selectId} value={assignmentId} hint={t.assignmentHint}
                  options={targets.targets.map((a) => ({ value: a.assignmentId, label: fill(t.option, { title: a.title, course: a.courseName, due: day(a.dueAt) }) }))}
                  onChange={(e) => setAssignmentId(e.target.value)} />
                {targets.total > targets.targets.length ? <p>{fill(t.more, { shown: targets.targets.length, total: targets.total })}</p> : null}
                <ActionRow>
                  <Button tone="primary" busy={busy} disabled={busy} onClick={() => void start()}>{t.start}</Button>
                  <Button tone="quiet" disabled={busy} onClick={() => { setTargets(null); setMessage(""); }}>{t.cancel}</Button>
                </ActionRow>
              </>
            ) : <Notice>{targets.kind === "empty" ? t.empty : t.states[targets.kind]}</Notice>}
          <p role="status">{message}</p>
        </>
      )}
    </Card>
  );
}
