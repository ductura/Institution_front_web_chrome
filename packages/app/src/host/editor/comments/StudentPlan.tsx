import { commentHint } from "./comment-hint";
import { commentsHr } from "./messages.hr";
import { firstQuestion } from "../../defence";
import { topicKind } from "../../studio-discussion";
import { Button } from "@ductura/ui";
import { useContext, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useLocalEditorIfAny } from "@/components/editor/LocalDocument";
import { sessionTaskSlot, watchSessionTasks } from "../writing-session/session-request";
import { writingSessionHr as session } from "../writing-session/messages.hr";
import { PlanTarget } from "./PlanTarget";
import { bodyText, type Comment, type Place } from "./model";
import s from "./comments.module.css";

type Actions = {
  busy: boolean;
  stale: boolean;
  onJump: (place: Place) => void;
  selected: () => Place | null;
  matches: (place: Place) => boolean;
  send: (comment: Comment, body: string) => Promise<string | null>;
};

function SessionAction({ comment, busy }: { comment: Comment; busy: boolean }) {
  const editor = useLocalEditorIfAny();
  const slot = useSyncExternalStore(watchSessionTasks, () => sessionTaskSlot(editor), () => undefined);
  if (!slot) return null;
  if ("activeId" in slot) return <p role="status">{slot.activeId === comment.id ? session.taskActive : session.taskBusy}</p>;
  return <Button data-bare="" tone="quiet" disabled={busy} aria-haspopup="dialog"
    onClick={() => slot.offer({ id: comment.id, text: comment.text })}>{session.taskAction}</Button>;
}

function CommentHint({ text }: { text: string }) {
  const hint = commentHint(text);
  if (!hint) return null;
  return <div className={s.meta} role="note" aria-label={commentsHr.hint.label}>
    <p>{hint.ask}</p>
    <ul>{hint.checks.map(check => <li key={check}>{check}</li>)}</ul>
  </div>;
}

const marker = "Dorada za pregled";
function Task({ comment, busy, onJump, selected, matches, send }: Actions & { comment: Comment }) {
  const [text, setText] = useState("");
  const [quote, setQuote] = useState<Place | null>(null);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const last = comment.replies.at(-1);
  const waiting = last?.role === "student" && (comment.answered ?? last.text.startsWith(marker + "\n"));
  const body = bodyText(marker + "\n" + text.trim() + (quote ? "\n\n„" + quote.quote + "”" : ""));
  async function submit() {
    if (busy || !text.trim() || !body) return;
    if (quote && !matches(quote)) {
      setNotice("Tekst se promijenio. Ponovno označi dio rada ili ukloni navod.");
      return;
    }
    const error = await send(comment, body);
    if (error) return setNotice(error);
    setText("");
    setQuote(null);
    setNotice("Opis izmjene poslan je nastavniku.");
  }
  return <div className={s.card}>
    <button data-bare="" className={s.taskToggle} type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{comment.text}</span><span aria-hidden="true">{open ? "−" : "+"}</span>
    </button>
    <div className={s.meta}>{waiting ? "Čeka pregled" : last?.role === "teacher" ? "Novi odgovor nastavnika" : "Opiši izmjenu"}</div>
    {open && <>
      {!comment.general && !comment.place.lost &&
        <button data-bare="" type="button" className={s.jump + " " + s.quote} onClick={() => onJump(comment.place)}>„{comment.place.quote}”</button>}
      {last && <p className={s.reply}>{last.role === "teacher" ? "Nastavnik" : "Zadnji odgovor"}<br />{last.text}</p>}
      <CommentHint text={comment.text} />
      <SessionAction comment={comment} busy={busy} />
      <label className={s.label}>Što si promijenio u radu?
        <textarea rows={3} className={s.field} readOnly={busy} value={text} maxLength={2000}
          onChange={e => { setText(e.target.value); setNotice(""); }} />
      </label>
      {quote && <p className={s.quote}>„{quote.quote}”</p>}
      <Button data-bare="" tone="quiet" disabled={busy} onClick={() => {
        if (quote) { setQuote(null); setNotice(""); return; }
        const place = selected();
        if (!place?.quote.trim()) return setNotice("U radu označi tekst unutar jednog odlomka.");
        setQuote(place);
        setNotice("");
      }}>{quote ? "Ukloni navod" : "Dodaj označeni dio rada"}</Button>
      {!body && <p role="alert">Skrati opis ili navod na ukupno 2000 znakova s naslovom.</p>}
      <Button data-bare="" disabled={busy || !text.trim() || !body || last?.text === body} onClick={() => void submit()}>
        Pošalji na pregled
      </Button>
      {notice && <p role="status">{notice}</p>}
    </>}
  </div>;
}

export function StudentPlan({ comments, ...actions }: Actions & { comments: readonly Comment[] }) {
  const target = useContext(PlanTarget);
  if (!target) return null;
  const items = comments.filter(c => c.role === "teacher" && !c.resolved && c.kind !== "praise" && c.text.trim() &&
    c.text !== commentsHr.deleted && !c.text.startsWith(firstQuestion) && !topicKind(c.text));
  if (!items.length) return null;
  const plan = <section className={s.plan} aria-label="Odgovori na komentare">
    <h3>Odgovori na komentare</h3>
    {actions.stale && <p role="status">{commentsHr.stale}</p>}
    <p>Ovdje odgovaraš nastavniku. Stavke zajedničkog plana šalješ na pregled u tom planu.</p>
    {items.map(c => <Task key={c.id} comment={c} {...actions} />)}
  </section>;
  return target === "inline" ? plan : createPortal(plan, target);
}
