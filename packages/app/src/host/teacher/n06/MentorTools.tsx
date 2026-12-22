"use client";

import { Dialog } from "@ductura/ui";
import { createContext, useContext, useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { OglEntry, OglScope, OglIcon } from "@/components/editor/ogl-dialog/parts";
import type { LiveTextDocument } from "@/components/teacher/comment-place";
import type { Facts } from "./model";
import { goToHeading } from "./WorkOutline";
import { MentorStats } from "./MentorStats";
import { MentorLibrary } from "./MentorLibrary";
import { MentorHelp } from "./MentorHelp";
import MentorExport from "./MentorExport";
import s from "./mentor-tools.module.css";

const entries = {
  notes: ["Privatne bilješke", "PenLine"],
  templates: ["Predlošci komentara", "Copy"],
  stats: ["Statistika rada", "Columns2"],
  export: ["Izvoz i ispis", "FileDown"],
  instructions: ["Upute nastavnika", "FileText"],
  requirements: ["Zahtjevi rada", "ListChecks"],
  guide: ["Vodič kroz rad", "Info"],
  shortcuts: ["Tipkovni prečaci", "SlidersHorizontal"],
} as const;
type Page = keyof typeof entries | "menu";
type Props = {
  documentId: string; facts: Facts; title?: string;
  edition: "live" | number;
  manuscript: RefObject<HTMLElement | null>;
  hidePanel?: () => void;
};
export const MentorContent = createContext<{
  doc: LiveTextDocument | null; insert?: (text: string) => void;
}>({ doc: null });

export function MentorButton({ open }: { open: () => void }) {
  return <button type="button" className={s.open} aria-haspopup="dialog" data-mentor-tools-trigger="" onClick={open}>
    <OglIcon name="SlidersHorizontal" />Mentorski alati<OglIcon name="ChevronRight" size={16} />
  </button>;
}

export function useMentorTools(active: boolean, documentId: string) {
  const [state, set] = useState<{ id: string; page: Page } | null>(null);
  const show = (page: Page | null) => set(page ? { id: documentId, page } : null);
  useEffect(() => {
    if (!active) { set(null); return; }
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || document.querySelector("dialog[open]")) return;
      if (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable=true],[role=textbox]")) return;
      if (e.key === "/" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        set({ id: documentId, page: "shortcuts" });
      }
    }
    function focusedQuestionMark(e: KeyboardEvent) {
      if (e.key !== "?" || e.defaultPrevented || e.repeat || e.isComposing ||
          e.ctrlKey || e.metaKey || e.altKey || !(e.target instanceof Element) ||
          e.target !== document.activeElement || !e.target.matches("button[data-mentor-tools-trigger]") ||
          document.querySelector("dialog[open]")) return;
      // Give the focused control priority over the shared shell's bubbling shortcut.
      e.preventDefault();
      set({ id: documentId, page: "shortcuts" });
    }
    document.addEventListener("keydown", focusedQuestionMark, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", focusedQuestionMark, true);
      document.removeEventListener("keydown", key);
    };
  }, [active, documentId]);
  return { page: active && state?.id === documentId ? state.page : null, show };
}

export function MentorTools({ documentId, title, facts, edition, manuscript, hidePanel, page, show }: Props & ReturnType<typeof useMentorTools>) {
  const { doc, insert } = useContext(MentorContent);
  const close = () => show(null);
  const jump = (id: string) => {
    close();
    hidePanel?.();
    const drawer = document.querySelector<HTMLDialogElement>('dialog[open][data-drawer-side="right"]');
    drawer?.dispatchEvent(new Event("cancel", { cancelable: true }));
    requestAnimationFrame(() => { if (manuscript.current) goToHeading(manuscript.current, id); });
  };
  return <>
    <MentorLibrary documentId={documentId} open={page === "notes" || page === "templates" ? page : null} onClose={close} onInsert={insert} />
    {page && page !== "notes" && page !== "templates" && createPortal(
      <div data-editor-look="" className={s.scope}>
        <Dialog open sheet key={page} title={page === "menu" ? "Mentorski alati" : entries[page][0]} onClose={close}>
          <OglScope />
          {page === "menu" ? (Object.keys(entries) as (keyof typeof entries)[]).map(name =>
            <OglEntry key={name} title={entries[name][0]} icon={entries[name][1]} onClick={() => show(name)} />)
            : page === "stats" ? <MentorStats doc={doc} jump={jump} onRules={() => show("requirements")} />
            : page === "export" ? <MentorExport documentId={documentId} title={title} facts={facts} edition={edition} reviewDocument={doc} />
            : <MentorHelp facts={facts} topic={page} submitted={edition !== "live"} />}
        </Dialog>
      </div>, document.body)}
  </>;
}
