"use client";

import { useTableVisit } from "../../shared/useTableVisit";
import { Button, Card, DataTable, Dialog, Notice, Select, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { goToSignIn } from "@/client/api";

import { useHost } from "../../context";
import { courseOpeningsMessages as t } from "./messages.hr";
import { groupByYear, mergeTargets, suggestedTarget, type MergeTarget, type Opening } from "./model";
import { decide, readOpenings, readTargets, type DecisionOutcome } from "./read";
import { Outcome, type Said } from "../../shared/outcome/Outcome";
import { useKeptRead } from "../../shared/outcome/use-kept-read";
import { useRegion } from "../../settings/region/use-region";
import type { Stamp } from "../../settings/region/region";

export const COURSE_OPENINGS_PATH = "/ustanova/otvoreni-kolegiji";

const fill = (text: string, values: Record<string, string>) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), text);
const nameOf = (o: Opening) => (o.name === "" ? t.unknownCourse : o.name);

type Mode = "keep" | "merge";
type Targets = { kind: "loading" } | { kind: "ok"; courses: readonly MergeTarget[] } | { kind: "failed" };

/**
 * The confirmation of one decision; a merge first loads the courses of the year and starts on the similar one.
 * Closing it after an answer that confirmed nothing tells the page to read the list again.
 */
