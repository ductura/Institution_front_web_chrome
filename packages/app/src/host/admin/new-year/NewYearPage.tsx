"use client";

import { Button, Card, Checkbox, DataTable, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useCallback, useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { goToSignIn } from "@/client/api";

import { useHost } from "../../context";
import { readAcademicYears, type FailedKind } from "../../institution/reads";
import { readOpenings } from "../course-openings/read";
import type { Opening } from "../course-openings/model";
import { newYearMessages as t } from "./messages.hr";
import { chosenIds, isAcademicYear, openingsOfYear, suggestedYear, transferable, yearChoices, type PreviewCourse } from "./model";
import { openYear, readPreview, type OpenOutcome, type Preview } from "./read";

export const NEW_YEAR_PATH = "/ustanova/nova-godina";
const OPENINGS_PATH = "/ustanova/otvoreni-kolegiji";

const fill = (text: string, values: Record<string, string | number>) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), text);
const nameOf = (c: { name: string }) => (c.name === "" ? t.unknownCourse : c.name);

type Load<T> = { kind: "loading" } | { kind: "ok"; value: T } | { kind: FailedKind };

function Problem({ kind, onRetry }: { kind: FailedKind; onRetry: () => void }) {
  const text = kind === "signedOut" ? t.signedOut : kind === "denied" ? t.denied : t.unavailable;
  return (
    <>
      <p role="alert">{text}</p>
      {kind === "unavailable" && <Button tone="secondary" onClick={onRetry}>{t.retry}</Button>}
    </>
  );
}

/**
 * NF-A-NOVA-GODINA-WEB: "Nova akademska godina" in four steps (year, courses of the year before, the courses the
 * teachers opened themselves, confirmation). Nothing is written before the last step; the server's answer is
 * checked against what was asked, and 403 and 409 are said plainly.
 */
