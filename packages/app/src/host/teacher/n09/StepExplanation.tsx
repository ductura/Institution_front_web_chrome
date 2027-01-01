import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { replayStepReferences, type ReplayPlayer, type ReplayStepReference } from "@/client/replay-record/replay-player";
import { explainedSteps, isRevisionType, NO_REVISION_TYPE, REVISION_TYPES, stepInput, stepNotes, stepTrail, type StepField, type StepNote } from "@/client/step-explanations";
import { sessionDate } from "./model";
import { revisionTypeHr as revision, stepExplanationHr as t } from "./step-explanation.messages.hr";
import css from "./StepExplanation.module.css";

type Access = { documentId: string; own: boolean; closed?: boolean; current: () => boolean };
export const StepAccess = createContext<Access | null>(null);
type Read = Awaited<ReturnType<typeof stepNotes.list>>;
type Status = "saved" | "conflict" | "failed" | "invalid";
type Draft = { base: string | null; text: string; status?: Status };
type Store = {
  current: () => boolean;
  explained: ((step: number) => boolean) | null;
  refAt: (step: number) => ReplayStepReference | null;
  read: Read | null;
  reload: () => void;
  writable: boolean;
  saving: boolean;
  drafts: ReadonlyMap<string, Draft>;
  edit: (key: string, draft?: Draft) => void;
  save: (field: StepField, ref: ReplayStepReference, text: string) => void;
};
const Notes = createContext<Store | null>(null);

export function useSavedExplanations() {
  const store = useContext(Notes);
  return store?.current() ? store.explained : null;
}

type Props = { record: ReplayPlayer; stepOf: (step: number) => number; pinned: boolean; children: ReactNode };
export function StepNotes(props: Props) {
  const access = useContext(StepAccess);
  return access ? <Loaded key={access.documentId} {...props} {...access} /> : props.children;
}

const draftKey = (field: StepField, ref: ReplayStepReference) =>
  JSON.stringify([field, ref.segmentHash, ref.sequence, ref.step]);

// Scope drafts to the opened record. A shown step may include a subsequent identifier assignment.
function Loaded({ documentId, current, own, pinned, record, stepOf, children }: Access & Props) {
  const refs = useMemo(() => replayStepReferences(record), [record]);
  const [loaded, setLoaded] = useState<{ current: Access["current"]; result: Read } | null>(null);
  const read = loaded?.current === current ? loaded.result : null;
  const [drafts, setDrafts] = useState(new Map<string, Draft>());
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const live = useRef(false);
  const serial = useRef(0);
  const reload = useCallback(async () => {
    if (!current() || !refs) return;
    const generation = ++serial.current;
    const result = await stepNotes.list(documentId, "withRevisionTypes");
    if (generation !== serial.current || !live.current || !current()) return;
    setLoaded({ current, result });
    return result;
  }, [current, documentId, refs]);
  useEffect(() => {
    live.current = true;
    void reload();
    return () => { live.current = false; serial.current++; };
  }, [reload]);
  function edit(key: string, draft?: Draft) {
    setDrafts(previous => {
      const next = new Map(previous);
      if (draft) next.set(key, draft);
      else next.delete(key);
      return next;
    });
  }
  const writable = own && !pinned;
  async function save(field: StepField, ref: ReplayStepReference, text: string) {
    if (!writable || busy.current || !current() || read?.kind !== "ok") return;
    const key = draftKey(field, ref);
    const input = stepInput(read.rows, ref, text, field);
    const base = drafts.get(key)?.base;
    if (base === undefined) return;
    if (!input) return edit(key, { base, text, status: "invalid" });
    if (input.supersedes !== base) return edit(key, { base: input.supersedes, text, status: "conflict" });
    busy.current = true;
    setSaving(true);
    const result = await stepNotes.send(documentId, input);
    if (!live.current || !current()) return;
    if (result.kind === "forbidden" || result.kind === "signedOut") {
      setLoaded({ current, result: { kind: result.kind } });
      setDrafts(new Map());
    } else {
      const status = result.kind === "ok" ? "saved" : result.kind === "changed" ? "conflict" : result.kind === "invalid" ? "invalid" : "failed";
      const fresh = status !== "invalid" ? await reload() : undefined;
      if (!live.current || !current()) return;
      const nextBase = status === "conflict" && fresh?.kind === "ok"
        ? stepTrail(fresh.rows, ref, field)?.head.id ?? base : base;
      edit(key, { base: nextBase, text: status === "saved" ? "" : text, status });
    }
    busy.current = false;
    setSaving(false);
  }
  const explained = useMemo(() => {
    if (!refs || read?.kind !== "ok") return null;
    const present = explainedSteps(read.rows);
    return (step: number) => {
      const first = refs.at(stepOf(step));
      return first !== null && present(first);
    };
  }, [refs, read, stepOf]);
  return <Notes.Provider value={{ current, explained, read, reload, drafts, edit, save, saving, writable,
    refAt: step => refs?.at(stepOf(step)) ?? null }}>{children}</Notes.Provider>;
}

