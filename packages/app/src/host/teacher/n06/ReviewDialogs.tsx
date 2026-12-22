"use client";

import { Dialog, saveTheme, themeOf, type ShellTheme } from "@ductura/ui";
import { createContext, useContext, useEffect, useLayoutEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

import { OglEmpty, OglEntry, OglIcon, OglInfoBox, OglNote, OglScope, oglStyles as ogl } from "@/components/editor/ogl-dialog/parts";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { REVISION_TEXT_MAX } from "@/domain/collaboration/revision-input";
import { commentBankMessages } from "../comment-bank/messages.hr";
import { CommentChange } from "../comments/CommentChange";
import { threadKind } from "../comments/model";
import type { RevisionDraft } from "../revision/RevisionSection";
import { bindVisualViewport } from "../../editor/shell/visual-viewport";
import { SharedPlan, type Plan } from "../../shared/revision-plan/SharedPlan";
import { Icon } from "./StudioIcons";
import plan from "./plan-ogl.module.css";
import s from "./review-dialogs.module.css";

export function ReviewDialog({ title, children, close, search, wide }: {
  title: string; children: ReactNode; close: () => void; search?: boolean; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const stopViewport = bindVisualViewport(dialog);
    dialog.showModal();
    if (search) dialog.querySelector("input")?.focus();
    return () => {
      stopViewport();
      dialog.close();
    };
  }, [search]);
  // The sample's #modal: the editor look's colours, font, title and opening motion come from ogl-dialog.module.css
  // (aria-modal plus the hidden OglScope mark); this file keeps only the parts the sample has no rule for.
  return createPortal(<div data-editor-look=""><dialog ref={ref} aria-modal="true" aria-labelledby={label} className={s.dialog} data-wide={wide}
    onCancel={close} onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const r = event.currentTarget.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
    }}>
    <header><h2 id={label}>{title}</h2>
      <button type="button" aria-label="Zatvori" onClick={close}><Icon name="close" /></button>
    </header>
    <div><OglScope />{children}</div>
  </dialog></div>, document.body);
}

function Choice({ label, names, current, choose }: {
  label: string; names: Record<ShellTheme, string>; current: ShellTheme; choose: (theme: ShellTheme) => void;
}) {
  return <label className={ogl.field}><span>{label}</span>
    <select value={current} onChange={(event) => choose(event.currentTarget.value === "light" ? "light" : "dark")}>
      {(Object.keys(names) as ShellTheme[]).map((theme) => <option key={theme} value={theme}>{names[theme]}</option>)}
    </select>
  </label>;
}

// tools.js "Prikaz i čitanje": Sučelje, Papir, Pismo and Prored in a grid2 of selects, then the text size and the buttons.
export function AppearanceDialog({ close, zoom, reading, toggle, typography }: {
  close: () => void; typography: ReactNode; zoom: ReactNode; reading: boolean; toggle: () => void;
}) {
  const [theme, setTheme] = useState(() => themeOf(document.documentElement.dataset.theme ?? null));
  const paper = useSheetTheme();
  return <ReviewDialog title="Prikaz rada" close={close}>
    <div className={ogl.grid2}>
      <Choice label="Sučelje" names={{ dark: "Grafit", light: "Bjelokost" }} current={theme} choose={(next) => {
        document.documentElement.dataset.theme = next;
        setTheme(next);
        try { saveTheme(window.localStorage, next); } catch { /* The page can still change with storage disabled. */ }
      }} />
      <Choice label="Papir" names={{ light: "Svijetli", dark: "Tamni" }} current={paper} choose={setSheetTheme} />
      {typography}
    </div>
    <div className={s.row}><span className={s.label}>Veličina teksta</span><div className={s.zoom}>{zoom}</div></div>
    <div className={ogl.foot}>
      <button type="button" className={ogl.quiet} onClick={toggle}><Icon name={reading ? "shrink" : "focus"} size={16} />
        {reading ? "Izađi iz čitanja" : "Čitaj bez ometanja"}</button>
      <button type="button" className={ogl.primary} onClick={close}>Gotovo</button>
    </div>
  </ReviewDialog>;
}

export const PlanWork = createContext<{ documentId: string; revision?: number | null } | null>(null);