function DecisionDialog({ opening, mode, onClose, onOutcome }: {
  opening: Opening; mode: Mode;
  onClose: (listMayBeOld: boolean) => void; onOutcome: (outcome: DecisionOutcome) => void;
}) {
  const [targets, setTargets] = useState<Targets>(mode === "merge" ? { kind: "loading" } : { kind: "ok", courses: [] });
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (mode !== "merge") return;
    let active = true;
    void readTargets(opening.academicYear).then((read) => {
      if (!active) return;
      if (read.kind !== "ok") { setTargets({ kind: "failed" }); return; }
      // The courses of the year as the server lists them, plus none of the course itself.
      const choices = mergeTargets(opening.courseId, read.value);
      setTargets({ kind: "ok", courses: choices });
      setTarget(suggestedTarget(opening, choices));
    });
    return () => { active = false; };
  }, [mode, opening, attempt]);

  const choices = targets.kind === "ok" ? targets.courses : [];
  const name = nameOf(opening);
  const merge = mode === "merge";
  const ready = !merge || (targets.kind === "ok" && choices.length > 0);

  const confirm = async () => {
    if (merge && target === "") { setProblem(t.targetRequired); return; }
    setBusy(true);
    setProblem(null);
    const outcome = await decide(opening.courseId, merge ? { resolution: "merged", targetCourseId: target } : { resolution: "kept" });
    setBusy(false);
    if (outcome.kind === "decided") { onOutcome(outcome); return; }
    // 409 and 404 change what the list shows, so the page reads it again; the others stay in the dialog.
    if (outcome.kind === "conflict" || outcome.kind === "notFound" || outcome.kind === "signedOut") { onOutcome(outcome); return; }
    if (outcome.kind === "unavailable") setUnconfirmed(true);
    setProblem(outcome.kind === "forbidden" ? t.forbidden : outcome.kind === "invalid" ? t.invalid : t.failed);
  };

  return (
    <Dialog
      open title={merge ? t.mergeTitle : t.keepTitle} onClose={() => onClose(unconfirmed)} dismissible={!busy} error={problem ?? undefined}
      actions={<>
        <Button tone="quiet" disabled={busy} onClick={() => onClose(unconfirmed)}>{t.cancel}</Button>
        <Button tone="primary" busy={busy} disabled={!ready} onClick={() => void confirm()}>{busy ? t.working : merge ? t.mergeConfirm : t.keepConfirm}</Button>
      </>}
    >
      <p>{fill(merge ? t.mergeBody : t.keepBody, { name, year: opening.academicYear })}</p>
      {merge && targets.kind === "loading" && <p role="status">{t.targetsLoading}</p>}
      {merge && targets.kind === "failed" && (
        <>
          <p role="alert">{t.targetsUnavailable}</p>
          <Button tone="secondary" onClick={() => { setTargets({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
        </>
      )}
      {merge && targets.kind === "ok" && choices.length === 0 && <p role="status">{t.targetsNone}</p>}
      {merge && targets.kind === "ok" && choices.length > 0 && (
        <Select
          label={t.mergeTarget} placeholder={t.mergeTargetPlaceholder} value={target}
          options={choices.map((c) => ({ value: c.courseId, label: c.name }))}
          hint={opening.similarCourseId !== null && target === opening.similarCourseId ? fill(t.suggestion, { name: choices.find((c) => c.courseId === target)?.name ?? "" }) : undefined}
          onChange={(e) => { setTarget(e.target.value); setProblem(null); }}
        />
      )}
    </Dialog>
  );
}

function stateText(o: Opening, names: readonly MergeTarget[]) {
  if (o.state === "merged") {
    const into = names.find((c) => c.courseId === o.mergedInto)?.name;
    return `${t.state.merged}. ${into === undefined ? t.mergedIntoUnknown : fill(t.mergedInto, { name: into })}`;
  }
  return t.state[o.state];
}

function YearCard({ year, openings, names, isSettled, onAct }: {
  year: string; openings: readonly Opening[]; names: readonly MergeTarget[]; isSettled: (courseId: string) => boolean; onAct: (o: Opening, mode: Mode) => void;
}) {
  const { date } = useRegion("hr");
  const tableVisit = useTableVisit("openings." + year);
  const columns: DataTableColumn<Opening>[] = [
    { id: "name", sortValue: nameOf, header: t.colName, cell: nameOf, rowHeader: true },
    { id: "opened", sortValue: (o) => new Date(o.openedAt), header: t.colOpenedAt, cell: (o) => date(o.openedAt) },
    { id: "ai", sortValue: (o) => t.aiPolicy[o.aiPolicy], header: t.colAiPolicy, cell: (o) => t.aiPolicy[o.aiPolicy] },
    {
      id: "state", sortValue: (o) => t.state[o.state], header: t.colState,
      cell: (o) => (
        <>
          <span>{stateText(o, names)}</span>
          {o.resolvedAt !== null && <><br /><span>{fill(t.resolvedAt, { date: date(o.resolvedAt) })}</span></>}
        </>
      ),
    },
    {
      id: "actions", header: t.colActions,
      cell: (o) => o.state !== "pending" || isSettled(o.courseId) ? null : (
        <>
          <Button size="dense" tone="secondary" aria-label={fill(t.keepFor, { name: nameOf(o) })} onClick={() => onAct(o, "keep")}>{t.keep}</Button>
          <Button size="dense" tone="secondary" aria-label={fill(t.mergeFor, { name: nameOf(o) })} onClick={() => onAct(o, "merge")}>{t.merge}</Button>
        </>
      ),
    },
  ];
  return (
    <Card title={fill(t.yearHeading, { year })} level={2}>
      <DataTable {...tableVisit} summaryColumn="state" searchText={nameOf}
        columnPicker={{ scope: "course-openings", optional: ["opened", "ai"] }}
        caption={fill(t.yearCaption, { year })} columns={columns} rows={openings} rowKey={(o) => o.courseId} empty={t.empty} />
    </Card>
  );
}

async function loadOpenings() {
  const result = await readOpenings();
  return result.kind === "ok" ? { kind: "ready" as const, value: result.value } : result;
}

/**
 * NF-A-OTVARANJA-WEB: the courses teachers opened, by academic year, with the state the server holds
 * (pending, kept, merged) and the administrator's two decisions, each after a confirmation. The list is read
 * again after every answer that changes what it shows (a decision, 409, 404); 403 and 409 are said plainly.
 * What came of a decision stays on the page, in focus, also when that repeated read fails.
 */
export default function CourseOpeningsPage() {
  const { base } = useHost();
  const { read, rereadFailed, reload, replace, settle, isSettled } = useKeptRead(loadOpenings);
  const [dialog, setDialog] = useState<{ opening: Opening; mode: Mode } | null>(null);
  const [said, setSaid] = useState<Said | null>(null);

  useEffect(() => {
    if (read.kind === "signedOut") goToSignIn(appHref(base, COURSE_OPENINGS_PATH));
  }, [read, base]);

  const outcome = (opening: Opening, mode: Mode) => (result: DecisionOutcome) => {
    setDialog(null);
    if (result.kind === "signedOut") { replace({ kind: "signedOut" }); return; }
    if (result.kind === "decided") setSaid({ text: fill(mode === "merge" ? t.merged : t.kept, { name: nameOf(opening) }) });
    else if (result.kind === "conflict") setSaid({ text: t.conflict, bad: true });
    else if (result.kind === "notFound") setSaid({ text: t.notFound, bad: true });
    settle(opening.courseId);
    reload();
  };

  const content = () => {
    if (read.kind === "loading") return <Card title={t.title} level={2}><p role="status">{t.loading}</p></Card>;
    if (read.kind === "signedOut") return <Card title={t.title} level={2}><p role="alert">{t.signedOut}</p></Card>;
    if (read.kind === "denied") return <Card title={t.title} level={2}><p role="alert">{t.denied}</p></Card>;
    if (read.kind !== "ready") {
      return (
        <Card title={t.title} level={2}>
          <p role="alert">{t.unavailable}</p>
          <Button onClick={reload}>{t.retry}</Button>
        </Card>
      );
    }
    const { openings, truncated } = read.value;
    const names = openings.map((o) => ({ courseId: o.courseId, name: o.name }));
    return (
      <>
        {rereadFailed && <><Notice tone="warn">{t.rereadFailed}</Notice><Button tone="secondary" onClick={reload}>{t.retry}</Button></>}
        {truncated && <p role="status">{t.truncated}</p>}
        {openings.length === 0 ? <Card title={t.title} level={2}><p>{t.empty}</p></Card> : groupByYear(openings).map((group) => (
          <YearCard key={group.year} year={group.year} openings={group.openings} names={names} isSettled={isSettled} onAct={(opening, mode) => { setSaid(null); setDialog({ opening, mode }); }} />
        ))}
        {dialog !== null && (
          <DecisionDialog
            key={`${dialog.opening.courseId}:${dialog.mode}`} opening={dialog.opening} mode={dialog.mode}
            onClose={(listMayBeOld) => { setDialog(null); if (listMayBeOld) reload(); }} onOutcome={outcome(dialog.opening, dialog.mode)}
          />
        )}
      </>
    );
  };

  return <><Outcome said={said} />{content()}</>;
}
