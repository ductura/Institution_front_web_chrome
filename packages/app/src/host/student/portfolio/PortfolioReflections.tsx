"use client";

import { resettableBackgroundPoll, stagingHost } from "@/client/staging-poll";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Button, Dialog, TextArea, ZAGREB } from "@ductura/ui";
import { createPortal } from "react-dom";
import { PlanTarget } from "../../editor/comments/PlanTarget";
import { WorkRow } from "../../editor/work/review/WorkRow";
import rows from "../../editor/work/review/Review.module.css";
import { PanelRow } from "../../editor/right/PanelRow";
import { OglEmpty, OglNote, OglScope, oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { readExchange, type ExchangeCommand, type PortfolioItem, type PrivateItem } from "@/client/studio-exchange";
import { StudentReplayLink } from "../../editor/StudentReplayLink";
import { writeExchangeOnce } from "../../shared/actions/exchange-write";
import styles from "./reflections.module.css";

const skills = [
  ["argument", "Argumentacija"], ["sources", "Rad s izvorima"], ["method", "Metodologija"],
  ["data", "Tumačenje podataka"], ["writing", "Akademsko pisanje"], ["defense", "Obrana"],
] as const;
const choices = skills.map(([value, label]) => ({ value, label }));
const label = (skill: string) => choices.find(s => s.value === skill)?.label ?? skill;
type Access = { documentId: string; current: () => boolean; onSessionEnd?: () => void };
type Reflection = Pick<PortfolioItem, "period" | "skill" | "text">;
type Command = ExchangeCommand & { lane: "portfolio" | "private" };
type Cards = { shared: PortfolioItem[]; personal: PrivateItem[] };
const initial = () => ({ period: new Date().toLocaleDateString("hr-HR", { timeZone: ZAGREB }), skill: "argument", text: "" });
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
const CREATE_READ_TIMEOUT_MS = 12_000;
const repeatAction = "Popis je osvježen. Ponovno odaberi željenu radnju ako je još dostupna.";
const interruptedSave = "Osvrt nije spremljen jer je provjera prekinuta. Provjeri nacrt pa ponovno odaberi „Spremi osvrt”.";
const unavailable = "Osvrte trenutačno nije moguće učitati.";
const failure = {
  signedOut: "Sesija je završila.", denied: "Pristup portfelju više nije dostupan.",
  conflict: "Osvrt se promijenio. Pregledaj najnoviju verziju prije ponovnog pokušaja.",
  unknown: "Potvrda nije stigla. Nije poznato je li promjena spremljena. Provjeri popis, pa po potrebi pokušaj ponovno za koji trenutak.",
  invalid: "Provjeri razdoblje, vještinu i tekst osvrta.",
};

// Read only while the user is looking at this portfolio. Never keep displaying
// a stale teacher copy after a failed refresh or restore from a background tab.
function usePortfolio({ documentId, current, onSessionEnd }: Access, open: boolean, student = false) {
  const [cards, replaceCards] = useState<Cards | null>(null);
  const focused = useRef<HTMLTextAreaElement | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const resuming = useRef(false);
  const [canCreate, setCanCreate] = useState(false);
  const queuedCreate = useRef<{ submit: (snapshot: Cards) => void; timer: number } | null>(null);
  const takeCreate = useCallback(() => {
    const pending = queuedCreate.current;
    queuedCreate.current = null;
    if (pending) window.clearTimeout(pending.timer);
    return pending?.submit;
  }, []);
  const [busy, setBusy] = useState(false);
  const setCards = useCallback((value: Cards | null, visibleIdle = false) => {
    resuming.current = false;
    if (!visibleIdle) setCanCreate(value !== null);
    if (!value && takeCreate()) setBusy(false);
    setHeld(null);
    replaceCards(value);
  }, [takeCreate]);
  const [paused, setPaused] = useState(false);
  const sleeping = useRef(false);
  const wokeAt = useRef(-Infinity);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const version = useRef(0);
  const reading = useRef(false);
  const resetPoll = useRef<(() => void) | null>(null);
  const refresh = useCallback(async (source?: "manual" | "poll") => {
    const manual = source === "manual";
    if (!current()) { setCards(null); return; }
    // A pointer-down or keydown on Refresh may already have woken the list,
    // even completing the wake read before the click arrives.
    if (manual && performance.now() - wokeAt.current < 1000) return;
    // A deliberate refresh supersedes a stuck wake read. Its generation
    // invalidates any late answer without replacing a pending save check.
    if (!open || document.hidden || lock.current || (reading.current && (!manual || queuedCreate.current))) return;
    sleeping.current = false;
    setPaused(false);
    reading.current = true;
    if (source !== "poll") resetPoll.current?.();
    const generation = ++version.current;
    const [feed, own] = await Promise.all([
      readExchange(documentId, "portfolio", current),
      student ? readExchange(documentId, "private", current) : undefined,
    ]);
    if (generation !== version.current) return;
    reading.current = false;
    if (!current() || document.hidden) { setCards(null); return; }
    if (feed.kind === "ok" && (!own || own.kind === "ok")) {
      const shared = feed.data.items.filter((item): item is PortfolioItem => item.lane === "portfolio");
      const personal = own?.data.items.filter((item): item is PrivateItem => item.lane === "private") ?? [];
      // A move in another tab can fall between the two reads. Only its newer
      // revision may be shown, in particular never restore withdrawn feedback.
      const newer = new Map<string, number>();
      for (const card of [...shared, ...personal]) newer.set(card.id, Math.max(card.revision, newer.get(card.id) ?? 0));
      const latest = (card: PortfolioItem | PrivateItem) => newer.get(card.id) === card.revision;
      const snapshot = { shared: shared.filter(latest), personal: personal.filter(latest) };
      setCards(snapshot);
      setError("");
      takeCreate()?.(snapshot);
    } else {
      setCards(null);
      const kinds = [feed.kind, own?.kind];
      setError(kinds.includes("signedOut") ? failure.signedOut : kinds.includes("denied") ? failure.denied : unavailable);
      if (kinds.includes("signedOut")) onSessionEnd?.();
    }
  }, [documentId, current, onSessionEnd, open, student, setCards, takeCreate]);

  useEffect(() => {
    if (!open) { setCards(null); setPaused(false); setError(""); setNotice(""); return; }
    const invalidate = (visibleIdle = false) => { version.current++; reading.current = false; setCards(null, visibleIdle); };
    const visibility = () => { if (document.hidden) invalidate(); else void refresh(); };
    void refresh();
    const poll = resettableBackgroundPoll(() => {
      if (sleeping.current) {
        sleeping.current = false;
        wokeAt.current = performance.now();
      }
      void refresh("poll");
    }, 5000, event => {
      sleeping.current = true;
      // A shared card can be withdrawn during a visible idle pause too.
      // Record the interrupted action here, before React can unmount its target.
      const activating = event?.type === "pointerdown" ||
        (event instanceof KeyboardEvent && (event.key === "Enter" || event.key === " "));
      const target = activating && event?.target instanceof Element ? event.target.closest("button") : null;
      if (target?.closest("[data-portfolio-card]") && !target.hasAttribute("data-discard-draft")) setNotice(repeatAction);
      else if (document.hidden && queuedCreate.current) setNotice(interruptedSave);
      else setNotice(previous => previous === repeatAction ? "" : previous);
      invalidate(student && !document.hidden && current());
      resuming.current = !document.hidden;
      // Keep just the focused local input mounted until the new read settles.
      // Hide the student record and write controls, including when editing existing feedback.
      const field = focused.current;
      if (!student && !document.hidden && current() && field && field === document.activeElement) {
        setHeld(field.dataset.localDraft ?? null);
      }
      setPaused(true);
    });
    resetPoll.current = poll.reset;
    if (!stagingHost()) document.addEventListener("visibilitychange", visibility);
    return () => {
      sleeping.current = true;
      wokeAt.current = -Infinity;
      version.current++;
      reading.current = false;
      if (takeCreate()) setBusy(false);
      resetPoll.current = null;
      poll.stop();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [open, refresh, setCards, current, student, takeCreate]);

  async function send(command: Command, message: string, done: () => void, snapshot = cards) {
    if (!open || lock.current || queuedCreate.current || document.hidden || !current()) return;
    if (!snapshot) {
      // Pointer-down may already have started the wake read. Only an explicit
      // save of a new reflection can join it, never a change to an old card.
      if (!student || !canCreate || command.op !== "create") return;
      // Bound the preflight only. Once the write starts, never suggest retrying it on a timer.
      const timer = window.setTimeout(() => {
        if (queuedCreate.current?.timer !== timer) return;
        version.current++;
        reading.current = false;
        setCards(null);
        setNotice("Provjera traje predugo. Osvrt nije poslan. Osvježi popis i pokušaj ponovno.");
      }, CREATE_READ_TIMEOUT_MS);
      queuedCreate.current = { timer, submit: fresh => { void send(command, message, done, fresh); } };
      setNotice("");
      setBusy(true);
      void refresh();
      return;
    }
    lock.current = true;
    setBusy(true);
    version.current++;
    reading.current = false;
    setNotice("");
    const outcome = await writeExchangeOnce(documentId, command, current);
    lock.current = false;
    setBusy(false);
    if (!current()) { setCards(null); return; }
    if (outcome === "ok") {
      done();
      setNotice(message);
    } else {
      const destination = command.op === "create" ? command.lane :
        command.op === "share" ? "portfolio" : command.op === "withdraw" ? "private" : null;
      const limit = destination === "private" && snapshot.personal.length >= 100
        ? "Već imaš 100 privatnih osvrta. Prvo izbriši jedan od njih."
        : destination === "portfolio" && snapshot.shared.length >= 100
          ? "Već imaš 100 podijeljenih osvrta. Prvo opozovi dijeljenje jednog od njih." : "";
      setNotice(outcome === "conflict" && limit ? limit : failure[outcome]);
      if (outcome === "signedOut") onSessionEnd?.();
    }
    if (outcome === "denied" || outcome === "signedOut") { setCards(null); setError(failure[outcome]); return; }
    // A confirmed save can finish during idle. Keep its confirmation, but
    // let the next user interaction revalidate the list before showing it.
    if (sleeping.current) return;
    if (student && outcome !== "invalid") setCards(null);
    await refresh();
  }
  // The document-level wake handler may have retired the card between
  // pointer-down and click. Never replay a command against an old revision.
  function retiredAction(event: React.SyntheticEvent<HTMLElement>) {
    if (!resuming.current || !(event.target instanceof Element) || !event.target.closest("button") || event.target.closest("[data-discard-draft]")) return false;
    event.preventDefault();
    event.stopPropagation();
    setNotice(repeatAction);
    return true;
  }
  const cardEvents = {
    "data-portfolio-card": "",
    onPointerDownCapture: retiredAction,
    onKeyDownCapture(event: React.KeyboardEvent<HTMLElement>) {
      if (event.key === "Enter" || event.key === " ") retiredAction(event);
    },
    onClickCapture(event: React.MouseEvent<HTMLElement>) {
      if (!retiredAction(event)) setNotice(previous => previous === repeatAction ? "" : previous);
    },
  };
  return { cardEvents, focused, held, canCreate, items: cards?.shared ?? null, personal: cards?.personal ?? [], paused, error, busy, notice, setNotice, refresh, send };
}

function RecordText({ card, currentTitle = "Ovaj rad", ogl = false }: { card: Reflection & { feedback?: string }; currentTitle?: string; ogl?: boolean }) {
  const other = workOf(card);
  if (ogl) return <>
    <div className={`${o.flex} ${o.between} ${o.wrap}`}><small>{card.period}</small><strong>{label(card.skill)}</strong></div>
    <h4 className={o.group}>{other ? titlePrefix + other : currentTitle}</h4>
    <blockquote className={o.excerpt}>{other ? card.text.slice(card.text.indexOf("\n\n") + 2) : card.text}</blockquote>
    {card.feedback && <div><small>Komentar mentora</small><p>{card.feedback}</p></div>}
  </>;
  return <>
    <div className={styles.row}><small>{card.period}</small><strong>{label(card.skill)}</strong></div>
    <h4>{other ? titlePrefix + other : currentTitle}</h4>
    <blockquote>{other ? card.text.slice(card.text.indexOf("\n\n") + 2) : card.text}</blockquote>
    {card.feedback && <div><small>Komentar mentora</small><p>{card.feedback}</p></div>}
  </>;
}

type AccessState = ReturnType<typeof usePortfolio>;
function Status({ data, ogl = false }: { data: AccessState; ogl?: boolean }) {
  return <>
    {data.notice && (data.notice !== repeatAction || data.items) && <p role="status" className={ogl ? o.note : undefined}>{data.notice}</p>}
    {data.error ? <p role="alert" className={ogl ? o.error : undefined}>{data.error}</p> : !data.items && <p role="status" className={ogl ? o.note : undefined}>
      {data.paused ? "Osvježavanje osvrta je pauzirano. Za nastavak odaberi Osvježi." : "Učitavam osvrte… Ako čekaš dulje od sekunde, ponovno odaberi Osvježi."}
    </p>}
  </>;
}

type StudentProps = Access & { replayHref?: string; selection: () => { sameParagraph: boolean; quote: string } | null };
export function StudentPortfolio(props: StudentProps) {
  return <StudentWork key={props.documentId} {...props} />;
}

function StudentWork(props: StudentProps) {
  const [open, setOpen] = useState(false);
  // The portfolio compares several works, so its row stands in the "Rad" tab when the panel has one.
  const target = useContext(PlanTarget);
  const data = usePortfolio(props, open, true);
  const [adding, setAdding] = useState(false);
  const [share, setShare] = useState(false);
  const [form, setForm] = useState(initial);
  const [work, setWork] = useState("current");
  const [customTitle, setCustomTitle] = useState("");
  const otherTitle = work === "custom" ? customTitle.trim().normalize("NFC") : work === "current" ? "" : work.slice(1);
  const titleLine = otherTitle ? titlePrefix + otherTitle + "\n\n" : "";
  const works = workNames([...data.personal, ...(data.items ?? [])]);
  const options = new Set(works);
  if (work.startsWith("#")) options.add(otherTitle);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const published = "Osvrt je podijeljen s nastavnicima zadatka.";
  function confirmation(card: PrivateItem | PortfolioItem, op: "share" | "withdraw" | "revoke") {
    return card.lane + ":" + op + ":" + card.id + ":" + card.revision;
  }
  function close() {
    if (data.busy) return;
    setConfirm(null);
    setShare(false);
    setOpen(false);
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
    if (share) void data.send({ ...card, lane: "portfolio", op: "create" }, published, done);
    else void data.send({ ...card, lane: "private", op: "create" }, "Privatni osvrt je spremljen.", done);
  }
  const visible = (item: Reflection) => !filter || item.skill === filter;
  const shared = data.items?.filter(visible) ?? [];
  const personal = data.personal.filter(visible);
  const privateFull = data.personal.length >= 100;
  function show() {
    const selected = props.selection();
    setExcerpt(selected?.sameParagraph ? selected.quote.trim() : "");
    setOpen(true);
  }
  // The window goes where its row is: in a hidden tab it would open unseen.
  const inWork = target instanceof HTMLElement;
  const view = <>
    {inWork
      ? <div className={rows.list}><WorkRow icon="TrendingUp" title="Portfelj napretka" meta="Osvrti na vještine kroz više radova" aria-haspopup="dialog" onClick={show} /></div>
      : <PanelRow icon="progress" name="Portfelj napretka" onClick={show} />}
    <Dialog wide sheet open={open} title="Portfelj napretka" dismissible={!data.busy} onClose={close}>
      <OglScope />
      <div className={`${o.flex} ${o.between} ${o.wrap}`}>
        <h3 className={o.group}>Moji osvrti{data.items && <small> Radova: {works.size}</small>}</h3>
        <span className={o.flex}>
          <button type="button" className={o.quiet} disabled={data.busy} onClick={() => void data.refresh("manual")}>Osvježi</button>
          {!adding && <button type="button" className={o.primary} disabled={data.busy} onClick={() => { setAdding(true); setConfirm(null); }}>Novi osvrt</button>}
        </span>
      </div>
      <OglNote>Privatni osvrt sprema se uz rad i vidiš ga samo ti. Podijeljeni osvrt i odgovor vide nastavnici ovog zadatka.</OglNote>
      <Status data={data} ogl />
      {adding && <section className={o.infoBox}>
        <label className={o.field}><span>Rad</span>
          <select disabled={data.busy} value={work} onChange={event => { setWork(event.target.value); setShare(false); }}>
            <option value="current">Ovaj rad</option>
            {[...options].filter(Boolean).map(title => <option key={"#" + title} value={"#" + title}>{title}</option>)}
            <option value="custom">Drugi rad…</option>
          </select>
        </label>
        {work === "current" && props.replayHref && <div className={o.flex}><StudentReplayLink href={props.replayHref} /></div>}
        {work === "custom" && <label className={o.field}><span>Naslov rada</span>
          <input type="text" maxLength={180} placeholder="Upiši naslov." value={customTitle} readOnly={data.busy} aria-busy={data.busy || undefined}
            onChange={event => { setCustomTitle(event.target.value); setShare(false); }} />
        </label>}
        {work !== "current" && <OglNote>Uz osvrt se dodaje samo naslov drugog rada. Ako ga podijeliš, naslov i osvrt vide nastavnici ovog zadatka.</OglNote>}
        <label className={o.field}><span>Vještina</span>
          <select disabled={data.busy} value={form.skill} onChange={e => setForm({ ...form, skill: e.target.value })}>
            {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
          </select>
        </label>
        <label className={o.field}><span>Razdoblje</span>
          <input type="text" value={form.period} maxLength={120} readOnly={data.busy} aria-busy={data.busy || undefined}
            onChange={e => setForm({ ...form, period: e.target.value })} />
        </label>
        <label className={o.field}><span>Što želim ponoviti u sljedećem radu?</span>
          <textarea value={form.text} maxLength={1800} readOnly={data.busy} aria-busy={data.busy || undefined}
            onChange={e => setForm({ ...form, text: e.target.value })} />
        </label>
        {work === "current" && excerpt && <button type="button" className={o.soft} disabled={data.busy || form.text.length + excerpt.length + 4 > 1800}
          onClick={() => setForm({ ...form, text: [form.text, "„" + excerpt + "”"].filter(Boolean).join("\n\n") })}>Dodaj označeni primjer iz rada</button>}
        {share && otherTitle && <p className={o.note}>Naslov uz osvrt: {otherTitle}</p>}
        <label className={o.check}><input type="checkbox" checked={share} disabled={data.busy} onChange={e => setShare(e.target.checked)} /><span>Prikaži i mentoru</span></label>
        <div className={o.foot}>
          <button type="button" className={o.quiet} disabled={data.busy} onClick={() => { setAdding(false); setShare(false); data.setNotice(""); }}>Odustani</button>
          <button type="button" className={o.primary} disabled={data.busy || !data.canCreate} aria-busy={data.busy || undefined} onClick={save}>Spremi osvrt</button>
        </div>
      </section>}
      <label className={o.field}><span>Osvrti po vještini</span>
        <select value={filter} onChange={e => { setFilter(e.target.value); setConfirm(null); }}>
          <option value="">Sve vještine</option>
          {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
        </select>
      </label>
      {personal.map(card => <article key={card.id} className={o.infoBox} {...data.cardEvents}>
        <RecordText card={card} ogl />
        <p className={o.note}>Samo u studentskom prikazu</p>
        {confirm === confirmation(card, "share") ? <>
          <p>Podijeliti ovaj osvrt{workOf(card) ? " i naslov drugog rada" : ""} s nastavnicima ovog zadatka?</p>
          <div className={o.foot}>
            <button type="button" className={o.quiet} disabled={data.busy} onClick={() => setConfirm(null)}>Odustani</button>
            <button type="button" className={o.primary} disabled={data.busy} aria-busy={data.busy || undefined} onClick={() => void data.send({
              lane: "private", op: "share", id: card.id, revision: card.revision,
            }, published, () => setConfirm(null))}>Potvrdi dijeljenje</button>
          </div>
        </> : confirm === confirmation(card, "revoke") ? <>
          <p>Trajno izbrisati ovaj privatni osvrt?</p>
          <div className={o.foot}>
            <button type="button" className={o.quiet} disabled={data.busy} onClick={() => setConfirm(null)}>Odustani</button>
            <button type="button" className={o.primary} disabled={data.busy} aria-busy={data.busy || undefined} onClick={() => void data.send({
              lane: "private", op: "revoke", id: card.id, revision: card.revision,
            }, "Privatni osvrt je izbrisan.", () => setConfirm(null))}>Potvrdi brisanje</button>
          </div>
        </> : <div className={o.foot}>
          <button type="button" className={o.soft} disabled={data.busy} onClick={() => setConfirm(confirmation(card, "share"))}>Prikaži mentoru</button>
          <button type="button" className={o.quiet} disabled={data.busy} onClick={() => setConfirm(confirmation(card, "revoke"))}>Izbriši osvrt</button>
        </div>}
      </article>)}
      {shared.map(card => <article key={card.id} className={o.infoBox} {...data.cardEvents}>
        <RecordText card={card} ogl />
        <p className={o.note}>Prikazano mentoru</p>
        {privateFull && confirm === confirmation(card, "revoke") ? <>
          <p>Trajno izbrisati podijeljeni osvrt i komentar mentora? Dijeljenje će prestati i neće ostati privatna kopija.</p>
          <div className={o.foot}>
            <button type="button" className={o.quiet} disabled={data.busy} onClick={() => setConfirm(null)}>Odustani</button>
            <button type="button" className={o.primary} disabled={data.busy} aria-busy={data.busy || undefined} onClick={() => void data.send({
              lane: "portfolio", op: "revoke", id: card.id, revision: card.revision,
            }, "Dijeljenje je opozvano i osvrt je trajno izbrisan.", () => setConfirm(null))}>Potvrdi trajno brisanje</button>
          </div>
        </> : privateFull && confirm === confirmation(card, "withdraw") ? <>
          <p>Već imaš 100 privatnih osvrta. Za čuvanje ovog osvrta prvo oslobodi jedno mjesto. Dijeljenje možeš odmah opozvati ako trajno izbrišeš ovaj osvrt.</p>
          <div className={o.foot}>
            <button type="button" className={o.quiet} disabled={data.busy} onClick={() => setConfirm(null)}>Odustani</button>
            <button type="button" className={o.soft} disabled={data.busy} onClick={() => setConfirm(confirmation(card, "revoke"))}>Opozovi i izbriši osvrt</button>
          </div>
        </> : confirm === confirmation(card, "withdraw") ? <>
          <p>Opoziv briše komentar mentora. Tvoj se osvrt vraća među privatne osvrte.</p>
          <div className={o.foot}>
            <button type="button" className={o.quiet} disabled={data.busy} onClick={() => setConfirm(null)}>Odustani</button>
            <button type="button" className={o.primary} disabled={data.busy} aria-busy={data.busy || undefined} onClick={() => void data.send({ lane: "portfolio", op: "withdraw", id: card.id, revision: card.revision },
              "Dijeljenje je opozvano.", () => setConfirm(null))}>Potvrdi opoziv</button>
          </div>
        </> : <div className={o.foot}>
          <button type="button" className={o.soft} disabled={data.busy} onClick={() => setConfirm(confirmation(card, "withdraw"))}>Sakrij od mentora</button>
        </div>}
      </article>)}
      {!adding && !!data.items && !shared.length && !personal.length && <OglEmpty>{filter ? "Nema osvrta za tu vještinu." : "Zabilježi prvi osvrt o radu."}</OglEmpty>}
    </Dialog>
  </>;
  return inWork ? createPortal(view, target) : view;
}

type FeedbackDraft = { text: string; revision: number };
function MentorCard({ id, card, data, drafts, title }: {
  id: string; card: PortfolioItem | null; data: AccessState; drafts: Map<string, FeedbackDraft>; title: string;
}) {
  const [draft, edit] = useState<FeedbackDraft | null>(() => drafts.get(id) ?? null);
  const setDraft = (value: FeedbackDraft | null) => {
    if (value) drafts.set(id, value);
    else drafts.delete(id);
    edit(value);
  };
  const stale = card !== null && draft !== null && draft.revision !== card.revision;
  return <article className={styles.card} {...data.cardEvents}>
    {card && <RecordText card={card} currentTitle={title} />}
    {draft ? <>
      {/* Only an explicit edit should take focus. Restored sibling drafts must not. */}
      <TextArea autoFocus={!drafts.has(id)} label="Komentar mentora" maxLength={1800} busy={data.busy}
        onFocus={event => { data.focused.current = event.currentTarget; }}
        onBlur={() => { data.focused.current = null; }}
        data-local-draft={id}
        placeholder="Koji sljedeći korak predlažeš?" value={draft.text}
        onChange={event => setDraft({ ...draft, text: event.target.value })} />
      {stale && <p role="alert">Osvrt je promijenjen. Prije nastavka usporedi nacrt s novim komentarom.</p>}
      <div className={styles.row}>
        <Button data-discard-draft="" tone="quiet" disabled={data.busy} onClick={() => setDraft(null)}>Odustani</Button>
        {card && (stale ? <Button onClick={() => setDraft({ ...draft, revision: card.revision })}>Zadrži moj nacrt</Button> :
          <Button busy={data.busy} disabled={!draft.text.trim()} onClick={() => void data.send({
            lane: "portfolio", op: "feedback", id, revision: draft.revision, text: draft.text.trim().normalize("NFC"),
          }, "Komentar je dostupan studentu.", () => setDraft(null))}>Spremi komentar</Button>)}
      </div>
    </> : card && <Button tone="secondary" disabled={data.busy}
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
  const slots = data.held ? [{ id: data.held, card: null }] : items.map(card => ({ id: card.id, card }));
  const names = Array.from(new Set(items.map(item => item.skill)));
  const selected = names.includes(skill) ? skill : "";
  return <section className={styles.teacher} aria-label="Portfelj napretka">
    <header className={styles.row}>
      <Button tone="quiet" autoFocus onClick={onClose}>Natrag u Studio</Button>
      <span>{title}</span>
      <Button tone="secondary" disabled={data.busy} onClick={() => void data.refresh("manual")}>Osvježi</Button>
    </header>
    <div className={styles.wrap}>
      <h2>Portfelj napretka</h2>
      <Status data={data} />
      <div className={styles.split}>
        <div className={styles.stack}>
          <h3>Podijeljeni osvrti</h3>
          {data.items && !items.length && <p>Nema podijeljenih osvrta.</p>}
          <div className={styles.timeline}>
            {slots.map(({ id, card }) => <div key={id} hidden={!!selected && selected !== card?.skill}>
              <MentorCard id={id} card={card} data={data} drafts={drafts} title={title} />
            </div>)}
          </div>
        </div>
        <aside className={styles.card}>
          <div className={styles.row}>
            <h3>Osvrti po vještini</h3>
            {data.items && <strong>Radova: {workNames(items).size}</strong>}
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
