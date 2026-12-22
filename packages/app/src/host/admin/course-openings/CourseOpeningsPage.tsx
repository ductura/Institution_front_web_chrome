"use client";

import { useTableVisit } from "../../shared/useTableVisit";
import { Button, Card, DataTable, Select, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { goToSignIn } from "@/client/api";
import { asksSecondFactor } from "@/client/second-factor-signal";

import { useHost } from "../../context";
import { courseOpeningsMessages as t } from "./messages.hr";
import { groupByYear, mergeTargets, suggestedTarget, type MergeTarget, type Opening } from "./model";
import { decide, readOpenings, readTargets, type Decision } from "./read";
import { useActionList, type ActionList } from "../../shared/actions/action-list";
import { ActionResult, ConfirmAction } from "../../shared/actions/ActionResult";
import type { Refusal, WriteOutcome } from "../../shared/actions/write-outcome";
import { useRegion } from "../../settings/region/use-region";
import type { Stamp } from "../../settings/region/region";

export const COURSE_OPENINGS_PATH = "/ustanova/otvoreni-kolegiji";

const fill = (text: string, values: Record<string, string>) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), text);
const nameOf = (o: Opening) => (o.name === "" ? t.unknownCourse : o.name);

/** The page's own words; a 403 that asks for the second factor keeps the shared text. */
function refused({ status, reason }: Refusal) {
  if (status === 403) return asksSecondFactor(reason) ? undefined : t.forbidden;
  if (status === 404) return t.notFound;
  if (status === 409) return t.conflict;
  return status === 400 || status === 413 || status === 415 || status === 422 ? t.invalid : undefined;
}

type Mode = "keep" | "merge";
type Targets = { kind: "loading" } | { kind: "ok"; courses: readonly MergeTarget[] } | { kind: "failed" };

/** The confirmation of one decision; a merge first loads the courses of the year and starts on the similar one. */
function DecisionDialog({ actions, opening, mode, onClose, onDecide }: {
  actions: ActionList<unknown>; opening: Opening; mode: Mode;
  onClose: () => void; onDecide: (decision: Decision) => Promise<WriteOutcome | null>;
}) {
  const [targets, setTargets] = useState<Targets>(mode === "merge" ? { kind: "loading" } : { kind: "ok", courses: [] });
  const [target, setTarget] = useState("");
  const [missing, setMissing] = useState(false);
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

  const confirm = async () => {
    if (!merge) return onDecide({ resolution: "kept" });
    if (choices.length === 0) return null;
    if (target === "") { setMissing(true); return null; }
    return onDecide({ resolution: "merged", targetCourseId: target });
  };

  return (
    <ConfirmAction
      actions={actions} open title={merge ? t.mergeTitle : t.keepTitle} confirmLabel={merge ? t.mergeConfirm : t.keepConfirm}
      refused={refused} onConfirm={confirm} onClose={onClose}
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
          label={t.mergeTarget} placeholder={t.mergeTargetPlaceholder} value={target} error={missing ? t.targetRequired : undefined}
          options={choices.map((c) => ({ value: c.courseId, label: c.name }))}
          hint={opening.similarCourseId !== null && target === opening.similarCourseId ? fill(t.suggestion, { name: choices.find((c) => c.courseId === target)?.name ?? "" }) : undefined}
          onChange={(e) => { setTarget(e.target.value); setMissing(false); }}
        />
      )}
    </ConfirmAction>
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

/**
 * NF-A-OTVARANJA-WEB: the courses teachers opened, by academic year, with the state the server holds
 * (pending, kept, merged) and the administrator's two decisions, each after a confirmation. What came of a
 * decision stays on the page also when the list cannot be read again (shared/actions).
 */
export default function CourseOpeningsPage() {
  const { base } = useHost();
  const actions = useActionList(() => readOpenings());
  const { list, refreshing, refresh } = actions;
  const [dialog, setDialog] = useState<{ opening: Opening; mode: Mode } | null>(null);
  // Decided here, or changed by someone else: until the list is read again its old row offers no decision.
  const [settled, setSettled] = useState<readonly string[]>([]);

  useEffect(() => {
    if (list.kind === "signedOut") goToSignIn(appHref(base, COURSE_OPENINGS_PATH));
  }, [list, base]);

  const onDecide = ({ opening, mode }: { opening: Opening; mode: Mode }) => async (decision: Decision) => {
    const done = fill(mode === "merge" ? t.merged : t.kept, { name: nameOf(opening) });
    const out = await actions.act(() => decide(opening.courseId, decision), { done, refused });
    const status = out?.kind === "refused" ? out.status : null;
    if (status === 401) goToSignIn(appHref(base, COURSE_OPENINGS_PATH));
    // 409 and 404 change what the list shows, so their answer belongs beside the list, not in the dialog.
    const moved = status === 409 || status === 404;
    if (moved || out?.kind === "done") setSettled((ids) => [...ids, opening.courseId]);
    if (!moved) return out;
    setDialog(null);
    return null;
  };

  const content = () => {
    if (list.kind === "loading") return <Card title={t.title} level={2}><p role="status">{t.loading}</p></Card>;
    if (list.kind === "signedOut") return <Card title={t.title} level={2}><p role="alert">{t.signedOut}</p></Card>;
    if (list.kind === "denied") return <Card title={t.title} level={2}><p role="alert">{t.denied}</p></Card>;
    if (list.kind !== "ok") {
      return (
        <Card title={t.title} level={2}>
          <p role="alert">{t.unavailable}</p>
          <Button onClick={() => void refresh()}>{t.retry}</Button>
        </Card>
      );
    }
    const { openings, truncated } = list.value;
    const isSettled = (id: string) => settled.includes(id) && (list.stale || refreshing);
    const names = openings.map((o) => ({ courseId: o.courseId, name: o.name }));
    return (
      <>
        {truncated && <p role="status">{t.truncated}</p>}
        {openings.length === 0 ? <Card title={t.title} level={2}><p>{t.empty}</p></Card> : groupByYear(openings).map((group) => (
          <YearCard key={group.year} year={group.year} openings={group.openings} names={names} isSettled={isSettled} onAct={(opening, mode) => { actions.clear(); setDialog({ opening, mode }); }} />
        ))}
      </>
    );
  };

  return (
    <>
      <ActionResult actions={actions} hold={dialog !== null} />
      {content()}
      {dialog !== null && (
        <DecisionDialog
          key={`${dialog.opening.courseId}:${dialog.mode}`} actions={actions} opening={dialog.opening} mode={dialog.mode}
          onClose={() => setDialog(null)} onDecide={onDecide(dialog)}
        />
      )}
    </>
  );
}
