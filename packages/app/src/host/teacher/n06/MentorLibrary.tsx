"use client";

import { useEffect, useState } from "react";
import { pagePerson } from "@/client/page-person";
import { PRESET_TEMPLATES } from "@/components/editor/work-head/work-local";
import { appHref } from "@/components/shell/nav";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { BANK_PATH } from "../comment-bank-page/model";
import { commentBankMessages as text } from "../comment-bank/messages.hr";
import { BANK_LABEL_MAX, BANK_TEXT_MAX, normalizeBankInput, saveBankEntry, saveEntryMessage, searchBank, type BankEntry } from "../comment-bank/model";
import { commentBankPort } from "../comment-bank/port";
import { appendNote, readNotes, type PrivateNote } from "../n05/review";
import { ReviewDialog } from "./ReviewDialogs";
import { Icon } from "./StudioIcons";
import s from "./review-dialogs.module.css";
import styles from "./mentor-library.module.css";

type Props = {
  documentId: string;
  open: "notes" | "templates" | null;
  onClose: () => void;
  onInsert?: (text: string) => void;
};

// Keep unfinished text in this work only. Never copy a note to the public comment draft.
export function MentorLibrary(props: Props) {
  const { role, institutionSlug } = useHost();
  if (role !== "teacher" || !props.documentId) return null;
  const person = pagePerson();
  return <>{(["notes", "templates"] as const).map(tool =>
    <Library key={JSON.stringify([props.documentId, institutionSlug, person, tool])} {...props}
      open={props.open === tool ? tool : null} person={person} />)}</>;
}

const examples: BankEntry[] = PRESET_TEMPLATES.map(([label, body], i) => ({
  id: "example-" + i, label, title: label, body, category: null, kind: "sugg",
}));

function SavedNotes({ notes }: { notes: readonly PrivateNote[] }) {
  const region = useRegion("hr");
  return notes.map(item => <div key={item.id} className={styles.card}>
    <b><time dateTime={item.createdAt}>{region.dateTime(item.createdAt)}</time></b><p>{item.text}</p>
  </div>);
}

function Library({ documentId, open, onClose, onInsert, person }: Props & { person: string | null }) {
  const { base } = useHost();
  const [notes, setNotes] = useState<readonly PrivateNote[] | null>();
  const [templates, setTemplates] = useState<readonly BankEntry[] | null>();
  const [note, setNote] = useState("");
  const [label, setLabel] = useState("");
  const [body, setBody] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [uncertain, setUncertain] = useState<Props["open"]>(null);

  useEffect(() => {
    let active = true;
    const here = () => active && pagePerson() === person;
    if (busy || (open && (notes !== undefined || templates !== undefined))) return;
    if (!open) { setNotes(undefined); setTemplates(undefined); setQuery(""); setStatus(""); return; }

    if (open === "notes") {
      void readNotes(documentId).then(list => { if (here()) setNotes(list); });
    } else if (open === "templates") {
      void commentBankPort.read().then(result => {
        if (here()) setTemplates(result.kind === "ready" ? result.entries : null);
      }).catch(() => { if (here()) setTemplates(null); });
    }
    return () => { active = false; };
  }, [open, person, documentId, busy, notes, templates]);

  if (!open || person !== pagePerson()) return null;
  const isNote = open === "notes";
  const list = isNote ? notes : templates;
  const disabled = busy || !list || uncertain === open || !(isNote ? note : body).trim();
  const refresh = () => { setNotes(undefined); setTemplates(undefined); setUncertain(null); };
  async function save() {
    if (disabled || person !== pagePerson()) return;
    setStatus("");
    setBusy(true);
    try {
      if (isNote) {
        const saved = await appendNote(documentId, note.trim());
        if (person !== pagePerson()) return;
        if (!saved) { setUncertain(open); return; }
        setNotes(rows => [saved, ...(rows ?? [])]);
        setNote("");
        setStatus("Bilješka je spremljena.");
      } else {
        const input = normalizeBankInput(body.trim(), "sugg", label);
        if (!input.ok) { setStatus(text.inputErrors[input.error]); return; }
        const result = await saveBankEntry(commentBankPort, input.input);
        if (person !== pagePerson()) return;
        if (result.kind === "unknown") { setUncertain(open); return; }
        if (result.kind !== "saved") { setStatus(saveEntryMessage(result)); return; }
        setTemplates(rows => [result.entry, ...(rows ?? [])]);
        setBody("");
        setLabel("");
        setQuery("");
        setStatus("Predložak je spremljen u banku komentara.");
      }
    } finally { setBusy(false); }
  }
  const rows = templates ? searchBank([...templates, ...examples], query) : [];
  return <ReviewDialog title={isNote ? "Bilješke mentora" : "Predlošci komentara"} close={onClose}>
    {list === undefined ? <p role="status">{isNote ? "Učitavanje bilješki…" : text.bankLoading}</p>
      : list === null ? <>
        <p role="alert">{isNote ? "Bilješke nisu dostupne." : text.bankUnavailable}</p>
        <footer><button type="button" onClick={refresh}>{text.retry}</button></footer>
      </> : <>
        {isNote ? <label className={s.searchLabel}>Vidljivo samo vama
          <textarea rows={4} maxLength={2000} disabled={busy} value={note}
            onChange={event => { setStatus(""); setNote(event.target.value); }} />
        </label> : <>
          {templates?.length ? <label className={s.searchLabel}>Pretraži predloške
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
          </label> : null}
          {rows.length === 0 && <p role="status">Nema pronađenih predložaka.</p>}
          {rows.map(entry => <div key={entry.id} className={styles.card}>
            <b>{entry.label || entry.title}</b><p>{entry.body}</p>
            {onInsert && <button className={s.follow} type="button" disabled={busy} onClick={() => {
              if (pagePerson() !== person) return;
              onInsert(entry.body);
              onClose();
            }}>{text.insert}</button>}
          </div>)}
          <label>Naziv<input maxLength={BANK_LABEL_MAX} value={label} disabled={busy}
            onChange={event => { setStatus(""); setLabel(event.target.value); }} /></label>
          <label>Tekst predloška<textarea rows={3} maxLength={BANK_TEXT_MAX} value={body} disabled={busy}
            onChange={event => { setStatus(""); setBody(event.target.value); }} /></label>
        </>}
        {status && <p className={s.hint} role="status">{status}</p>}
        {uncertain === open && <p role="alert">Spremanje nije potvrđeno. Provjerite popis prije novog pokušaja.</p>}
        <footer>
          <button type="button" onClick={onClose}>Gotovo</button>
          {uncertain === open ? <button type="button" onClick={refresh}>Osvježi popis</button>
            : <button type="button" className={s.primary} disabled={disabled} onClick={() => void save()}>
              <Icon name="check" />{busy ? "Spremanje…" : "Spremi"}
            </button>}
        </footer>
        {isNote ? notes?.length ? <SavedNotes notes={notes} /> : null : <div className={s.historyActions}>
          <a target="_blank" rel="noopener noreferrer" href={appHref(base, BANK_PATH)}>Uredi banku komentara u novoj kartici</a>
        </div>}
      </>}
  </ReviewDialog>;
}