export default function NewYearPage() {
  const { base } = useHost();
  const [step, setStep] = useState(1);
  const [years, setYears] = useState<Load<readonly string[]>>({ kind: "loading" });
  const [year, setYear] = useState("");
  const [yearProblem, setYearProblem] = useState<string | null>(null);
  const [preview, setPreview] = useState<Load<Preview>>({ kind: "loading" });
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [openings, setOpenings] = useState<Load<readonly Opening[]>>({ kind: "loading" });
  const [truncated, setTruncated] = useState(false);
  const [stepProblem, setStepProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [done, setDone] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    setYears({ kind: "loading" });
    void readAcademicYears().then((r) => {
      if (!active) return;
      setYears(r.kind === "ok" ? { kind: "ok", value: r.value } : { kind: r.kind });
      if (r.kind === "ok") setYear((current) => (current !== "" ? current : suggestedYear(r.value) ?? ""));
    });
    return () => { active = false; };
  }, [attempt]);

  // The preview is read when step 2 opens (and again after a 409), the opened courses when step 3 opens.
  useEffect(() => {
    if (step !== 2 || !isAcademicYear(year)) return;
    let active = true;
    setPreview({ kind: "loading" });
    void readPreview(year).then((r) => {
      if (!active) return;
      if (r.kind !== "ok") { setPreview({ kind: r.kind }); return; }
      setPreview({ kind: "ok", value: r.value });
      setChosen((before) => new Set(transferable(r.value.courses).map((c) => c.sourceCourseId).filter((id) => before.has(id))));
    });
    return () => { active = false; };
  }, [step, year, attempt]);
  useEffect(() => {
    if (step !== 3) return;
    let active = true;
    setOpenings({ kind: "loading" });
    void readOpenings().then((r) => {
      if (!active) return;
      setTruncated(r.kind === "ok" && r.value.truncated);
      setOpenings(r.kind === "ok" ? { kind: "ok", value: r.value.openings } : { kind: r.kind });
    });
    return () => { active = false; };
  }, [step, attempt]);

  const signedOut = [years, preview, openings].some((l) => l.kind === "signedOut");
  useEffect(() => { if (signedOut) goToSignIn(appHref(base, NEW_YEAR_PATH)); }, [signedOut, base]);

  const names = ["", ...t.steps];
  const heading = fill(t.stepOf, { n: step, name: names[step] ?? "" });
  const courses: readonly PreviewCourse[] = preview.kind === "ok" ? preview.value.courses : [];
  const ids = chosenIds(courses, chosen);

  const toStep2 = () => {
    if (!isAcademicYear(year)) { setYearProblem(t.yearRequired); return; }
    setYearProblem(null); setResult(null); setStep(2);
  };
  const toStep3 = () => {
    if (ids.length === 0) { setStepProblem(t.noneChosen); return; }
    setStepProblem(null); setStep(3);
  };
  const confirm = async () => {
    setBusy(true); setResult(null);
    const outcome: OpenOutcome = await openYear(year, ids);
    setBusy(false);
    if (outcome.kind === "opened") { setDone(true); setResult({ tone: "status", text: fill(t.done, { year, count: outcome.opened }) }); return; }
    if (outcome.kind === "signedOut") { setYears({ kind: "signedOut" }); return; }
    if (outcome.kind === "conflict") { setResult({ tone: "alert", text: t.conflict }); setStep(2); retry(); return; }
    setResult({ tone: "alert", text: outcome.kind === "forbidden" ? t.forbidden : outcome.kind === "invalid" ? t.invalid : t.failed });
  };

  if (years.kind === "loading") return <Card title={t.title} level={2}><p role="status">{t.loading}</p></Card>;
  if (years.kind !== "ok") return <Card title={t.title} level={2}><Problem kind={years.kind} onRetry={retry} /></Card>;

  const columns: DataTableColumn<PreviewCourse>[] = [
    {
      id: "choose", header: t.colChoose,
      cell: (c) => c.outcome !== "create" ? null : (
        <Checkbox
          label={fill(t.chooseFor, { name: nameOf(c) })} checked={chosen.has(c.sourceCourseId)}
          onChange={(e) => {
            const on = e.currentTarget.checked;
            setStepProblem(null);
            setChosen((before) => { const next = new Set(before); if (on) next.add(c.sourceCourseId); else next.delete(c.sourceCourseId); return next; });
          }}
        />
      ),
    },
    { id: "name", header: t.colName, cell: nameOf, rowHeader: true },
    { id: "ai", header: t.colAiPolicy, cell: (c) => t.aiPolicy[c.aiPolicy] },
    { id: "groups", header: t.colGroups, cell: (c) => (c.groups.length === 0 ? t.noGroups : c.groups.join(", ")) },
    { id: "action", header: t.colAction, cell: (c) => t.action[c.outcome] },
  ];
  const yearOptions = yearChoices(years.value);
  const yearOpenings = openings.kind === "ok" ? openingsOfYear(openings.value, year) : [];

  return (
    <Card title={heading} level={2}>
      {result !== null && <p role={result.tone}>{result.text}</p>}

      {step === 1 && (
        <>
          <h3>{t.yearTitle}</h3>
          {yearOptions.length === 0 ? (
            <TextField
              label={t.yearLabel} hint={t.yearTypeHint} placeholder={t.yearTypePlaceholder} value={year} error={yearProblem ?? undefined}
              onChange={(e) => { setYear(e.target.value.trim()); setYearProblem(null); }}
            />
          ) : (
            <Select
              label={t.yearLabel} placeholder={t.yearPlaceholder} value={year} error={yearProblem ?? undefined}
              options={yearOptions.map((y) => ({ value: y, label: y }))}
              onChange={(e) => { setYear(e.target.value); setYearProblem(null); }}
            />
          )}
          <Button tone="primary" onClick={toStep2}>{t.next}</Button>
        </>
      )}

      {step === 2 && (
        <>
          <h3>{fill(t.previewTitle, { year: preview.kind === "ok" ? preview.value.sourceYear : "…" })}</h3>
          {preview.kind === "loading" && <p role="status">{t.previewLoading}</p>}
          {preview.kind !== "loading" && preview.kind !== "ok" && <Problem kind={preview.kind} onRetry={retry} />}
          {preview.kind === "ok" && (courses.length === 0
            ? <p role="status">{fill(t.previewEmpty, { year: preview.value.sourceYear })}</p>
            : <DataTable caption={fill(t.previewCaption, { year: preview.value.sourceYear })} columns={columns} rows={courses} rowKey={(c) => c.sourceCourseId} empty={t.previewEmpty} />)}
          {stepProblem !== null && <p role="alert">{stepProblem}</p>}
          <Button tone="quiet" onClick={() => { setStepProblem(null); setStep(1); }}>{t.back}</Button>
          <Button tone="primary" disabled={preview.kind !== "ok"} onClick={toStep3}>{t.next}</Button>
        </>
      )}

      {step === 3 && (
        <>
          <h3>{fill(t.openingsTitle, { year })}</h3>
          {openings.kind === "loading" && <p role="status">{t.openingsLoading}</p>}
          {openings.kind !== "loading" && openings.kind !== "ok" && <Problem kind={openings.kind} onRetry={retry} />}
          {openings.kind === "ok" && truncated && <p role="status">{t.openingsTruncated}</p>}
          {openings.kind === "ok" && (yearOpenings.length === 0
            ? <p role="status">{truncated ? t.openingsNoneShown : fill(t.openingsNone, { year })}</p>
            : (
              <>
                <DataTable
                  caption={fill(t.openingsCaption, { year })} rows={yearOpenings} rowKey={(o) => o.courseId} empty={t.openingsNone}
                  columns={[
                    { id: "name", header: t.colOpening, cell: nameOf, rowHeader: true },
                    { id: "state", header: t.colState, cell: (o: Opening) => t.state[o.state] },
                  ]}
                />
                {yearOpenings.some((o) => o.state === "pending") && (
                  <p>{t.openingsPending} <a href={appHref(base, OPENINGS_PATH)}>{t.openingsLink}</a></p>
                )}
              </>
            ))}
          <Button tone="quiet" onClick={() => setStep(2)}>{t.back}</Button>
          <Button tone="primary" onClick={() => setStep(4)}>{t.next}</Button>
        </>
      )}

      {step === 4 && (
        <>
          <h3>{t.confirmTitle}</h3>
          {!done && (
            <>
              <p>{fill(t.confirmBody, { year, count: ids.length, source: preview.kind === "ok" ? preview.value.sourceYear : "" })}</p>
              <h4>{t.confirmList}</h4>
              <ul>{courses.filter((c) => ids.includes(c.sourceCourseId)).map((c) => <li key={c.sourceCourseId}>{nameOf(c)}</li>)}</ul>
              <Button tone="quiet" disabled={busy} onClick={() => setStep(3)}>{t.back}</Button>
              <Button tone="primary" busy={busy} disabled={ids.length === 0} onClick={() => void confirm()}>{busy ? t.working : t.confirm}</Button>
            </>
          )}
        </>
      )}
    </Card>
  );
}
