"use client";

import { Button, CalmGroup, CalmRow, CalmRows, PageFrame } from "@ductura/ui";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { createApi } from "../../../../../../src/client/api";

import { useHost } from "../../context";
import rowStyles from "../../setting-rows/setting-rows.module.css";
import { RowAction } from "../RowAction";
import {
  STRICTNESS, THRESHOLD_KINDS, deleteThreshold, offeredKinds, parsePercent, putThreshold, readThresholds,
  type OriginThreshold, type ThresholdCall, type ThresholdKind, type ThresholdWrite,
} from "./contract";
import { thresholdMessages as t } from "./messages.hr";
import styles from "./origin-thresholds.module.css";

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

type RowProps = {
  origin: ThresholdKind; row: OriginThreshold | undefined; draft: Draft; problems: FieldErrors | undefined; hintId: string; busy: boolean;
  onEdit: (field: keyof Draft, value: string) => void; onRemove: () => void;
};

/** One kind as one line of the list: its name, the stored threshold beneath, the two controls on the right. */
function ThresholdRow({ origin, row, draft, problems, hintId, busy, onEdit, onRemove }: RowProps) {
  const id = useId();
  const name = t.kinds[origin];
  const field = (key: keyof Draft, label: string) => ({
    "aria-label": t.fieldFor(label, name),
    "aria-describedby": problems?.[key] ? `${hintId} ${id}-${key}` : hintId,
    "aria-invalid": problems?.[key] ? true as const : undefined,
  });
  return (
    <CalmRow
      className={`${rowStyles.setting} ${styles.threshold}`}
      marks={{ "data-origin": origin }}
      title={<span className={rowStyles.name}>{name}</span>}
      meta={row === undefined ? t.none : t.shown(row.thresholdPercent, row.strictness)}
      actions={
        <div className={styles.controls}>
          {row !== undefined && <RowAction disabled={busy} aria-label={t.removeFor(name)} onClick={onRemove}>{t.remove}</RowAction>}
          <span className={styles.pair}>
            <span className={`${rowStyles.control} ${styles.number}`}>
              <input {...field("percent", t.percent)} type="text" inputMode="numeric" autoComplete="off" value={draft.percent} readOnly={busy}
                onChange={(event) => onEdit("percent", event.currentTarget.value)} />
            </span>
            <span aria-hidden="true">%</span>
            <span className={`${rowStyles.control} ${styles.kind}`} data-wide>
              <select {...field("strictness", t.strictnessLabel)} value={draft.strictness} disabled={busy}
                onChange={(event) => onEdit("strictness", event.currentTarget.value)}>
                {/* A stored threshold always has a strictness; a kind without one may go back to empty. */}
                <option value="" disabled={row !== undefined}>{t.strictnessPick}</option>
                {STRICTNESS.map((value) => <option key={value} value={value}>{t.strictness[value]}</option>)}
              </select>
            </span>
          </span>
        </div>
      }
      details={problems !== undefined && Object.keys(problems).length > 0 ? (
        <div className={rowStyles.line}>
          {problems.percent && <p id={`${id}-percent`} className="err">{problems.percent}</p>}
          {problems.strictness && <p id={`${id}-strictness`} className="err">{problems.strictness}</p>}
        </div>
      ) : undefined}
    />
  );
}

/** One form for every offered kind: one "Spremi", shown once something differs, writes every changed kind; one message answers. */
function ThresholdsForm({ rows, stale, call, refresh }: FormProps) {
  const [drafts, setDrafts] = useState<Record<ThresholdKind, Draft>>(() => initialDrafts(rows));
  const form = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLParagraphElement>(null);
  const hintId = useId();
  const [errors, setErrors] = useState<Partial<Record<ThresholdKind, FieldErrors>>>({});
  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);
  const edit = (origin: ThresholdKind, field: keyof Draft, value: string) => {
    setNote("");
    setFailed(undefined);
    setDrafts(current => ({ ...current, [origin]: { ...current[origin], [field]: value } }));
  };
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | undefined>();
  const [note, setNote] = useState("");
  // The pressed button leaves with the change it saved or removed: the focus goes to the answer, not to the page's start.
  useEffect(() => {
    if (note !== "" && !busy && document.activeElement === document.body) answer.current?.focus();
  }, [note, busy]);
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
  const isChanged = (origin: ThresholdKind) => {
    const now = drafts[origin];
    const was = draftOf(rowOf(origin));
    return now.percent !== was.percent || now.strictness !== was.strictness;
  };
  const changed = () => THRESHOLD_KINDS.filter(isChanged);

  const finish = async (out: Failure | undefined, done: string, written = 0) => {
    if (out === undefined) setNote(done);
    else setFailed(out);
    // Something was saved, also before a refusal ended the run, or the outcome is not known: the page reads it again.
    if (out === undefined || out === "unconfirmed" || written > 0) await refresh();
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
    setBusy(true);
    // The API takes one kind at a time: the changed ones go in order, and the first refusal ends the run.
    let refusal: Failure | undefined;
    let written = 0;
    for (const origin of todo) {
      const out = await putThreshold(call(), origin, drafts[origin].percent, drafts[origin].strictness);
      if (out.kind !== "saved") { refusal = out.kind; break; }
      written += 1;
    }
    await finish(refusal, t.saved(todo.length), written);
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
    <div ref={form} aria-busy={busy}>
      {stale && (
        <>
          <p className="note" role="status">{t.stale}</p>
          <Button tone="secondary" size="small" onClick={() => void reload()}>{t.reload}</Button>
        </>
      )}
      <CalmGroup heading={t.listTitle} headingLevel={2} foldable={false}>
        <p className="note" id={hintId}>{t.hint}</p>
        <CalmRows dense label={t.listTitle}>
          {offeredKinds(rows).map((origin) => (
            <ThresholdRow key={origin} origin={origin} row={rowOf(origin)} draft={drafts[origin]} hintId={hintId} busy={busy}
              problems={errors[origin] && isChanged(origin) ? checkDraft(drafts[origin]) : undefined}
              onEdit={(field, value) => edit(origin, field, value)} onRemove={() => void remove(origin)} />
          ))}
        </CalmRows>
      </CalmGroup>
      <div className={styles.end} data-flush="">
        {failed !== undefined && <p role="alert" className="err">{t.writeErrors[failed]}</p>}
        <p role="status" ref={answer} tabIndex={-1}>{note}</p>
        {failed === "unconfirmed" && <Button type="button" tone="secondary" size="small" busy={busy} onClick={() => void reload()}>{t.reload}</Button>}
        {changed().length > 0 && <Button type="button" size="small" busy={busy} onClick={() => void saveAll()}>{t.save}</Button>}
      </div>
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

  if (state.kind === "loading") return <p className="note" role="status">{t.loading}</p>;
  if (state.kind === "error") {
    return (
      <>
        <p className="note" role="alert">{state.message}</p>
        <Button tone="secondary" size="small" onClick={load}>{t.retry}</Button>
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
 * No cards: the kinds are rows of one list, as on the teacher's pages.
 */
export default function OriginThresholdsPage({ call = serverCall }: { call?: () => ThresholdCall }) {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label} lede={role === "admin" ? t.lead : undefined}>
        <div className={rowStyles.dense}>
          <p className="note">{role === "admin" ? t.notice : t.denied}</p>
          {role === "admin" && <AdminForm call={call} />}
        </div>
      </PageFrame>
    </section>
  );
}
