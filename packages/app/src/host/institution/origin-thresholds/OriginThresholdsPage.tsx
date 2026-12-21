"use client";

import { ActionRow, Button, Card, FieldGrid, Notice, PageFrame, Select, SummaryList, TextField } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { createApi } from "../../../../../../src/client/api";

import { useHost } from "../../context";
import fields from "../../shared/form/form-fields.module.css";
import {
  STRICTNESS, THRESHOLD_KINDS, deleteThreshold, offeredKinds, parsePercent, putThreshold, readThresholds,
  type OriginThreshold, type ThresholdCall, type ThresholdKind, type ThresholdWrite,
} from "./contract";
import { thresholdMessages as t } from "./messages.hr";

type Draft = { readonly percent: string; readonly strictness: string };
type FieldErrors = { readonly percent?: string; readonly strictness?: string };
type Loaded =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "ready"; readonly rows: readonly OriginThreshold[]; readonly stale: boolean };

/** What the form checks before anything is sent (an invalid percent is never sent). */
export function checkDraft(draft: Draft): FieldErrors {
  return {
    ...(parsePercent(draft.percent) === null ? { percent: t.percentInvalid } : {}),
    ...((STRICTNESS as readonly string[]).includes(draft.strictness) ? {} : { strictness: t.strictnessMissing }),
  };
}

const draftOf = (row: OriginThreshold | undefined): Draft =>
  row === undefined ? { percent: "", strictness: "" } : { percent: String(row.thresholdPercent), strictness: row.strictness };

type Failure = Exclude<ThresholdWrite["kind"], "saved">;
type FormProps = { rows: readonly OriginThreshold[]; stale: boolean; call: () => ThresholdCall; refresh: () => Promise<boolean> };

const storedOf = (row: OriginThreshold | undefined) => (row === undefined ? "" : `${row.thresholdPercent}|${row.strictness}`);
const initialDrafts = (rows: readonly OriginThreshold[]) =>
  Object.fromEntries(THRESHOLD_KINDS.map((origin) => [origin, draftOf(rows.find((row) => row.origin === origin))])) as Record<ThresholdKind, Draft>;

