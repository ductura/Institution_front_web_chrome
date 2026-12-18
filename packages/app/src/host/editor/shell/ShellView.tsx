"use client";

// WEB-2136 (paritet E): the shell's view bar for /rad: "Pisanje / Kako vidi
// nastavnik" (the teacher's view is a real second user, not a switch of this
// state: without its route the button says so), "Samo naslovi" with its banner,
// and the width of the two panels. Nothing here writes to the server.
import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { SegmentedControl } from "@ductura/ui";

import { TopBarButton, TopBarSlot, TopBarToolsSlot } from "../../../../../../src/components/editor/WorkspaceTopBar.tsx";
import { requestShortcutList } from "../../../../../../src/components/editor/commands/shortcut-definitions.ts";
import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { EditorShortcutListHost } from "../shortcuts/EditorShortcutListHost";
import { outlineOnly, setOutlineOnly, watchOutlineOnly } from "./outline-only";
import { shellHr as t } from "./messages.hr";
import styles from "./ShellView.module.css";
import prototype from "./Prototip.module.css";
import "@ductura/ui/editor-fonts.css";
import "./ogl-base.css";
import "./prototype-look.css";
import {
  DEFAULT_VIEW, markEditorLook, readWidths, shellCss, watchWidths, type ShellMode, type ShellView as View,
} from "./shell-model";
import { followEditorScale } from "./editor-scale";
import { adoptStyle } from "./adopted-style";

export type ShellViewProps = {
  /** The topBar the page already has; the view bar goes beside it. */
  readonly children?: ReactNode;
  /** Where "Kako vidi nastavnik" leads; undefined while there is no such view. */
  readonly teacherHref?: string;
  readonly writeHref?: string;
  readonly mode?: ShellMode;
  /** Whether the work can be written in; a locked work's shortcut list omits the writing keys. */
  readonly editable?: boolean;
  /** Only the live host mounts history and the editor command/shortcut handlers. */
  readonly historyAvailable?: boolean;
};

export function ShellView({ children, teacherHref, writeHref, mode = "write", editable = true, historyAvailable = true }: ShellViewProps) {
  const [state, setView] = useState<View>(DEFAULT_VIEW);
  // ED-PROTO-JEDNAKO (L3): "Samo naslovi" is one switch, shared with the ≡ in the rail's head (outline-only.ts).
  const outlineOn = useSyncExternalStore(watchOutlineOnly, outlineOnly, () => false);
  const view: View = { ...state, outlineOnly: outlineOn };
  // Like before, it lives for this page only: leaving the workspace shows the text again.
  useEffect(() => () => setOutlineOnly(false), []);
  // WEB-CSP-INLINE-STIL: the view's rules go through the CSSOM; the page policy (style-src 'self') refuses <style>.
  const css = shellCss(view);
  useLayoutEffect(() => adoptStyle(css).remove, [css]);
  useEffect(() => setView((v) => ({ ...v, widths: readWidths() })), []);
  useEffect(() => {
    const clearEditorLook = markEditorLook(document.documentElement);
    const stopScale = followEditorScale();
    const shellClass = prototype.proto;
    if (shellClass) document.body.classList.add(shellClass);
    return () => {
      if (shellClass) document.body.classList.remove(shellClass);
      stopScale();
      clearEditorLook();
    };
  }, []);
  // ED-39: the dialog "Prilagodi panel" chooses the same widths; the menu follows it.
  useEffect(() => watchWidths((widths) => setView((v) => ({ ...v, widths }))), []);
  // Typing is off while only the headings are shown: the editor is inert for that time.
  useEffect(() => {
    if (!view.outlineOnly) return;
    const editors = Array.from(document.querySelectorAll<HTMLElement>(".ProseMirror"));
    editors.forEach((e) => { e.inert = true; });
    return () => editors.forEach((e) => { e.inert = false; });
  }, [view.outlineOnly]);

  // The switch sits in the top bar after the title (prototype `.seg`); "Kako vidi nastavnik" is a link while there is a view to go to.
  const teacherLabel = <><span className={styles.wide}>{t.teacher}</span><span className={styles.narrow}>{t.teacherShort}</span></>;
  const slot = (
    <>
      <div data-shell-mode={mode} className={styles.mode}>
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
        {/* PIL-D8-PRECACI (P-D8): the shortcut list; the bar's "Prečaci" button (below), Prikaz, Ctrl+/ or "?" outside a text field open it. */}
        {mode === "write" && historyAvailable && <EditorShortcutListHost editable={editable} />}
      </div>
      {view.outlineOnly ? (
        <p role="status" className={styles.banner}>{t.outlineBanner}{" "}
          <button type="button" onClick={() => setOutlineOnly(false)}>{t.outlineResume}</button></p>
      ) : null}
    </>
  );
  // The prototype's header has "Povijest" and "Prečaci" (nf2.js header(), `.nf2h`), right after the view switch: the same actions
  // as Prikaz and the layout menu ("Povijest i usporedba", the one shortcut list).
  const tools = mode === "write" && historyAvailable ? (
    <>
      <TopBarButton title="Povijest i usporedba" icon="history" onClick={() => requestWorkHistory()}>Povijest</TopBarButton>
      <TopBarButton title="Prečaci (Ctrl+/)" icon="keys" onClick={() => requestShortcutList()}>Prečaci</TopBarButton>
    </>
  ) : null;
  // The prototype's header has no layout menu of its own: "Samo naslovi" is the ≡ in the rail's head (LeftPanel), the widths
  // are in "Prilagodi panel" (rail.js 128, right.js 170), the page estimate and the legend are in Prikaz (toolbar2.js 124),
  // the file import is in Umetni, and the rules are in Prikaz.
  return (
    <>
      <TopBarSlot.Provider value={slot}>
        <TopBarToolsSlot.Provider value={tools}>{children}</TopBarToolsSlot.Provider>
      </TopBarSlot.Provider>
    </>
  );
}