function Statement({ row, type }: { row: StepNote; type: boolean }) {
  if (type) return <div><small>{sessionDate(row.at)}</small>
    <p>{row.context === "other" && isRevisionType(row.text) ? row.text : revision.unknown}</p></div>;
  return <div><small>{sessionDate(row.at)}{row.context !== "other" && " — " + t.context[row.context]}</small>
    {row.text && <p>{row.text}</p>}</div>;
}

export function StepExplanation({ step }: { step: number }) {
  const store = useContext(Notes);
  const closed = useContext(StepAccess)?.closed;
  const ref = store?.refAt(step);
  if (!store || !ref || !store.current()) return null;
  const { read, reload } = store;
  if (!read) return <p role="status">{t.loading}</p>;
  if (read.kind !== "ok") return <p role="status">{read.kind === "signedOut" ? t.ended : read.kind === "forbidden" ? t.denied : t.unavailable}
    {read.kind === "unavailable" && <button type="button" onClick={reload}>{t.refresh}</button>}</p>;
  return <>{closed && <p className="meta">{t.closed}</p>}{(["step-note", "revision-type"] as const).map(field =>
    <Field key={field} field={field} step={step} reference={ref} store={store} rows={read.rows} />)}</>;
}

function Reading({ type, step, children }: { type: boolean; step: number; children: ReactNode }) {
  const access = useContext(StepAccess);
  const [open, setOpen] = useState(false);
  if (!access?.current()) return null;
  const words = type ? revision : t;
  return <>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open && access.current())}>
      {open ? words.hide(step) : words.show(step)}
    </button>
    {open && children}
  </>;
}

function Field({ field, step, reference, store, rows }: {
  field: StepField; step: number; reference: ReplayStepReference; store: Store; rows: readonly StepNote[];
}) {
  const { writable, saving, drafts, edit, save } = store;
  const access = useContext(StepAccess);
  const type = field === "revision-type";
  const words = type ? revision : t;
  const key = draftKey(field, reference);
  const trail = stepTrail(rows, reference, field);
  if (!trail && !writable) return null;
  const draft = drafts.get(key);
  const editing = draft && draft.status !== "saved";
  return <section className={css.note} aria-label={words.title(step)} data-step-explanation={type ? undefined : ""} data-revision-type={type ? "" : undefined}>
    {trail && access?.current() && <Reading key={JSON.stringify([step, key, trail.head.id, access.own, writable])} type={type} step={step}>
      <small>{words.when}</small>
      <Statement type={type} row={trail.head} />
      {trail.earlier.length > 0 && <details><summary>{words.earlier}</summary>
        {trail.earlier.map(row => <Statement type={type} key={row.id} row={row} />)}</details>}
    </Reading>}
    {writable && (editing ? <>
      <small>{words.notice}</small>
      {type ? <label>{revision.field}<select disabled={saving} value={draft.text}
        onChange={event => edit(key, { base: draft.base, text: event.target.value })}>
        <option value="">{revision.choose}</option>
        {REVISION_TYPES.map(label => <option key={label}>{label}</option>)}
        {trail && <option>{NO_REVISION_TYPE}</option>}
      </select></label> : <label>{t.field}<textarea rows={3} value={draft.text} disabled={saving}
        onChange={event => edit(key, { base: draft.base, text: event.target.value })} /></label>}
      <button type="button" disabled={saving || !draft.text.trim()} onClick={() => save(field, reference, draft.text)}>{words.save}</button>
      <button type="button" disabled={saving} onClick={() => edit(key)}>{words.cancel}</button>
    </> : <button type="button" disabled={saving} onClick={() => edit(key, { base: trail?.head.id ?? null, text: type ? "" : trail?.head.text ?? "" })}>
      {trail ? words.change : words.title(step)}
    </button>)}
    {draft?.status && !saving && <p role="status">{words[draft.status]}</p>}
  </section>;
}
