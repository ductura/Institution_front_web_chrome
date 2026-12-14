"use client";

import { saveTheme, themeOf, type ShellTheme } from "@ductura/ui";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { REVISION_TEXT_MAX } from "@/domain/collaboration/revision-input";
import type { RevisionDraft } from "../revision/RevisionSection";
import { Icon } from "./StudioIcons";
import s from "./review-dialogs.module.css";

export function ReviewDialog({ title, children, close, search, wide }: {
  title: string; children: ReactNode; close: () => void; search?: boolean; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    if (search) dialog.querySelector("input")?.focus();
    return () => dialog.close();
  }, [search]);
  return createPortal(<dialog ref={ref} aria-labelledby={label} className={s.dialog} data-wide={wide}
    onCancel={close} onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const r = event.currentTarget.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
    }}>
    <header><h2 id={label}>{title}</h2>
      <button type="button" aria-label="Zatvori" onClick={close}><Icon name="close" /></button>
    </header>
    <div>{children}</div>
  </dialog>, document.body);
}

function Choices({ label, names, current, choose }: {
  label: string; names: [string, string]; current: ShellTheme; choose: (theme: ShellTheme) => void;
}) {
  return <><div className={s.label}>{label}</div><div role="group" aria-label={label} className={s.options}>
    {(["dark", "light"] as const).map((theme, i) => <button key={theme} aria-pressed={current === theme} onClick={() => choose(theme)}>
      {current === theme && <Icon name="check" size={15} />}{names[i]}
    </button>)}
  </div></>;
}

export function AppearanceDialog({ close, zoom, reading, toggle }: {
  close: () => void; zoom: ReactNode; reading: boolean; toggle: () => void;
}) {
  const [theme, setTheme] = useState(() => themeOf(document.documentElement.dataset.theme ?? null));
  const paper = useSheetTheme();
  return <ReviewDialog title="Prikaz rada" close={close}>
    <Choices label="Sučelje" names={["Grafitno", "Svijetlo"]} current={theme} choose={(next) => {
      document.documentElement.dataset.theme = next;
      setTheme(next);
      try { saveTheme(window.localStorage, next); } catch { /* The page can still change with storage disabled. */ }
    }} />
    <Choices label="List" names={["Tamni", "Svijetli"]} current={paper} choose={setSheetTheme} />
    <div className={s.row}><b>Veličina teksta</b><div className={s.zoom}>{zoom}</div></div>
    <footer><button onClick={toggle}><Icon name={reading ? "shrink" : "focus"} />
      {reading ? "Izađi iz čitanja" : "Čitaj bez ometanja"}</button>
      <button className={s.primary} onClick={close}>Gotovo</button></footer>
  </ReviewDialog>;
}

// Keep edited instructions private to this teacher view. A plan is never a submitted request.
export function PlanDialog({ visible, close, chosen, remaining, toggle, follow, facts, submitted, prepare }: {
  visible: boolean; close: () => void; chosen: PlacedThread[]; remaining: PlacedThread[];
  toggle: (number: number) => void; follow: (number: number) => void;
  facts: () => void; submitted: boolean; prepare?: (draft: RevisionDraft) => void;
}) {
  const [preview, setPreview] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [tasks, setTasks] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [due, setDue] = useState("");
  useEffect(() => { if (!visible) setPreview(false); }, [visible]);
  if (!visible) return null;
  const rank = ({ thread }: PlacedThread) => order.indexOf(thread.id) < 0 ? order.length : order.indexOf(thread.id);
  const rows = [...chosen].sort((a, b) => rank(a) - rank(b)).map(({ thread }) => ({
    ...thread, text: tasks[thread.id] ?? thread.comments[0]?.body ?? "",
  }));
  function move(i: number, step: number) {
    const next = rows.map((r) => r.id);
    next.splice(i + step, 0, ...next.splice(i, 1));
    setOrder(next);
  }
  const instruction = [note.trim(), ...rows.map((r, i) => (i + 1) + ". " + r.text.trim())].filter(Boolean).join("\n\n");
  const tooLong = [...instruction.normalize("NFC")].length > REVISION_TEXT_MAX;
  const incomplete = rows.length === 0 || rows.some((r) => !r.text.trim());
  return <ReviewDialog wide title={preview ? "Pregled za studenta" : "Plan dorade"} key={String(preview)} close={close}>
    {!preview && <p>Izdvoji komentare knjižnom oznakom i složi redoslijed dorade. Uređivanje plana ne mijenja komentare.</p>}
    {preview ? note && <div className={s.note}>{note}</div> :
      <label>Poruka uz plan<textarea rows={2} maxLength={1600} value={note} onChange={(e) => setNote(e.target.value)} /></label>}
    {!rows.length && <div className={s.empty}><Icon name="plan" size={26} /><h3>Odaberi komentare za plan</h3>
      <p>U plan možeš uključiti otvorene komentare.</p></div>}
    {rows.map((row, i) => <div key={row.id} className={s.task}>
      <div className={s.row}><strong><b>{row.number}</b>Komentar</strong>
        {preview ? <small>Za doradu</small> : <div className={s.arrows}>
          <button aria-label="Pomakni stavku gore" disabled={!i} onClick={() => move(i, -1)}><Icon name="up" /></button>
          <button aria-label="Pomakni stavku dolje" disabled={i === rows.length - 1} onClick={() => move(i, 1)}><Icon name="down" /></button>
          <button aria-label="Ukloni iz nacrta" onClick={() => toggle(row.number)}><Icon name="close" /></button>
        </div>}
      </div>
      {preview ? <div className={s.note}>{row.text}</div> :
        <textarea rows={2} maxLength={2200} aria-label={"Uputa " + (i + 1)} value={row.text}
          onChange={(e) => setTasks({ ...tasks, [row.id]: e.target.value })} />}
      <button className={s.follow} onClick={() => follow(row.number)}><Icon name="file" size={15} />
        {row.anchor ? row.anchor.quote.slice(0, 68) : "Općenito"}</button>
    </div>)}
    {!preview && remaining.length > 0 && <details><summary>Dodaj iz otvorenih komentara ({remaining.length})</summary>
      {remaining.map(({ thread }) => <button key={thread.id} className={s.jump} onClick={() => toggle(thread.number)}>
        <Icon name="plus" size={17} />{thread.comments[0]?.body?.slice(0, 70) || "Komentar " + thread.number}</button>)}</details>}
    {preview ? due && <p>Rok za doradu <time dateTime={due}>{due.split("-").reverse().join(". ")}.</time></p> :
      <label>Rok za doradu<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>}
    <p className={s.hint}>{prepare ? "Plan ostaje u ovom pregledu. U zahtjevu provjeri upute i rok prije slanja." :
      "Plan ostaje u ovom pregledu. Zahtjev za doradu dostupan je nakon predaje rada."}</p>
    {tooLong && <p role="status">Za zahtjev skrati upute na najviše {REVISION_TEXT_MAX} znakova.</p>}
    <footer>
      <button onClick={facts}>{submitted ? "Predaja i dorada" : "Podaci o radu"}</button>
      <button disabled={!preview && incomplete} onClick={() => setPreview(!preview)}>
        {preview ? "Uredi" : <><Icon name="eye" size={17} />Pregled za studenta</>}
      </button>
      {prepare && <button className={s.primary} disabled={incomplete || tooLong} onClick={() => {
        prepare({ instruction, due }); close();
      }}><Icon name="check" size={17} />Pripremi zahtjev</button>}
    </footer>
  </ReviewDialog>;
}