// Publication is explicit and independent of returning the work.
export function PlanDialog({ placed, visible, close, chosen, remaining, toggle, follow, facts, submitted, prepare, manuscript }: {
  placed?: readonly PlacedThread[];
  manuscript?: RefObject<HTMLDivElement | null>;
  visible: boolean; close: () => void; chosen: PlacedThread[]; remaining: PlacedThread[];
  toggle: (number: number) => void; follow: (number: number) => void;
  facts: () => void; submitted: boolean; prepare?: (draft: RevisionDraft) => void;
}) {
  const { documentId, revision } = useContext(PlanWork) ?? {};
  // Keep a view-local fallback only for servers without persisted sources.
  const [links, setLinks] = useState(new Map<string, string>());
  const [preview, setPreview] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [tasks, setTasks] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [due, setDue] = useState("");
  const [sections, setSections] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (!visible) { setPreview(false); return; }
    const root = manuscript?.current;
    if (!root) return;
    const read = () => {
      const byId = new Map<string, string>();
      let title = "";
      for (const block of root.querySelectorAll<HTMLElement>("[data-node-id]")) {
        if (block.matches("h1,h2,h3,h4,h5,h6")) title = block.textContent?.trim() ?? "";
        if (title && block.dataset.nodeId) byId.set(block.dataset.nodeId, title);
      }
      setSections(byId);
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [visible, manuscript]);
  if (!visible) return null;
  const rank = ({ thread }: PlacedThread) => order.indexOf(thread.id) < 0 ? order.length : order.indexOf(thread.id);
  const rows = [...chosen].sort((a, b) => rank(a) - rank(b)).map(({ thread, range }) => {
    const section = range ? sections.get(range.nodeId) : undefined;
    const last = thread.comments.at(-1);
    return {
      ...thread, text: tasks[thread.id] ?? thread.comments[0]?.body ?? "", category: threadKind(thread),
      location: section || thread.anchor?.quote.slice(0, 68) || "Općenito",
      awaiting: thread.state === "answered" && last?.role === "student" && last.body !== null,
    };
  });
  function published(plan: Plan) {
    if (plan.items.some(item => item.threadId) || plan.revision !== revision || plan.items.length !== rows.length) return;
    const confirmed = new Map<string, string>();
    for (const [i, item] of plan.items.entries()) {
      const row = rows[i];
      if (!row || item.position !== i + 1 || item.text !== row.text.trim().normalize("NFC") ||
        item.nodeId !== (row.anchor?.nodeId ?? null)) return;
      confirmed.set(plan.id + "/" + item.id, row.id);
    }
    setLinks(previous => new Map([...previous, ...confirmed]));
  }
  function contextFor(plan: Plan, item: Plan["items"][number], expand: boolean) {
    const source = item.threadId ?? links.get(plan.id + "/" + item.id);
    const candidates = (placed ?? [...chosen, ...remaining]).filter(({ thread }) =>
      thread.comments[0]?.role === "teacher" && thread.comments[0].body &&
      (thread.revision === null || thread.revision <= plan.revision) &&
      (thread.anchor?.nodeId ?? null) === item.nodeId);
    const linked = candidates.find(({ thread }) => thread.id === source);
    if (!linked && (source || !item.nodeId || !candidates.length)) return null;
    return <PlanComment expand={expand} linked={linked} candidates={candidates} instruction={item.text} follow={follow} />;
  }
  function move(i: number, step: number) {
    const next = rows.map((r) => r.id);
    next.splice(i + step, 0, ...next.splice(i, 1));
    setOrder(next);
  }
  const instruction = [note.trim(), ...rows.map((r, i) => (i + 1) + ". " + r.text.trim())].filter(Boolean).join("\n\n");
  const tooLong = [...instruction.normalize("NFC")].length > REVISION_TEXT_MAX;
  const incomplete = rows.length === 0 || rows.some((r) => !r.text.trim());
  return createPortal(<div data-editor-look="" data-revision-plan="" className={plan.planScope}>
    <Dialog open sheet title={preview ? "Pregled za studenta" : "Plan dorade"} key={String(preview)} onClose={close}>
      <OglScope />
      <OglInfoBox title={preview ? "Pregled za studenta" : "Tvoj odabir za studenta"}>
        Broj stavki u nacrtu ({rows.length})
        {preview && due && <>, rok <time dateTime={due}>{due.split("-").reverse().join(". ")}.</time></>}
      </OglInfoBox>
      {documentId && !preview && <SharedPlan submittedRevision={submitted ? revision : null} contextFor={contextFor} key={documentId} documentId={documentId} role="teacher" />}
      {preview && note && <OglInfoBox title="Poruka uz plan">{note}</OglInfoBox>}
      {!rows.length && <OglEmpty>Nema odabranih zadataka.</OglEmpty>}
      {!preview && rows.length > 0 && <h3 className={plan.draftHeading}>Nacrt uputa za studenta</h3>}
      {rows.map((row, i) => <div key={row.id} className={plan.task} data-kind={row.category}>
        <OglIcon name="CircleDashed" />
        <div className={plan.body}>
          <b>{row.number}. {row.category ? commentBankMessages.kinds[row.category] : "Komentar"}</b>
          {preview ? <><span>{row.text}</span><small>{row.awaiting ? "Čeka pregled" : "Za doradu"}</small></> :
            <div className={ogl.field}>
              <textarea rows={2} maxLength={2200} aria-label={"Uputa " + (i + 1)} value={row.text}
                onChange={(e) => setTasks({ ...tasks, [row.id]: e.target.value })} />
            </div>}
          <button type="button" className={plan.link} onClick={() => follow(row.number)} title={row.anchor?.quote}>
            <OglIcon name="FileText" size={15} /><span>{row.revision !== null && <>V{row.revision}, </>}{row.location}</span>
          </button>
          {!preview && row.awaiting && <OglInfoBox title="Odgovor studenta">{row.comments.at(-1)?.body}</OglInfoBox>}
          {!preview && <CommentChange thread={row} />}
          {row.awaiting && <button type="button" className={plan.link} onClick={() => follow(row.number)}>
            <OglIcon name="ListChecks" size={15} />Čeka pregled</button>}
        </div>
        {!preview && <div className={plan.acts}>
          <button type="button" className={plan.ib} aria-label="Pomakni stavku gore" disabled={!i} onClick={() => move(i, -1)}><OglIcon name="ArrowUp" /></button>
          <button type="button" className={plan.ib} aria-label="Pomakni stavku dolje" disabled={i === rows.length - 1} onClick={() => move(i, 1)}><OglIcon name="ArrowDown" /></button>
          <button type="button" className={plan.ib} aria-label="Ukloni iz nacrta" onClick={() => toggle(row.number)}><OglIcon name="X" /></button>
        </div>}
      </div>)}
      {!preview && remaining.length > 0 && <details className={plan.more}>
        <summary>Dodaj iz razgovora</summary>
        {remaining.map(({ thread }) => <OglEntry key={thread.id} icon="Plus" onClick={() => toggle(thread.number)}
          title={thread.comments[0]?.body || "Komentar " + thread.number} />)}
      </details>}
      {!preview && <label className={ogl.field}><span>Poruka uz plan</span>
        <textarea rows={2} maxLength={1600} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>}
      {!preview && <label className={ogl.field}><span>Rok za doradu</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>}
      <OglNote>{prepare ? "Nacrt je privatan do objave. U zahtjevu provjeri upute i rok prije slanja." :
        "Nacrt je privatan do objave. Zahtjev za doradu dostupan je nakon predaje rada."}</OglNote>
      {preview && documentId && revision && !incomplete && <SharedPlan onPublished={published} key={documentId + ":" + revision} documentId={documentId} role="teacher"
        draft={{ revision, items: rows.map(row => ({
          text: row.text.trim().normalize("NFC"), nodeId: row.anchor?.nodeId ?? null,
          ...(row.comments[0]?.role === "teacher" && (row.revision === null || row.revision <= revision)
            ? { threadId: row.id } : {}),
        })) }} />}
      {tooLong && <p className={ogl.error} role="status">Za zahtjev skrati upute na najviše {REVISION_TEXT_MAX} znakova.</p>}
      <div className={ogl.foot}>
        {!preview && <button type="button" className={ogl.quiet} onClick={facts}>{submitted ? "Predaja i dorada" : "Podaci o radu"}</button>}
        <button type="button" className={prepare ? ogl.soft : ogl.primary} disabled={!preview && incomplete} onClick={() => setPreview(!preview)}>
          {preview ? "Uredi" : <><OglIcon name="Eye" size={17} />Pregled za studenta</>}
        </button>
        {prepare && <button type="button" className={ogl.primary} disabled={incomplete || tooLong} onClick={() => {
          prepare({ instruction, due }); close();
        }}><OglIcon name="Check" size={17} />Pripremi zahtjev</button>}
      </div>
    </Dialog>
  </div>, document.body);
}

