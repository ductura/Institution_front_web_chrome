"use client";

// WEB-2136 (paritet E): the shell's view bar for /rad: "Pisanje / Kako vidi
// nastavnik" (the teacher's view is a real second user, not a switch of this
// state: without its route the button says so), "Samo naslovi" with its banner,
// and the width of the two panels. Nothing here writes to the server.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, SegmentedControl } from "@ductura/ui";

import { TopBarSlot } from "../../../../../../src/components/editor/WorkspaceTopBar.tsx";
import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { dialogOffered, EDITOR_DIALOGS, requestDialog, type EditorDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { workHistoryHr } from "../work-history/messages.hr";
import { importHostHr } from "../import/messages.hr";
import { marksHr } from "../marks/messages.hr";
import { keepPageEstimate, readPageEstimate, watchPageEstimate } from "../marks/page-estimate";
import { rulesHr } from "../rules/messages.hr";
import { EditorShortcutListHost } from "../shortcuts/EditorShortcutListHost";
import { outlineOnly, setOutlineOnly, watchOutlineOnly } from "./outline-only";
import { shellHr as t } from "./messages.hr";
import styles from "./ShellView.module.css";
import prototype from "./Prototip.module.css";
import "./prototype-look.css";
import {
  DEFAULT_VIEW, keepWidths, markEditorLook, readWidths, shellCss, watchWidths, WIDTH_KEYS, withWidth, type ShellMode, type ShellView as View, type Side,
} from "./shell-model";

/** Each dialog's entry says what its own button said before (ED-60). */
const DIALOG_LABEL: Record<EditorDialog, string> = { import: importHostHr.open, rules: rulesHr.open, marks: marksHr.legend.open };

export type ShellViewProps = {
  /** The topBar the page already has; the view bar goes beside it. */
  readonly children?: ReactNode;
  /** Where "Kako vidi nastavnik" leads; undefined while there is no such view. */
  readonly teacherHref?: string;
  readonly writeHref?: string;
  readonly mode?: ShellMode;
  /** Whether the work can be written in; a locked work's shortcut list omits the writing keys. */
  readonly editable?: boolean;
};

export function ShellView({ children, teacherHref, writeHref, mode = "write", editable = true }: ShellViewProps) {
  const [state, setView] = useState<View>(DEFAULT_VIEW);
  // ED-PROTO-JEDNAKO (L3): "Samo naslovi" is one switch, shared with the ≡ in the rail's head (outline-only.ts).
  const outlineOn = useSyncExternalStore(watchOutlineOnly, outlineOnly, () => false);
  const view: View = { ...state, outlineOnly: outlineOn };
  // Like before, it lives for this page only: leaving the workspace shows the text again.
  useEffect(() => () => setOutlineOnly(false), []);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setView((v) => ({ ...v, widths: readWidths() })), []);
  useEffect(() => {
    const clearEditorLook = markEditorLook(document.documentElement);
    const shellClass = prototype.proto;
    if (shellClass) document.body.classList.add(shellClass);
    return () => {
      if (shellClass) document.body.classList.remove(shellClass);
      clearEditorLook();
    };
  }, []);
  // ED-39: the dialog "Prilagodi panel" chooses the same widths; the menu follows it.
  useEffect(() => watchWidths((widths) => setView((v) => ({ ...v, widths }))), []);
  const [pagesOn, setPagesOn] = useState(false);
  useEffect(() => { setPagesOn(readPageEstimate()); return watchPageEstimate(setPagesOn); }, []);
  // Typing is off while only the headings are shown: the editor is inert for that time.
  useEffect(() => {
    if (!view.outlineOnly) return;
    const editors = Array.from(document.querySelectorAll<HTMLElement>(".ProseMirror"));
    editors.forEach((e) => { e.inert = true; });
    return () => editors.forEach((e) => { e.inert = false; });
  }, [view.outlineOnly]);

  const pick = (side: Side, size: (typeof WIDTH_KEYS)[number]) => {
    const next = withWidth(view, side, size);
    setView(next);
    keepWidths(next.widths);
  };
  // The switch sits in the top bar after the title (prototype `.seg`); "Kako vidi nastavnik" is a link while there is a view to go to.
  const teacherLabel = <><span className={styles.wide}>{t.teacher}</span><span className={styles.narrow}>{t.teacherShort}</span></>;
  const slot = (
    <>
      <div data-shell-mode={mode} style={{ display: "contents" }}>
        {teacherHref === undefined ? (
          <>
            <span id="shell-teacher-note" className={styles.note}>{t.teacherUnavailable}</span>
            <SegmentedControl label={t.modeLabel} value={mode}
              options={[
                { value: "write", label: t.write },
                { value: "teacher", label: teacherLabel, ariaLabel: t.teacher, disabled: true, title: t.teacherUnavailable },
              ]} />
          </>
        ) : (
          <SegmentedControl label={t.modeLabel} value={mode}
            options={[
              { value: "write", label: t.write, href: writeHref },
              { value: "teacher", label: teacherLabel, ariaLabel: t.teacher, href: mode === "write" ? teacherHref : undefined },
            ]} />
        )}
        {/* ED-PROTO-JEDNAKO (H1): the prototype's bar has no Povijest, Prečaci, sheet colour or Predaja rada. Povijest rada and
            Prečaci are in Prikaz (and Povijest in the layout menu below), the sheet's colour in Prikaz, Predaja rada in the work tab. */}
        {/* PIL-D8-PRECACI (P-D8): the shortcut list (no button here), from Prikaz, Ctrl+/ or "?" outside a text field. */}
        {mode === "write" && <EditorShortcutListHost editable={editable} />}
      </div>
      {/* Read again on every opening: a dialog is offered only while its host can open it. */}
      {mode === "write" && <details className={styles.view} data-shell-layout="" onToggle={(event) => setMenuOpen(event.currentTarget.open)}>
        <summary>{t.viewMenu} ▾</summary>
        <div className={styles.menu}>
          <div className={styles.group}>
            <Button tone="quiet" size="small" aria-pressed={view.outlineOnly} title={t.outlineOnlyTitle}
              onClick={() => setOutlineOnly(!outlineOn)}>{t.outlineOnly}</Button>
            <Button tone="quiet" size="small" aria-haspopup="dialog" onClick={() => requestWorkHistory()}>{workHistoryHr.title}</Button>
            {/* ED-126: estimated page starts in the gutter, kept in this browser. */}
            <Button tone="quiet" size="small" aria-pressed={pagesOn} title={marksHr.pages.title}
              onClick={() => keepPageEstimate(!pagesOn)}>{marksHr.pages.toggle}</Button>
            {/* ED-60: the dialogs the prototype opens from a menu; under the shell nothing is drawn. */}
            {menuOpen ? EDITOR_DIALOGS.filter(dialogOffered).map((name) => (
              <Button key={name} tone="quiet" size="small" aria-haspopup="dialog"
                onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); requestDialog(name); }}>{DIALOG_LABEL[name]}</Button>
            )) : null}
          </div>
          {(["rail", "panel"] as const).map((side) => (
            <div key={side} className={styles.group} role="group" aria-label={`${t.widthsLabel}: ${t[side]}`}>
              <span>{t[side]}</span>
              <div className={styles.row}>
                {WIDTH_KEYS.map((size) => (
                  <Button key={size} tone="quiet" size="small" aria-pressed={view.widths[side] === size} onClick={() => pick(side, size)}>{t.width[size]}</Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </details>}
      {view.outlineOnly ? (
        <p role="status" className={styles.banner}>{t.outlineBanner}{" "}
          <button type="button" onClick={() => setOutlineOnly(false)}>{t.outlineResume}</button></p>
      ) : null}
    </>
  );
  return (
    <>
      <style>{shellCss(view)}</style>
      <TopBarSlot.Provider value={slot}>{children}</TopBarSlot.Provider>
    </>
  );
}
