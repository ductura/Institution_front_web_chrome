"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Checkbox, Dialog, Select, TextArea, TextField } from "@ductura/ui";
import { readExchange, writeExchange, type ExchangeCommand, type PortfolioItem } from "@/client/studio-exchange";
import styles from "./reflections.module.css";

const skills = [
  ["argument", "Argumentacija"], ["sources", "Rad s izvorima"], ["method", "Metodologija"],
  ["data", "Tumačenje podataka"], ["writing", "Akademsko pisanje"], ["defense", "Obrana"],
] as const;
const choices = skills.map(([value, label]) => ({ value, label }));
const label = (skill: string) => choices.find(s => s.value === skill)?.label ?? skill;
type Access = { documentId: string; current: () => boolean; onSessionEnd?: () => void };
type Reflection = Pick<PortfolioItem, "period" | "skill" | "text">;
type Command = ExchangeCommand & { lane: "portfolio" };
const initial = () => ({ period: new Date().toLocaleDateString("hr-HR"), skill: "argument", text: "" });
// Only a title typed or deliberately selected by the student goes into the
// readable reflection. It is not a document ID or permission to read that work.
const titlePrefix = "Drugi rad · ";
const workOf = ({ text }: Reflection) => {
  const end = text.indexOf("\n\n");
  if (end < 0 || !text.startsWith(titlePrefix) || !text.slice(end + 2).trim()) return "";
  const title = text.slice(titlePrefix.length, end).trim();
  return title.length <= 180 && !/[\r\n]/.test(title) ? title : "";
};
const workNames = (cards: readonly Reflection[]) => new Set(cards.map(workOf));
const unavailable = "Podijeljene osvrte trenutačno nije moguće učitati.";
const failure = {
  signedOut: "Sesija je završila.", denied: "Pristup portfelju više nije dostupan.",
  conflict: "Osvrt se promijenio. Pregledaj najnoviju verziju prije ponovnog pokušaja.",
  unknown: "Potvrda nije stigla. Provjeri popis prije ponovnog pokušaja.",
  invalid: "Provjeri razdoblje, vještinu i tekst osvrta.",
};

