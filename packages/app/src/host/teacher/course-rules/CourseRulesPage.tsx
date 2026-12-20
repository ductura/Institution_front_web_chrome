"use client";

import { Button, Card, Select, TextArea, TextField } from "@ductura/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { signInHref } from "@/client/api";
import { appHref } from "@/components/shell/nav";
import { useRegion } from "../../settings/region/use-region";
import { useHost } from "../../context";
import fields from "../../shared/form/form-fields.module.css";
import { PageHead, TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import { courseRulesPort, type CourseRulesPort, type RulesRead, type RulesSave } from "./client";
import { courseRulesMessages as t } from "./messages.hr";
import {
  bodyOf, courseRulesPath, draftOf, emptyBand, emptyElement, GRADES, isEmptyBody, MAX_BANDS, MAX_ELEMENTS, validate,
  type Errors, type PassingRules, type RulesDraft, type Unit,
} from "./model";

type Loaded = Extract<RulesRead, { kind: "ready" }>;
type Shown = Exclude<RulesRead, { kind: "signedOut" | "unavailable" }>;

export default function CourseRulesPage({ courseId, port = courseRulesPort }: { courseId: string; port?: CourseRulesPort }) {
  const { base } = useHost();
  const [read, setRead] = useState<RulesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setRead(null);
    void port.read(courseId).catch((): RulesRead => ({ kind: "unavailable" })).then((result) => {
      if (current) setRead(result);
    });
    return () => { current = false; };
  }, [courseId, port, attempt]);
  const href = (path: string) => appHref(base, path);
  if (read?.kind === "signedOut") return <>
    <PageHead title={t.title} lead={t.lead} />
    <p role="status">{t.request.signedOut} <a href={signInHref(href(courseRulesPath(courseId)))}>{t.signIn}</a></p>
  </>;
  const teacherRead: TeacherRead<Shown> | null =
    read === null ? null : read.kind === "unavailable" ? { kind: "unavailable" } : { kind: "ready", value: read };
  return <TeacherPage title={t.title} lead={t.lead} loading={t.loading} read={teacherRead}
    retry={() => setAttempt((n) => n + 1)} unavailable={t.unavailable} retryLabel={t.retryRead}
    ready={(loaded) => <>
      {loaded.kind === "forbidden" ? <p role="alert">{t.request.forbidden}</p>
        : loaded.kind === "missing" ? <p role="alert">{t.request.missing}</p>
        : <RulesForm courseId={courseId} loaded={loaded} port={port} showSignedOut={() => setRead({ kind: "signedOut" })} />}
      <p><a href={href("/nastavnik/moji-kolegiji")}>{t.back}</a></p>
    </>} />;
}

const unitOptions = [{ value: "points", label: t.unit.points }, { value: "percent", label: t.unit.percent }];