/** One form for every offered kind: one "Spremi" at the bottom writes every changed kind, one message answers. */
function ThresholdsForm({ rows, stale, call, refresh }: FormProps) {
  const [drafts, setDrafts] = useState<Record<ThresholdKind, Draft>>(() => initialDrafts(rows));
  const form = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Partial<Record<ThresholdKind, FieldErrors>>>({});
  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);
  const edit = (origin: ThresholdKind, field: keyof Draft, value: string) => {
    setNote("");
    setDrafts(current => ({ ...current, [origin]: { ...current[origin], [field]: value } }));
  };
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | undefined>();
  const [note, setNote] = useState("");
  // A re-read gives every row a new object: only a change of a kind's stored values replaces its draft,
  // so what the administrator typed, unsaved, in the other kinds stays.
  const stored = THRESHOLD_KINDS.map((origin) => storedOf(rows.find((row) => row.origin === origin))).join("#");
  const seen = useRef(stored);
  useEffect(() => {
    if (seen.current === stored) return;
    const before = seen.current.split("#");
    const now = stored.split("#");
    seen.current = stored;
    setDrafts((current) => {
      const next = { ...current };
      THRESHOLD_KINDS.forEach((origin, i) => {
        if (before[i] !== now[i]) next[origin] = draftOf(rows.find((row) => row.origin === origin));
      });
      return next;
    });
  }, [stored]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowOf = (origin: ThresholdKind) => rows.find((row) => row.origin === origin);
  const changed = () => THRESHOLD_KINDS.filter((origin) => {
    const now = drafts[origin];
    const was = draftOf(rowOf(origin));
    return now.percent !== was.percent || now.strictness !== was.strictness;
  });

  const finish = async (out: Failure | undefined, done: string) => {
    if (out === undefined) setNote(done);
    else setFailed(out);
    // After a write the server's answer was saved, or is not known: either way the page reads it again.
    if (out === undefined || out === "unconfirmed") await refresh();
  };
  const saveAll = async () => {
    const todo = changed();
    const found: Partial<Record<ThresholdKind, FieldErrors>> = {};
    for (const origin of todo) {
      const problems = checkDraft(drafts[origin]);
      if (Object.keys(problems).length > 0) found[origin] = problems;
    }
    setErrors(found);
    setFailed(undefined);
    setNote("");
    if (Object.keys(found).length > 0) return;
    if (todo.length === 0) { setNote(t.noChange); return; }
    setBusy(true);
    // The API takes one kind at a time: the changed ones go in order, and the first refusal ends the run.
    let refusal: Failure | undefined;
    for (const origin of todo) {
      const out = await putThreshold(call(), origin, drafts[origin].percent, drafts[origin].strictness);
      if (out.kind !== "saved") { refusal = out.kind; break; }
    }
    await finish(refusal, t.saved(todo.length));
    setBusy(false);
  };
  const remove = async (origin: ThresholdKind) => {
    setBusy(true);
    setFailed(undefined);
    setNote("");
    const out = await deleteThreshold(call(), origin);
    await finish(out.kind === "saved" ? undefined : out.kind, t.removed);
    setBusy(false);
  };
  const reload = async () => {
    setBusy(true);
    if (await refresh()) setFailed(undefined);
    setBusy(false);
  };

  return (
    <div ref={form} className={fields.fields} aria-busy={busy}>
      {stale && (
        <>
          <Notice tone="warn">{t.stale}</Notice>
          <ActionRow><Button tone="secondary" onClick={() => void reload()}>{t.reload}</Button></ActionRow>
        </>
      )}
      {offeredKinds(rows).map((origin) => {
        const row = rowOf(origin);
        const name = t.kinds[origin];
        const draft = drafts[origin];
        const original = draftOf(row);
        const problems = errors[origin] && (original.percent !== draft.percent || original.strictness !== draft.strictness)
          ? checkDraft(draft) : undefined;
        return (
          <Card key={origin} level={2} title={name}>
            <div className={fields.fields}>
              <SummaryList rows={[{ id: "current", label: t.current, value: row === undefined ? t.none : t.shown(row.thresholdPercent, row.strictness) }]} />
              <FieldGrid>
                <TextField label={t.percent} hint={t.percentHint} error={problems?.percent} inputMode="numeric" busy={busy}
                  value={draft.percent} onChange={(event) => edit(origin, "percent", event.target.value)} />
                <Select label={t.strictnessLabel} placeholder={t.strictnessPick} hint={t.strictnessHint} error={problems?.strictness} busy={busy}
                  options={STRICTNESS.map((value) => ({ value, label: t.strictness[value] }))}
                  value={draft.strictness} onChange={(event) => edit(origin, "strictness", event.target.value)} />
              </FieldGrid>
              {row !== undefined && (
                <div className={fields.actions}>
                  <Button type="button" tone="secondary" busy={busy} aria-label={t.removeFor(name)} onClick={() => void remove(origin)}>{t.remove}</Button>
                </div>
              )}
            </div>
          </Card>
        );
      })}
      <div className={fields.actions}>
        <Button type="button" busy={busy} onClick={() => void saveAll()}>{t.save}</Button>
        {failed === "unconfirmed" && <Button type="button" tone="secondary" busy={busy} onClick={() => void reload()}>{t.reload}</Button>}
      </div>
      {failed !== undefined && <p role="alert" className={fields.message}>{t.writeErrors[failed]}</p>}
      <p role="status" className={fields.message}>{note}</p>
    </div>
  );
}

function AdminForm({ call }: { call: () => ThresholdCall }) {
  const [state, setState] = useState<Loaded>({ kind: "loading" });
  const load = useCallback(() => {
    setState({ kind: "loading" });
    void readThresholds(call()).then((out) =>
      setState(out.kind === "ready" ? { kind: "ready", rows: out.thresholds, stale: false } : { kind: "error", message: t.readErrors[out.kind] }));
  }, [call]);
  useEffect(load, [load]);
  // A re-read after a write keeps the form (and what is typed in it); if it fails, the page says the view may be old.
  const refresh = useCallback(async () => {
    const out = await readThresholds(call());
    setState((now) => out.kind === "ready" ? { kind: "ready", rows: out.thresholds, stale: false }
      : now.kind === "ready" ? { ...now, stale: true } : now);
    return out.kind === "ready";
  }, [call]);

  if (state.kind === "loading") return <Card level={2} title={t.title} busy />;
  if (state.kind === "error") {
    // Card shows only its error text, so the retry sits beside it.
    return (
      <>
        <Card level={2} title={t.title} error={state.message} />
        <ActionRow><Button tone="secondary" onClick={load}>{t.retry}</Button></ActionRow>
      </>
    );
  }
  return <ThresholdsForm rows={state.rows} stale={state.stale} call={call} refresh={refresh} />;
}
const serverCall = (): ThresholdCall => createApi();

/**
 * /ustanova/pragovi (PIL-P1-PRAGOVI-ADMIN; P-1 rule 12): the institution administrator writes or removes
 * the threshold of each origin kind. There are no defaults. Anyone else gets a calm refusal and nothing is
 * read; the server refuses them too (403, shown as the same text). Calls go only through src/client.
 */
export default function OriginThresholdsPage({ call = serverCall }: { call?: () => ThresholdCall }) {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label} lede={role === "admin" ? t.lead : undefined}>
        {role === "admin"
          ? (
            <>
              <Notice>{t.notice}</Notice>
              <AdminForm call={call} />
            </>
          )
          : <Notice>{t.denied}</Notice>}
      </PageFrame>
    </section>
  );
}
