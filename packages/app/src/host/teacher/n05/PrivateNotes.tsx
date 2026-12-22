import { useEffect, useState } from "react";
import { appendNote, readNotes, type PrivateNote } from "./review";
import styles from "./fast.module.css";
import { useRegion } from "../../settings/region/use-region";

export function PrivateNotes({ documentId, draft, change }: {
  documentId: string; draft: string; change: (value: string) => void;
}) {
  const region = useRegion("hr");
  const [attempt, setAttempt] = useState(draft ? 1 : 0);
  const [notes, setNotes] = useState<readonly PrivateNote[] | null>();
  const [state, setState] = useState<"idle" | "saving" | "saved" | "unknown">("idle");
  useEffect(() => {
    if (!attempt) return;
    let live = true;
    setNotes(undefined);
    void readNotes(documentId).then(list => { if (live) setNotes(list); });
    return () => { live = false; };
  }, [documentId, attempt]);
  async function submit() {
    if (state === "saving" || !draft.trim() || !notes) return;
    setState("saving");
    const note = await appendNote(documentId, draft.trim());
    if (!note) { setState("unknown"); return; }
    change("");
    setNotes([note, ...notes]);
    setState("saved");
  }
  return <details className={styles.privateNotes} open={attempt > 0}
    onToggle={event => { if (event.currentTarget.open && !attempt) setAttempt(1); }}>
    <summary>Moje bilješke{draft && " (nacrt)"}</summary>
    {notes === undefined ? <p role="status">Učitavanje bilješki…</p> : notes === null ?
      <p role="alert">Bilješke nisu dostupne. <button type="button" onClick={() => setAttempt(n => n + 1)}>Pokušaj ponovno</button></p> :
      <>
        <label>Privatna bilješka uz rad
          <textarea rows={3} maxLength={2000} value={draft} disabled={state === "saving"}
            onChange={event => { change(event.target.value); setState("idle"); }} />
        </label>
        <button type="button" className="btn small" disabled={!draft.trim() || state === "saving" || state === "unknown"}
          onClick={() => void submit()}>{state === "saving" ? "Spremanje…" : "Spremi bilješku"}</button>
        {state === "saved" && <p role="status">Bilješka je spremljena.</p>}
        {state === "unknown" && <p role="alert">Spremanje nije potvrđeno. Provjerite popis prije novog pokušaja.{" "}
          <button type="button" onClick={() => { setState("idle"); setAttempt(n => n + 1); }}>Osvježi popis</button></p>}
        {notes.map(note => <p key={note.id}><time dateTime={note.createdAt}>
          {region.dateTime(note.createdAt)}
        </time>{note.text}</p>)}
      </>}
  </details>;
}