function PlanComment({ expand, linked, candidates, instruction, follow }: {
  expand: boolean; linked?: PlacedThread; candidates: PlacedThread[]; instruction: string; follow: (number: number) => void;
}) {
  const [selected, select] = useState("");
  const thread = (linked ?? candidates.find(entry => entry.thread.id === selected))?.thread;
  const body = thread?.comments[0]?.body;
  return <div className={s.source}>
    {!linked && <label>Komentari uz isti odlomak
      <select value={thread?.id ?? ""} onChange={event => select(event.target.value)}>
        <option value="">Odaberi za usporedbu</option>
        {candidates.map(({ thread: entry }) => <option key={entry.id} value={entry.id}>
          {entry.number}. {entry.comments[0]?.body?.slice(0, 80)}
        </option>)}
      </select>
    </label>}
    {thread && <>
      <button type="button" className={plan.sourceLink} onClick={() => follow(thread.number)}>
        <span>{linked ? "Izvorni komentar" : "Odabrani komentar"} {thread.number}{thread.revision !== null && ", V" + thread.revision}</span>
        <Icon name="file" size={16} />
      </button>
      {body?.trim().normalize("NFC") !== instruction && <div>{body}</div>}
      <CommentChange expand={expand} key={thread.id} thread={thread} />
    </>}
  </div>;
}
