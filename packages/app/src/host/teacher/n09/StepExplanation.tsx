import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { replayStepReferences, type ReplayPlayer, type ReplayStepReference } from "@/client/replay-record/replay-player";
import { stepInput, stepNotes, stepTrail, type StepNote } from "@/client/step-explanations";
import { sessionDate } from "./model";
import { stepExplanationHr as t } from "./step-explanation.messages.hr";
import css from "./StepExplanation.module.css";

type Access = { documentId: string; own: boolean; current: () => boolean };
export const StepAccess = createContext<Access | null>(null);
type Read = Awaited<ReturnType<typeof stepNotes.list>>;
type Status = "saved" | "conflict" | "failed" | "invalid";
type Draft = { base: string | null; text: string; status?: Status };
type Store = {
  refAt: (step: number) => ReplayStepReference | null;
  read: Read | null;
  reload: () => void;
  writable: boolean;
  saving: boolean;
  drafts: ReadonlyMap<number, Draft>;
  edit: (step: number, draft?: Draft) => void;
  save: (step: number, ref: ReplayStepReference, text: string) => void;
};
const Notes = createContext<Store | null>(null);

type Props = { record: ReplayPlayer; stepOf: (step: number) => number; pinned: boolean; children: ReactNode };
export function StepNotes(props: Props) {
  const access = useContext(StepAccess);
  return access ? <Loaded key={access.documentId} {...props} {...access} /> : props.children;
}

// Scope drafts to the opened record. A shown step may include a subsequent identifier assignment.
function Loaded({ documentId, current, own, pinned, record, stepOf, children }: Access & Props) {
  const refs = useMemo(() => replayStepReferences(record), [record]);
  const [read, setRead] = useState<Read | null>(null);
  const [drafts, setDrafts] = useState(new Map<number, Draft>());
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const live = useRef(false);
  const serial = useRef(0);
  const reload = useCallback(async () => {
    if (!current() || !refs) return;
    const generation = ++serial.current;
    const result = await stepNotes.list(documentId);
    if (generation !== serial.current || !live.current || !current()) return;
    setRead(result);
    return result;
  }, [current, documentId, refs]);
  useEffect(() => {
    live.current = true;
    void reload();
    return () => { live.current = false; serial.current++; };
  }, [reload]);
  function edit(step: number, draft?: Draft) {
    setDrafts(previous => {
      const next = new Map(previous);
      if (draft) next.set(step, draft);
      else next.delete(step);
      return next;
    });
  }
  const writable = own && !pinned;
  async function save(step: number, ref: ReplayStepReference, text: string) {
    if (!writable || busy.current || !current() || read?.kind !== "ok") return;
    const input = stepInput(read.rows, ref, text);
    const base = drafts.get(step)?.base;
    if (base === undefined) return;
    if (!input) return edit(step, { base, text, status: "invalid" });
    if (input.supersedes !== base) return edit(step, { base: input.supersedes, text, status: "conflict" });
    busy.current = true;
    setSaving(true);
    const result = await stepNotes.send(documentId, input);
    if (!live.current || !current()) return;
    if (result.kind === "forbidden" || result.kind === "signedOut") {
      setRead({ kind: result.kind });
      setDrafts(new Map());
    } else {
      const status = result.kind === "ok" ? "saved" : result.kind === "changed" ? "conflict" : result.kind === "invalid" ? "invalid" : "failed";
      const fresh = status !== "invalid" ? await reload() : undefined;
      if (!live.current || !current()) return;
      const nextBase = status === "conflict" && fresh?.kind === "ok"
        ? stepTrail(fresh.rows, ref)?.head.id ?? base : base;
      edit(step, { base: nextBase, text: status === "saved" ? "" : text, status });
    }
    busy.current = false;
    setSaving(false);
  }
  return <Notes.Provider value={{ read, reload, drafts, edit, save, saving, writable,
    refAt: step => refs?.at(stepOf(step)) ?? null }}>{children}</Notes.Provider>;
}

function Statement({ row }: { row: StepNote }) {
  return <div><small>{sessionDate(row.at)}{row.context !== "other" && " — " + t.context[row.context]}</small>
    {row.text && <p>{row.text}</p>}</div>;
}

export function StepExplanation({ step }: { step: number }) {
  const store = useContext(Notes);
  const ref = store?.refAt(step);
  if (!store || !ref) return null;
  const { read, writable, saving, drafts, edit, save, reload } = store;
  if (!read) return <p role="status">{t.loading}</p>;
  if (read.kind !== "ok") return <p role="status">{read.kind === "signedOut" ? t.ended : read.kind === "forbidden" ? t.denied : t.unavailable}
    {read.kind === "unavailable" && <button type="button" onClick={reload}>{t.refresh}</button>}</p>;
  const trail = stepTrail(read.rows, ref);
  if (!trail && !writable) return null;
  const draft = drafts.get(step);
  const editing = draft && draft.status !== "saved";
  return <section className={css.note} aria-label={t.title(step)} data-step-explanation="">
    {trail && <>
      <strong>{t.title(step)}</strong>
      <small>{t.when}</small>
      <Statement row={trail.head} />
      {trail.earlier.length > 0 && <details key={step}><summary>{t.earlier}</summary>
        {trail.earlier.map(row => <Statement key={row.id} row={row} />)}</details>}
    </>}
    {writable && (editing ? <>
      <small>{t.notice}</small>
      <label>{t.field}<textarea rows={3} value={draft.text} disabled={saving}
        onChange={event => edit(step, { base: draft.base, text: event.target.value })} /></label>
      <button type="button" disabled={saving || !draft.text.trim()} onClick={() => save(step, ref, draft.text)}>{t.save}</button>
      <button type="button" disabled={saving} onClick={() => edit(step)}>{t.cancel}</button>
    </> : <button type="button" disabled={saving} onClick={() => edit(step, { base: trail?.head.id ?? null, text: trail?.head.text ?? "" })}>
      {trail ? t.change : t.title(step)}
    </button>)}
    {draft?.status && !saving && <p role="status">{t[draft.status]}</p>}
  </section>;
}