// Read only while the user is looking at this portfolio. Never keep displaying
// a stale teacher copy after a failed refresh or restore from a background tab.
function usePortfolio({ documentId, current, onSessionEnd }: Access, open: boolean) {
  const [items, setItems] = useState<PortfolioItem[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const version = useRef(0);
  const reading = useRef(false);
  const refresh = useCallback(async () => {
    if (!current() || !open || document.hidden || lock.current || reading.current) return;
    reading.current = true;
    const generation = ++version.current;
    const outcome = await readExchange(documentId, "portfolio", current);
    if (generation !== version.current) return;
    reading.current = false;
    if (!current()) { setItems(null); return; }
    if (outcome.kind === "ok") {
      setItems(outcome.data.items.filter((item): item is PortfolioItem => item.lane === "portfolio"));
      setError("");
    } else {
      setItems(null);
      setError(outcome.kind === "unknown" ? unavailable : failure[outcome.kind]);
      if (outcome.kind === "signedOut") onSessionEnd?.();
    }
  }, [documentId, current, onSessionEnd, open]);

  useEffect(() => {
    if (!open) { setItems(null); setError(""); setNotice(""); return; }
    const invalidate = () => { version.current++; reading.current = false; setItems(null); };
    const visibility = () => { if (document.hidden) invalidate(); else void refresh(); };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 5000);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      version.current++;
      reading.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [open, refresh]);

  async function send(command: Command, message: string, done: () => void) {
    if (!open || lock.current || !current() || !items) return;
    lock.current = true;
    setBusy(true);
    version.current++;
    reading.current = false;
    setNotice("");
    const outcome = await writeExchange(documentId, command, current);
    lock.current = false;
    if (!current()) return;
    setBusy(false);
    if (outcome === "ok") {
      done();
      setNotice(message);
    } else {
      setNotice(failure[outcome]);
      if (outcome === "signedOut") onSessionEnd?.();
    }
    if (outcome === "denied" || outcome === "signedOut" || command.op === "revoke" && outcome === "ok") setItems(null);
    await refresh();
  }
  return { items, error, busy, notice, setNotice, refresh, send };
}

function RecordText({ card, currentTitle = "Ovaj rad" }: { card: Reflection & { feedback?: string }; currentTitle?: string }) {
  const other = workOf(card);
  return <>
    <div className={styles.row}><small>{card.period}</small><strong>{label(card.skill)}</strong></div>
    <h4>{other ? titlePrefix + other : currentTitle}</h4>
    <blockquote>{other ? card.text.slice(card.text.indexOf("\n\n") + 2) : card.text}</blockquote>
    {card.feedback && <div><small>Komentar mentora</small><p>{card.feedback}</p></div>}
  </>;
}

type AccessState = ReturnType<typeof usePortfolio>;
function Status({ data }: { data: AccessState }) {
  return <>
    {data.notice && <p role="status">{data.notice}</p>}
    {data.error ? <p role="alert">{data.error}</p> : !data.items && <p role="status">Učitavam osvrte…</p>}
  </>;
}

// Unshared reflections stay in the mounted editor, never in the exchange,
// synced teacher notes, browser storage or a pending comment.
type LocalCard = Reflection & { key: number };
type StudentProps = Access & { selection: () => { sameParagraph: boolean; quote: string } | null };
export function StudentPortfolio(props: StudentProps) {
  const [open, setOpen] = useState(false);
  const data = usePortfolio(props, open);
  const [adding, setAdding] = useState(false);
  const [share, setShare] = useState(false);
  const [form, setForm] = useState(initial);
  const [work, setWork] = useState("current");
  const [customTitle, setCustomTitle] = useState("");
  const otherTitle = work === "custom" ? customTitle.trim().normalize("NFC") : work === "current" ? "" : work.slice(1);
  const titleLine = otherTitle ? titlePrefix + otherTitle + "\n\n" : "";
  const [privateCards, setPrivate] = useState<LocalCard[]>([]);
  const works = workNames([...privateCards, ...(data.items ?? [])]);
  const options = new Set(works);
  if (work.startsWith("#")) options.add(otherTitle);
  const unique = useRef(0);
  const [confirm, setConfirm] = useState<string | number | null>(null);
  const [filter, setFilter] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const newPrivate = (card: Reflection) => {
    const item = { key: ++unique.current, period: card.period, skill: card.skill, text: card.text };
    setPrivate(old => [item, ...old]);
  };
  function close() {
    if (data.busy) return;
    setConfirm(null);
    setShare(false);
    setOpen(false);
  }
  function publish(card: Reflection, done: () => void) {
    void data.send({ lane: "portfolio", op: "create", skill: card.skill, period: card.period, text: card.text },
      "Osvrt je podijeljen s nastavnicima zadatka.", done);
  }
  function save() {
    const period = form.period.trim().normalize("NFC");
    const body = form.text.trim().normalize("NFC");
    if (work !== "current" && !otherTitle) { data.setNotice("Unesi naslov rada."); return; }
    const text = titleLine + body;
    if ([...text].length > 1800) { data.setNotice("Skrati naslov ili osvrt na ukupno 1800 znakova."); return; }
    if (!period || !body) { data.setNotice("Unesi razdoblje i napiši osvrt."); return; }
    const card = { ...form, text, period };
    const done = () => { setWork("current"); setCustomTitle(""); setForm(initial()); setShare(false); setAdding(false); setFilter(""); };
    if (share) publish(card, done);
    else {
      newPrivate(card);
      data.setNotice("Osvrt je samo u otvorenom uređivaču.");
      done();
    }
  }
  const visible = (item: Reflection) => !filter || item.skill === filter;
  const shared = data.items?.filter(visible) ?? [];
  const local = privateCards.filter(visible);
  return <>
    <Button size="dense" tone="secondary" onClick={() => {
      const selected = props.selection();
      setExcerpt(selected?.sameParagraph ? selected.quote.trim() : "");
      setOpen(true);
    }}>Portfelj napretka</Button>
    <Dialog wide sheet open={open} title="Portfelj napretka" dismissible={!data.busy} onClose={close}>
      <div className={styles.stack}>
        <div className={styles.row}>
          <h3>Moji osvrti</h3>
          <strong>Radova · {works.size}</strong>
          <Button size="dense" tone="quiet" disabled={data.busy} onClick={() => void data.refresh()}>Osvježi</Button>
          {!adding && <Button disabled={data.busy} onClick={() => { setAdding(true); setConfirm(null); }}>Novi osvrt</Button>}
        </div>
        <p>Privatni osvrt ostaje ovdje dok je otvoren ovaj prikaz uređivača. Podijeljeni osvrt i odgovor vide nastavnici ovog zadatka.</p>
        <Status data={data} />
        {adding && <section className={styles.card}>
          <Select label="Rad" disabled={data.busy} value={work} options={[
            { value: "current", label: "Ovaj rad" },
            ...[...options].filter(Boolean).map(title => ({ value: "#" + title, label: title })),
            { value: "custom", label: "Drugi rad…" },
          ]} onChange={event => { setWork(event.target.value); setShare(false); }} />
          {work === "custom" && <TextField label="Naslov rada" maxLength={180} placeholder="Upiši naslov."
            value={customTitle} busy={data.busy} onChange={event => { setCustomTitle(event.target.value); setShare(false); }} />}
          {work !== "current" && <p>Uz osvrt se dodaje samo naslov drugog rada. Ako ga podijeliš, naslov i osvrt vide nastavnici ovog zadatka.</p>}
          <Select label="Vještina" disabled={data.busy} options={choices} value={form.skill} onChange={e => setForm({ ...form, skill: e.target.value })} />
          <TextField label="Razdoblje" value={form.period} maxLength={120} busy={data.busy} onChange={e => setForm({ ...form, period: e.target.value })} />
          <TextArea label="Što želim ponoviti u sljedećem radu?" value={form.text} maxLength={1800} busy={data.busy}
            onChange={e => setForm({ ...form, text: e.target.value })} />
          {work === "current" && excerpt && <Button tone="secondary" size="dense" disabled={data.busy || form.text.length + excerpt.length + 4 > 1800}
            onClick={() => setForm({ ...form, text: [form.text, "„" + excerpt + "”"].filter(Boolean).join("\n\n") })}>Dodaj označeni primjer iz rada</Button>}
          {share && otherTitle && <p>Naslov uz osvrt · {otherTitle}</p>}
          <Checkbox label="Prikaži i mentoru" checked={share} disabled={data.busy} onChange={e => setShare(e.target.checked)} />
          <div className={styles.row}>
            <Button tone="quiet" disabled={data.busy} onClick={() => { setAdding(false); setShare(false); }}>Odustani</Button>
            <Button busy={data.busy} disabled={share && !data.items} onClick={save}>Spremi osvrt</Button>
          </div>
        </section>}
        <Select label="Osvrti po vještini" options={[{ value: "", label: "Sve vještine" }, ...choices]} value={filter}
          onChange={e => { setFilter(e.target.value); setConfirm(null); }} />
        {local.map(card => <article key={card.key} className={styles.card}>
          <RecordText card={card} />
          <small>Samo u studentskom prikazu</small>
          {confirm === card.key ? <div className={styles.row}>
            <p>Podijeliti ovaj osvrt{workOf(card) ? " i naslov drugog rada" : ""} s nastavnicima ovog zadatka?</p>
            <Button tone="quiet" disabled={data.busy} onClick={() => setConfirm(null)}>Odustani</Button>
            <Button disabled={!data.items} busy={data.busy} onClick={() => publish(card, () => {
              setPrivate(old => old.filter(c => c.key !== card.key)); setConfirm(null);
            })}>Potvrdi dijeljenje</Button>
          </div> : <Button tone="secondary" disabled={data.busy} onClick={() => setConfirm(card.key)}>Prikaži mentoru</Button>}
        </article>)}
        {shared.map(card => <article key={card.id} className={styles.card}>
          <RecordText card={card} />
          <small>Prikazano mentoru</small>
          {confirm === card.id + ":" + card.revision ? <>
            <p>Opoziv briše zajednički osvrt i komentar mentora. Tvoj tekst ostaje u otvorenom uređivaču.</p>
            <div className={styles.row}>
              <Button tone="quiet" disabled={data.busy} onClick={() => setConfirm(null)}>Odustani</Button>
              <Button busy={data.busy} onClick={() => void data.send({ lane: "portfolio", op: "revoke", id: card.id, revision: card.revision },
                "Dijeljenje je opozvano.", () => { newPrivate(card); setConfirm(null); })}>Potvrdi opoziv</Button>
            </div>
          </> : <Button tone="secondary" disabled={data.busy} onClick={() => setConfirm(card.id + ":" + card.revision)}>Sakrij od mentora</Button>}
        </article>)}
        {!adding && !!data.items && !shared.length && !local.length && <p>{filter ? "Nema osvrta za tu vještinu." : "Zabilježi prvi osvrt o radu."}</p>}
      </div>
    </Dialog>
  </>;
}

type FeedbackDraft = { text: string; revision: number };
function MentorCard({ card, data, drafts, title }: {
  card: PortfolioItem; data: AccessState; drafts: Map<string, FeedbackDraft>; title: string;
}) {
  const [draft, edit] = useState<FeedbackDraft | null>(() => drafts.get(card.id) ?? null);
  const setDraft = (value: FeedbackDraft | null) => {
    if (value) drafts.set(card.id, value);
    else drafts.delete(card.id);
    edit(value);
  };
  const stale = draft !== null && draft.revision !== card.revision;
  return <article className={styles.card}>
    <RecordText card={card} currentTitle={title} />
    {draft ? <>
      <TextArea autoFocus label="Komentar mentora" maxLength={1800} busy={data.busy}
        placeholder="Koji sljedeći korak predlažeš?" value={draft.text}
        onChange={event => setDraft({ ...draft, text: event.target.value })} />
      {stale && <p role="alert">Osvrt je promijenjen. Prije nastavka usporedi nacrt s novim komentarom.</p>}
      <div className={styles.row}>
        <Button tone="quiet" disabled={data.busy} onClick={() => setDraft(null)}>Odustani</Button>
        {stale ? <Button onClick={() => setDraft({ ...draft, revision: card.revision })}>Zadrži moj nacrt</Button> :
          <Button busy={data.busy} disabled={!draft.text.trim()} onClick={() => void data.send({
            lane: "portfolio", op: "feedback", id: card.id, revision: draft.revision, text: draft.text.trim().normalize("NFC"),
          }, "Komentar je dostupan studentu.", () => setDraft(null))}>Spremi komentar</Button>}
      </div>
    </> : <Button tone="secondary" disabled={data.busy}
      onClick={() => edit({ text: card.feedback, revision: card.revision })}>
      {card.feedback ? "Uredi komentar" : "Ostavi komentar"}
    </Button>}
  </article>;
}

// Keep the real feed in the authenticated host. It must not be copied to
// either the sample workbook or the autosaved sandbox, even while shared.
export function TeacherPortfolio({ title, onClose, ...access }: Access & { title: string; onClose: () => void }) {
  const data = usePortfolio(access, true);
  // Only edits, scoped to this open work. After a background tab resumes,
  // wait for a fresh authorized list before restoring an unsent reply.
  const [drafts] = useState(() => new Map<string, FeedbackDraft>());
  useEffect(() => {
    if (data.error) drafts.clear();
    if (data.items) {
      const current = new Set(data.items.map(item => item.id));
      for (const id of drafts.keys()) if (!current.has(id)) drafts.delete(id);
    }
  }, [data.items, data.error, drafts]);
  const items = data.items ?? [];
  const [skill, setSkill] = useState("");
  const names = Array.from(new Set(items.map(item => item.skill)));
  const selected = names.includes(skill) ? skill : "";
  return <section className={styles.teacher} aria-label="Portfelj napretka">
    <header className={styles.row}>
      <Button tone="quiet" autoFocus onClick={onClose}>Natrag u Studio</Button>
      <span>{title}</span>
      <Button tone="secondary" disabled={data.busy} onClick={() => void data.refresh()}>Osvježi</Button>
    </header>
    <div className={styles.wrap}>
      <h2>Portfelj napretka</h2>
      <Status data={data} />
      <div className={styles.split}>
        <div className={styles.stack}>
          <h3>Podijeljeni osvrti</h3>
          {data.items && !items.length && <p>Nema podijeljenih osvrta.</p>}
          <div className={styles.timeline}>
            {items.map(item => <div key={item.id} hidden={!!selected && selected !== item.skill}>
              <MentorCard card={item} data={data} drafts={drafts} title={title} />
            </div>)}
          </div>
        </div>
        <aside className={styles.card}>
          <div className={styles.row}>
            <h3>Osvrti po vještini</h3>
            {data.items && <strong>Radova · {workNames(items).size}</strong>}
          </div>
          {["", ...names].map(id => <button key={id} type="button" aria-pressed={selected === id}
            onClick={() => setSkill(id)} className={styles.filter}>
            <span>{id ? label(id) : "Sve vještine"}</span><b>{items.filter(i => !id || i.skill === id).length}</b>
          </button>)}
          <p>Ovdje su osvrti koje student želi pokazati. Kad student opozove dijeljenje, uklanjaju se i osvrt i komentar.</p>
        </aside>
      </div>
    </div>
  </section>;
}
