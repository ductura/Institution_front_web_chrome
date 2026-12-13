"use client";

import { Dialog, ThemeSwitch } from "@ductura/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SummaryOutcome } from "@/client/process-summary";
import { SheetThemeSwitch } from "@/components/shell/SheetFrame";
import { useSheetTheme } from "@/components/shell/useSheetTheme";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import type { TextAnchor } from "@/domain/collaboration";
import { useNarrow } from "../work/review/CardTable";
import type { Context } from "../work/review/model";
import type { OutlineEntry } from "./outline-model";
import { isSubmitted, type Facts } from "./model";
import { workFrameMessages as t } from "./messages.hr";
import { BrandMark, Icon } from "./StudioIcons";
import StudioPaper from "./StudioPaper";
import StudioRail from "./StudioRail";
import StudioDialog from "./StudioDialog";
import MarginMap from "./MarginMap";
import s from "./studio.module.css";

export type StudioSlots = {
  comments?: ReactNode; connection?: ReactNode; changes?: ReactNode;
  placed?: readonly PlacedThread[]; selection?: TextAnchor | null;
};

type Props = StudioSlots & {
  facts: Facts; context: Context | null; outline: readonly OutlineEntry[]; summary: SummaryOutcome | null;
  workHref: string; backHref: string; details: ReactNode; banners: ReactNode; aside: ReactNode;
  below: ReactNode; status: ReactNode; timeline: ReactNode; children: ReactNode;
};

type Tool = "studio" | "search" | "appearance" | "comments" | "mentor" | "tools" | "changes" | "timeline" | "sources" | "facts";
const shortDate = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb" });