function RulesForm({ courseId, loaded, port, showSignedOut }: {
  courseId: string; loaded: Loaded; port: CourseRulesPort; showSignedOut: () => void;
}) {
  const region = useRegion("hr");
  const [rules, setRules] = useState<PassingRules | null>(loaded.rules);
  const [draft, setDraft] = useState<RulesDraft>(() => draftOf(loaded.rules));
  const [errors, setErrors] = useState<Errors>({});
  const [outcome, setOutcome] = useState<RulesSave | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const edit = (change: (next: RulesDraft) => void) => {
    setDraft((previous) => {
      const next: RulesDraft = {
        ...previous, elements: previous.elements.map((e) => ({ ...e })), scale: previous.scale.map((b) => ({ ...b })),
      };
      change(next);
      return next;
    });
    setOutcome(null);
    setErrors({});
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const found = validate(draft);
    setErrors(found);
    setOutcome(null);
    if (Object.keys(found).length > 0) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await port.save(courseId, bodyOf(draft)).catch((): RulesSave => ({ kind: "unconfirmed" }));
      if (!mounted.current) return;
      if (result.kind === "signedOut") { showSignedOut(); return; }
      if (result.kind === "saved") {
        setRules(result.rules);
        setDraft(draftOf(result.rules));
      }
      setOutcome(result);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const err = (key: string) => (errors[key] === undefined ? undefined : t.errors[errors[key]!]);
  const unitUsed = (unit: "" | Unit) => unit;
  const takenGrades = new Set(draft.scale.map((b) => b.grade));
  const emptyAfterSave = outcome?.kind === "saved" && isEmptyBody(bodyOf(draftOf(outcome.rules)));
  const failed = outcome !== null && outcome.kind !== "saved";
  return <form onSubmit={submit} noValidate className={fields.fields}>
    {rules === null ? <p role="status" className={fields.message}>{t.noRules}</p>
      : rules.enteredByRole !== null && <p className={fields.message}>{t.enteredBy(rules.enteredByRole, rules.enteredAt === null ? null : region.dateTime(rules.enteredAt))}</p>}

    <Card level={2} title={t.elements.heading}><fieldset disabled={busy} className={`${fields.group} ${fields.fields}`}>
      <legend>{t.elements.heading}</legend>
      <p>{t.elements.hint}</p>
      {draft.elements.length === 0 && <p role="status">{t.elements.empty}</p>}
      {draft.elements.map((e, i) => {
        const n = i + 1;
        const at = (field: string) => err("elements." + i + "." + field);
        return <fieldset key={e.key} className={`${fields.subgroup} ${fields.fields}`}>
          <legend>{t.elements.legend(n)}</legend>
          <TextField label={t.elements.name(n)} value={e.name} error={at("name")}
            onChange={(ev) => edit((d) => { d.elements[i]!.name = ev.target.value; })} />
          <TextField label={t.elements.points(n)} inputMode="decimal" value={e.points} error={at("points")}
            onChange={(ev) => edit((d) => { d.elements[i]!.points = ev.target.value; })} />
          <TextField label={t.elements.share(n)} inputMode="decimal" value={e.share} error={at("share")}
            onChange={(ev) => edit((d) => { d.elements[i]!.share = ev.target.value; })} />
          <TextField label={t.elements.threshold(n)} inputMode="decimal" value={e.threshold} error={at("threshold")}
            onChange={(ev) => edit((d) => { d.elements[i]!.threshold = ev.target.value; })} />
          <Select label={t.elements.unit(n)} placeholder={t.unit.placeholder} options={unitOptions} value={unitUsed(e.unit)} error={at("unit")}
            onChange={(ev) => edit((d) => { d.elements[i]!.unit = ev.target.value as "" | Unit; })} />
          <TextField label={t.elements.week(n)} inputMode="numeric" value={e.week} error={at("week")}
            onChange={(ev) => edit((d) => { d.elements[i]!.week = ev.target.value; })} />
          <TextField type="date" label={t.elements.date(n)} value={e.date} error={at("date")}
            onChange={(ev) => edit((d) => { d.elements[i]!.date = ev.target.value; })} />
          <div className={fields.actions}>
            <Button type="button" tone="secondary" size="small" aria-label={t.elements.remove(n)}
              onClick={() => edit((d) => { d.elements.splice(i, 1); })}>{t.elements.remove(n)}</Button>
          </div>
        </fieldset>;
      })}
      {err("elements") && <p role="alert">{err("elements")}</p>}
      <div className={fields.actions}>
        <Button type="button" tone="secondary" disabled={draft.elements.length >= MAX_ELEMENTS}
          onClick={() => edit((d) => { d.elements.push(emptyElement()); })}>{t.elements.add}</Button>
      </div>
    </fieldset></Card>

    <Card level={2} title={t.passing.heading}><fieldset disabled={busy} className={`${fields.group} ${fields.fields}`}>
      <legend>{t.passing.heading}</legend>
      <TextField label={t.passing.threshold} inputMode="decimal" value={draft.passThreshold} error={err("passThreshold")}
        onChange={(ev) => edit((d) => { d.passThreshold = ev.target.value; })} />
      <Select label={t.passing.unit} placeholder={t.unit.placeholder} options={unitOptions} value={draft.passUnit} error={err("passUnit")}
        onChange={(ev) => edit((d) => { d.passUnit = ev.target.value as "" | Unit; })} />
    </fieldset></Card>

    <Card level={2} title={t.conditions.heading}><fieldset disabled={busy} className={`${fields.group} ${fields.fields}`}>
      <legend>{t.conditions.heading}</legend>
      <TextArea label={t.conditions.signature} hint={t.conditions.hint} value={draft.signature} error={err("signature")}
        onChange={(ev) => edit((d) => { d.signature = ev.target.value; })} />
      <TextArea label={t.conditions.exam} hint={t.conditions.hint} value={draft.exam} error={err("exam")}
        onChange={(ev) => edit((d) => { d.exam = ev.target.value; })} />
      <TextArea label={t.conditions.validity} hint={t.conditions.hint} value={draft.validity} error={err("validity")}
        onChange={(ev) => edit((d) => { d.validity = ev.target.value; })} />
    </fieldset></Card>

    <Card level={2} title={t.scale.heading}><fieldset disabled={busy} className={`${fields.group} ${fields.fields}`}>
      <legend>{t.scale.heading}</legend>
      <p>{t.scale.hint}</p>
      {draft.scale.length === 0 && <p role="status">{t.scale.empty}</p>}
      {draft.scale.map((b, i) => {
        const n = i + 1;
        return <fieldset key={b.key} className={`${fields.subgroup} ${fields.fields}`}>
          <legend>{t.scale.grade(n)}</legend>
          <Select label={t.scale.grade(n)} placeholder={t.scale.gradeChoose} value={b.grade} error={err("scale." + i + ".grade")}
            options={GRADES.filter((g) => g === b.grade || !takenGrades.has(g)).map((g) => ({ value: g, label: t.scale.grades[g] }))}
            onChange={(ev) => edit((d) => { d.scale[i]!.grade = ev.target.value as typeof b.grade; })} />
          <TextField label={t.scale.minPoints(n)} inputMode="decimal" value={b.minPoints} error={err("scale." + i + ".minPoints")}
            onChange={(ev) => edit((d) => { d.scale[i]!.minPoints = ev.target.value; })} />
          <div className={fields.actions}>
            <Button type="button" tone="secondary" size="small" aria-label={t.scale.remove(n)}
              onClick={() => edit((d) => { d.scale.splice(i, 1); })}>{t.scale.remove(n)}</Button>
          </div>
        </fieldset>;
      })}
      {err("scale") && <p role="alert">{err("scale")}</p>}
      <div className={fields.actions}>
        <Button type="button" tone="secondary" disabled={draft.scale.length >= MAX_BANDS}
          onClick={() => edit((d) => { d.scale.push(emptyBand()); })}>{t.scale.add}</Button>
      </div>
    </fieldset></Card>

    {Object.keys(errors).length > 0 && <p role="alert">{t.fixFirst}</p>}
    {failed && <p role="alert">{t.request[outcome.kind as keyof typeof t.request]}</p>}
    {outcome?.kind === "saved" && <p role="status">{emptyAfterSave ? t.savedEmpty : t.saved}</p>}
    <div className={fields.actions}>
      <Button type="submit" busy={busy} disabled={busy}>{busy ? t.saving : t.save}</Button>
    </div>
  </form>;
}
