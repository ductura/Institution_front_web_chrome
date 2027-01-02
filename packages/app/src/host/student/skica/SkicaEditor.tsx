"use client";

// A skica opens in the editor's own frame (top bar, tools, contents, paper, status bar; the same schema and `manuscript`
// text), but with no Mentor, no comments, no sync and no predaja: it is a blank work on this device only. How it was
// written is not recorded, and the page says so.
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { Button } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema.ts";
import { isFindReplaceTransaction } from "../../../../../editor-core/src/editor/source";
import { appHref } from "../../../../../../src/components/index.ts";
import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import EditorCommands from "../../../../../../src/components/editor/commands/EditorCommands";
import helpStyles from "../../../../../../src/components/editor/help/EditorHelp.module.css";
import layout from "../../../../../../src/components/editor/layout/Layout.module.css";
import { BareEditorProvider } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { trackManuscriptEntry } from "../../../../../../src/components/editor/manuscript-entry";
import StatusBar from "../../../../../../src/components/editor/StatusBar";
import { ReadingSlot, SavedMark, WorkspaceHeader, WorkspaceModes } from "../../../../../../src/components/editor/WorkspaceTopBar";
import { SheetChapterAction } from "../../../../../../src/components/editor/layout-prefs/LeftPanel";
import type { PanelGroup } from "../../../../../../src/components/editor/layout-prefs/RightPanel";
import { CoverCardMount } from "../../../../../../src/components/editor/pages/cover-card-mount";
import { useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import { useSheetEsc } from "../../../../../../src/components/editor/use-sheet-esc";
import { snapshotWords } from "./words";
import type { CommitFix } from "../../editor/fix-checkpoint/fix-checkpoint";
import { PregledGroup } from "../../editor/right/PregledGroup";
import { StartWorkHost } from "../../editor/left/LeftSectionsHost";
import { ExportDialog } from "../../editor/ogl-alati/ExportDialog";
import { ShellView } from "../../editor/shell/ShellView";
import { StatusTools } from "../../editor/status/StatusTools";
import { StatusZoom } from "../../editor/status/StatusZoom";
import { StudentToolbar } from "../../editor/toolbar/StudentToolbar";
import { StudentWorkFrame } from "../work/StudentWorkFrame";
import { skicaText as t } from "./messages.hr";
import { SkicaSaver, type SaveState } from "./saver.ts";
import { TitleField } from "./TitleField";
import styles from "./Skica.module.css";
import type { SkicaDoc, SkicaStore } from "./store.ts";

type Props = { store: SkicaStore; id: string; base: string; onOpen: (id: string) => void; now?: () => number };

const contentOf = (text: string | null): never => {
  try { return (text === null ? "" : JSON.parse(text)) as never; } catch { return "" as never; }
};

export function SkicaEditor(props: Props) {
  const { store, id, base } = props;
  const [doc, setDoc] = useState<SkicaDoc | null | "loading" | "failed">("loading");
  useEffect(() => {
    let live = true;
    store.read(id).then((read) => { if (live) setDoc(read); }, () => { if (live) setDoc("failed"); });
    return () => { live = false; };
  }, [store, id]);

  if (doc !== null && typeof doc === "object") return <Sheet {...props} doc={doc} />;
  return (
    <div className={styles.page} data-skica-editor="">
      <p className={styles.back}><a href={appHref(base, "/student/moji-zadaci")}>{t.back}</a></p>
      {doc === "loading" ? <p role="status">{t.loading}</p>
        : doc === "failed" ? <p role="alert">{t.unavailable}</p>
        : <p role="status">{t.notFound}</p>}
    </div>
  );
}

/** Nothing here belongs to an assignment: no mentor, no comments and no sources kept on the server. */
const GROUPS: readonly PanelGroup[] = ["review", "work"];
/** The version of `createEditorExtensionsV4`, which the tools read to offer what the document can hold. */
const SCHEMA_VERSION = 4;
/** Commands of "Svi alati" that belong to a work from an assignment: its mentor, submission, history, sources and plan. */
const ASSIGNMENT_COMMANDS: ReadonlySet<string> = new Set([
  "tab:sources", "tab:comments", "tab:work", "tab:assistant", "cite", "newSource", "comment", "nextComment", "prevComment", "nextChange", "prevChange",
  "noteSelf", "docx", "print", "aiDeclaration", "importText", "textHelp", "defenceSkeleton",
  ...["lekta", "facts", "rules", "history", "compare", "submit", "rehearsal", "visibility", "role", "plan", "minutes", "library", "planner",
    "changes", "origin", "duplicate", "editWork", "importBib", "bibliography", "importDoc", "panels"].map((id) => `sample:${id}`),
]);

const PROBLEM = { full: t.full, unavailable: t.saveUnavailable, conflict: t.conflict, gone: t.gone } as const;

function Sheet({ store, id, base, doc, onOpen, now = Date.now }: Props & { doc: SkicaDoc }) {
  const host = useRef<HTMLDivElement>(null);
  const saver = useRef<SkicaSaver | null>(null);
  const read = useRef<() => { title: string; text: string }>(() => ({ title: doc.title, text: doc.text ?? "" }));
  const titleNow = useRef(doc.title);
  const [title, setTitle] = useState(doc.title);
  const [state, setState] = useState<SaveState>("saved");
  const [copyFailed, setCopyFailed] = useState(false);
  // R-139: the text before the last fix or change of many places at once (replace all, fix all), and whether the device kept it.
  const [before, setBefore] = useState<{ text: string; stored: boolean } | null>(doc.before === undefined ? null : { text: doc.before, stored: true });
  const [restored, setRestored] = useState(false);
  const [live, setLive] = useState<Editor | null>(null);
  const [reading, setReading] = useState(false);
  const words = useEditorRead(live, snapshotWords, 0);
  const leaveReading = useCallback(() => setReading(false), []);
  useSheetEsc(live, reading, leaveReading);
  const keep = useCallback(async (transaction: Transaction) => {
    const text = JSON.stringify(transaction.before.toJSON());
    setRestored(false);
    setBefore({ text, stored: true });
    if (!await store.keepBefore(id, text)) setBefore({ text, stored: false });
  }, [store, id]);
  // One fix of one place looks like a replace by the student, so it is told apart here, where the tool asks for it.
  const fix = useCallback<CommitFix>(async (transaction, current) => {
    if (!live || !current()) return { applied: false };
    if (transaction.steps.length < 2) void keep(transaction);
    live.view.dispatch(transaction);
    return { applied: true };
  }, [live, keep]);
  useEffect(() => { if (live && !live.isDestroyed) live.setEditable(!reading, false); }, [live, reading]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const editor = new Editor({
      element,
      extensions: createEditorExtensionsV4(),
      content: contentOf(doc.text),
      injectCSS: false,
      editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": t.textLabel, class: "manuscript" } },
    });
    read.current = () => ({ title: titleNow.current, text: JSON.stringify(editor.getJSON()) });
    const own = new SkicaSaver(store, id, doc.rev, () => read.current(), now, setState);
    saver.current = own;
    // "update", not "transaction": the ids the editor gives to blocks as it opens are no edit, and must not save over another tab.
    editor.on("update", () => own.changed());
    editor.on("transaction", ({ transaction }) => {
      if (!transaction.docChanged || transaction.steps.length < 2 || !isFindReplaceTransaction(transaction)) return;
      void keep(transaction);
    });

    const stopEntry = trackManuscriptEntry(editor.view.dom);
    setLive(editor);

    // Back in this tab with nothing unsaved: show what another tab saved meanwhile, instead of a conflict on the next key.
    const refresh = async () => {
      if (!own.clean) return;
      const newer = await store.read(id).catch(() => null);
      if (!newer || newer.rev <= own.revision || !own.clean || editor.isDestroyed) return;
      editor.commands.setContent(contentOf(newer.text), { emitUpdate: false });
      titleNow.current = newer.title;
      setTitle(newer.title);
      own.adopt(newer.rev);
    };
    const visibility = () => void (document.visibilityState === "hidden" ? own.flush() : refresh());
    const leave = () => void own.flush();
    const ask = (event: BeforeUnloadEvent) => {
      void own.flush();
      if (own.failed) event.preventDefault();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", refresh);
    window.addEventListener("pagehide", leave);
    window.addEventListener("beforeunload", ask);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("beforeunload", ask);
      stopEntry();
      setLive(null);
      void own.flush();
      editor.destroy();
    };
  }, [store, id, doc, now, keep]);

  const saveAsNew = async () => {
    const { title: name, text } = read.current();
    const made = await store.create(now(), name, text);
    if (made.kind === "created") onOpen(made.id);
    else setCopyFailed(true);
  };
  const restore = () => {
    if (!live || live.isDestroyed || !before) return;
    // A step of its own, so one "Poništi" brings back what is on the sheet now.
    live.view.dispatch(closeHistory(live.state.tr));
    live.commands.setContent(contentOf(before.text), { emitUpdate: true });
    setRestored(true);
  };
  const problem = state === "saved" || state === "waiting" ? null : state;
  const elsewhere = problem === "conflict" || problem === "gone";

  const shown = title.trim() === "" ? t.untitled : title;
  const said = state === "saved" ? t.saved : t.waiting;
  const header = (
    <WorkspaceHeader title={shown} backHref={appHref(base, "/student/moji-zadaci")} backLabel={t.back} barLabel={t.barLabel} tabsLabel={t.tabsLabel}
      tabs={<WorkspaceModes readOnly={false} end={null} />}
      actions={problem ? undefined : <SavedMark text={said} dot={state === "saved" ? "ok" : "saving"} />} />
  );
  return (
    <BareEditorProvider editor={live}>
    <ReadingSlot.Provider value={live ? { active: reading, change: setReading } : null}>
      <StudentWorkFrame base={base} title={shown}
        titleField={<TitleField value={title} readOnly={reading} onChange={(next) => {
          titleNow.current = next;
          setTitle(next);
          saver.current?.changed();
        }} onEnter={() => { live?.commands.focus("start"); }} />}
        byline={{ kind: t.kind }} header={<ShellView historyAvailable={false}>{header}</ShellView>}
        tools={<EditorCommands omit={ASSIGNMENT_COMMANDS}>{(commandTrigger, openCommands) => <>
          {reading && <button className={layout.resume} type="button" onClick={leaveReading}>{t.leaveReading}</button>}
          <div className={helpStyles.toolbar} data-student-tools="">
            <StudentToolbar workPartsKey={`ductura.editor.work-parts:skica:${id}`} confirmedWorkSchemaVersion={SCHEMA_VERSION} personal
              openCommands={openCommands} trailingTools={commandTrigger} />
          </div>
        </>}</EditorCommands>}
        status={<StatusBar save={null} idleText={said} length={{ words, range: null }} zoom={<><StatusZoom /><StatusTools onExport={() => { requestDialog("export"); }} /></>} />}
        rightSections={{
          commentsAvailable: false,
          review: <PregledGroup editor={live} documentId={id} personal commitPersonal={fix} />,
          work: <CoverCardMount editor={live} schemaVersion={SCHEMA_VERSION} readOnly={false} />,
        }} rightGroups={GROUPS}>
        <div className={styles.intro} data-skica-editor="">
          <p className={styles.note}>{t.localNote} {t.historyNote}</p>
          {problem ? null : <p className={styles.said} role="status" data-skica-state={state}>{said}</p>}
          {restored ? <p className={styles.note} role="status">{t.restored}</p> : before && !reading && (
            <div className={styles.before} data-skica-before="">
              <p className={styles.note} role="status">{before.stored ? t.beforeKept : t.beforeUnstored}</p>
              <Button tone="secondary" title={t.restoreHint} onClick={restore}>{t.restore}</Button>
            </div>
          )}
          {problem && (
            <div className={styles.problem} role="alert" data-skica-problem={problem}>
              <p>{PROBLEM[problem]}</p>
              {copyFailed && elsewhere && <p>{t.createFailed}</p>}
              <Button tone="secondary" onClick={() => void (elsewhere ? saveAsNew() : saver.current?.flush())}>{elsewhere ? t.saveAsNew : t.retry}</Button>
            </div>
          )}
        </div>
        <div ref={host} className={styles.text} />
        {!reading && <SheetChapterAction />}
        <ExportDialog title={shown} saved={false} />
        <StartWorkHost workId={id} />
      </StudentWorkFrame>
    </ReadingSlot.Provider>
    </BareEditorProvider>
  );
}