/** The same document and forms stay mounted across all reading modes, including on a phone. */
export default function StudioFrame({ facts, context, outline, summary, workHref, backHref, details, banners,
  aside, below, status, timeline, children, comments, changes, connection, placed = [], selection }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const manuscript = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<"search" | "appearance" | "studio" | "plan" | null>(null);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [host, setHost] = useState(false);
  const [focus, setFocus] = useState(false);
  const [preview, setPreview] = useState(false);
  const [scale, setScale] = useState(100);
  const narrow = useNarrow("(max-width: 1050px)");
  const paper = useSheetTheme();
  const submitted = isSubmitted(facts);
  const receipt = submitted ? facts.receipt : null;
  const open = placed.filter(({ thread }) => thread.state !== "resolved");
  const close = () => setDialog(null);
  const hide = () => setDrawer(null);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setDialog("search");
      } else if (event.key === "Escape") {
        if (drawer) hide();
        else { setPreview(false); setFocus(false); }
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [drawer]);

  useEffect(() => {
    if (!narrow) hide();
  }, [narrow]);

  function reveal(tool: Tool, number?: number) {
    hide();
    if (tool === "studio" || tool === "appearance" || tool === "search") return setDialog(tool);
    close();
    setFocus(false);
    setPreview(false);
    if (narrow && ["comments", "mentor", "tools", "sources"].includes(tool)) setDrawer("right");
    requestAnimationFrame(() => {
      const area = root.current?.querySelector<HTMLElement>(`[data-tool="${tool}"]`);
      if (!area) return;
      if (tool === "changes") area.querySelector<HTMLButtonElement>(":scope > button")?.click();
      if (tool === "tools") area.querySelector("details")?.setAttribute("open", "");
      area.scrollIntoView({ block: "start" });
      area.focus({ preventScroll: true });
      if (tool === "comments" && number !== undefined) {
        area.querySelector("[data-studio-comments]")?.dispatchEvent(new CustomEvent("studio-thread", { detail: number }));
      }
    });
  }

  useEffect(() => {
    if (!selection || preview || focus) return;
    if (narrow) setDrawer("right");
    panel.current?.querySelector("form[aria-labelledby]")?.scrollIntoView?.({ block: "nearest" });
  }, [selection, narrow, preview, focus]);

  const zoom = <div className={s.zoom}>
    <button aria-label="Smanji tekst" disabled={scale <= 80} onClick={() => setScale(scale - 10)}><Icon name="minus" size={16} /></button>
    <button aria-label="Vrati na 100 %" onClick={() => setScale(100)}>{scale} %</button>
    <button aria-label="Povećaj tekst" disabled={scale >= 160} onClick={() => setScale(scale + 10)}><Icon name="plus" size={16} /></button>
  </div>;
  const reading = focus || preview;
  const focusLabel = reading ? "Izađi iz čitanja" : "Čitaj bez bočnih ploča";
  return (
    <div ref={root} className={s.frame} data-focus={reading} data-host={host} data-collapsed={collapsed} data-drawer={drawer}>
      <header className={s.header}>
        <div className={s.identity}>
          <button className={s.mobile} aria-label="Sadržaj i alati" onClick={() => { setFocus(false); setPreview(false); setDrawer("left"); }}><Icon name="menu" /></button>
          <button className={s.brand} aria-label="Ductura, glavna navigacija" aria-expanded={host} onClick={() => setHost(!host)}>
            <BrandMark /><span>Ductura</span>
          </button>
        </div>
        <nav className={s.tabs} aria-label={t.linksLabel}>
          <button aria-current="page" onClick={() => { hide(); scroll.current?.scrollTo(0, 0); }}><Icon name="file" />Pregled</button>
          {submitted && <a aria-label={t.linkCompare} href={workHref + "/usporedba"}><Icon name="compare" />Usporedba</a>}
          <a href={workHref + "/reprodukcija"}><Icon name="play" />{t.linkReplay}</a>
        </nav>
        <div className={s.actions}>
          <button className={s.studio} onClick={() => reveal("studio")}><Icon name="studio" />Studio</button>
          <button className={s.preview} aria-label={preview ? "Nastavnički prikaz" : "Prikaz studenta"} aria-pressed={preview}
            onClick={() => { setFocus(false); setPreview(!preview); hide(); }}>
            <Icon name="eye" /><span>{preview ? "Nastavnički prikaz" : "Prikaz studenta"}</span>
          </button>
          <button className={s.plan} onClick={() => setDialog("plan")}><Icon name="plan" />Plan <span>dorade</span>
            {open.length > 0 && <b>{open.length}</b>}</button>
        </div>
      </header>
      <div className={s.workspace}>
        <div className={s.rail}>
          <StudioRail studentName={facts.studentName} context={context} outline={outline} workHref={workHref}
            summary={summary} placed={placed} backHref={backHref} onTool={reveal} onClose={hide} search={dialog === "search"}
            closeSearch={close} manuscript={manuscript} />
        </div>
        <div className={s.stage} inert={narrow && drawer !== null}>
          <div className={s.toolbar}>
            <button className={s.desktop} disabled={reading} aria-label={collapsed ? "Pokaži sadržaj" : "Sakrij sadržaj"}
              onClick={() => setCollapsed(!collapsed)}><Icon name="panel" /></button>
            <button className={s.version} onClick={() => reveal("facts")}>
              <i />{receipt ? "Verzija " + receipt.version : submitted ? t.submittedAt : facts.state === "ceka" ? "Na čekanju" : t.stampLive}
              {receipt && <small>Predano {shortDate.format(new Date(receipt.submittedAt))}</small>}<Icon name="down" size={15} />
            </button>
            <div className={s.spacer} />
            <button className={s.mobile} aria-label="Pronađi u radu" onClick={() => reveal("search")}><Icon name="find" /></button>
            {!narrow && zoom}
            <button aria-label="Izgled lista i sučelja" onClick={() => reveal("appearance")}><Icon name="theme" /></button>
            <button aria-label={focusLabel} title={focusLabel} onClick={() => { setFocus(!reading); setPreview(false); hide(); }}>
              <Icon name={reading ? "shrink" : "focus"} />
            </button>
          </div>
          <div className={s.scroll} ref={scroll} role="region" aria-label={t.sheetLabel} tabIndex={0}>
            {banners}
            {preview && <p className={s.notice}>Prikaz teksta bez nastavničkih alata. I dalje ste prijavljeni kao nastavnik.</p>}
            {changes && <div hidden={preview} tabIndex={-1} data-tool="changes" className={s.ribbon}>{changes}</div>}
            <div ref={manuscript}>
              <StudioPaper context={context} studentName={facts.studentName} scale={scale} dark={paper === "dark"}>{children}</StudioPaper>
            </div>
            <div className={s.info} hidden={preview}>
              <div data-tool="facts" tabIndex={-1}>{connection}{details}{status}</div>
              <div data-tool="timeline" tabIndex={-1}>{timeline}</div>
            </div>
          </div>
          {!reading && <MarginMap scroll={scroll} manuscript={manuscript} placed={placed} onSelect={(n) => reveal("comments", n)} />}
        </div>
        {drawer && narrow && <button className={s.shade} aria-label="Natrag na rad" onClick={hide} />}
        <div className={s.panel} ref={panel} inert={narrow && drawer !== "right"}>
          <aside aria-label="Alati pregleda">
            {narrow && <button className={s.close} onClick={hide} aria-label="Zatvori ploču"><Icon name="close" /></button>}
            <div data-tool="comments" tabIndex={-1}>{comments}</div>
            <div data-tool="mentor" tabIndex={-1} className={s.mentor}>{aside}</div>
          </aside>
          {below != null && <div data-tool="sources" tabIndex={-1} className={s.sources}>{below}</div>}
        </div>
      </div>
      {!reading && <div className={s.dock}>
        <button onClick={() => reveal("comments")}><Icon name="chats" />Komentari <b>{open.length}</b></button>
        <button onClick={() => reveal("mentor")}>Alati mentora</button>
        <button aria-label="Alati pregleda" onClick={() => reveal("tools")}><Icon name="plus" /></button>
      </div>}
      {dialog === "appearance" && <Dialog open title="Prikaz" onClose={close}>
        <ThemeSwitch showLabel /><SheetThemeSwitch />{narrow && zoom}
      </Dialog>}
      {dialog === "plan" && <Dialog open title="Plan dorade" onClose={close}>
        <p>Otvoreni komentari uz rad</p>
        <div className={s.tasks}>
          {open.length === 0 && <p>Nema otvorenih komentara.</p>}
          {open.map(({ thread }) => <button key={thread.id} onClick={() => reveal("comments", thread.number)}>
            <b>{thread.number}</b>{thread.comments[0]?.body}</button>)}
          <button onClick={() => reveal("facts")}>{submitted ? "Predaja i dorada" : "Podaci o radu"} <Icon name="right" /></button>
        </div>
      </Dialog>}
      {dialog === "studio" && <StudioDialog workHref={workHref} submitted={submitted} title={context?.title}
        version={receipt?.version} onClose={close} onTool={reveal} />}
    </div>
  );
}
