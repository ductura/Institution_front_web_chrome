"use client";

// WEB-V13-UREDNIK: the work page of a slides work, mounted by host/student/WorkEditorPage.tsx
// (one branch on the kind). WEB-V13-DNEVNIK-SINKRONIZACIJA: the document now comes
// from the slides session (journal and evidence, sync/use-slides-session.ts): the
// journal's own document, saved on the device and sent to the server, with the
// status bar claiming only the state the session reached. A second tab, an
// unreadable kind, a missing sign-in and a sticky state each have their own card;
// none of them is shown as "no data". F4-V13-R03: under the editor, "Preuzmi .pptx" and "Preuzmi PDF" (the
// WEB-V13-IZVOZ buttons), on only while the session holds a verified receipt for the state shown.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { SavedVersions } from "../../shared/revision-playback/SavedVersions";
import { Button, Card, Dialog, DiffView } from "@ductura/ui";
import { createPortal } from "react-dom";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";
import { OglEntry, OglInfoBox, OglScope, oglStyles } from "../../../../../../src/components/editor/ogl-dialog/parts";
import styles from "../../../../../../src/components/editor/UndeliveredDialog.module.css";
import { canonicalizeJcs } from "../../../../../editor-core/src/document/forensics/jcs";
import type { Slide } from "../../../../../editor-core/src/slides/model.ts";
import type { SlidesOffer } from "../sync/slides-saver.ts";
import { fill, layoutLabels, slotLabels, slidesEditorText } from "./messages.hr.ts";
import { goToSignIn } from "../../../../../../src/client/api.ts";
import { appHref } from "../../../../../../src/components/shell/nav.ts";
import { useHost } from "../../context";
import { LoadAlert } from "../../states/States";
import EditorPage from "../../../../../../src/components/editor/EditorPage.tsx";
import StatusBar, { type StatusSave } from "../../../../../../src/components/editor/StatusBar.tsx";
import { SlideEditor, type EditorLock, type SlideEditorSource } from "./SlideEditor.tsx";
import { useSlidesSession, type SlidesSession } from "../sync/use-slides-session.ts";
import SlidesExport from "../export/SlidesExport.tsx";
import { slidesSyncText as sync } from "../sync/messages.hr.ts";

/** What the status bar is told: nothing while there is no state to claim, the block for a second tab. */
export function slidesStatusOf(session: SlidesSession): StatusSave | null {
  if (session.phase === "blocked") return { state: "LOCAL_DURABLE", receiptSigned: false, blocked: true };
  if (session.phase === "recovery") return { state: session.state === "CONFLICT" ? "CONFLICT" : "RECOVERY_REQUIRED", receiptSigned: false, blocked: false };
  if (session.phase !== "ready") return null;
  const { state, receiptVerified } = session.snapshot;
  return { state, receiptSigned: receiptVerified, blocked: false };
}

type Frame = {
  assignmentId: string;
  course: string | null;
  title: string | null;
  topBar: ReactNode;
  length: React.ComponentProps<typeof StatusBar>["length"];
  onRetry: () => void;
  exerciseFeedback?: ((documentId: string) => ReactNode) | undefined;
};

export function SlidesWork({ unreadable, ...frame }: Frame & { unreadable: boolean }) {
  // An unreadable kind opens no session: nothing is read or written for a work that is not known to be slides.
  if (unreadable) {
    return (
      <EditorPage course={frame.course} title={frame.title} topBar={frame.topBar} status={<StatusBar save={null} readOnly={false} length={frame.length} />}>
        <SlideEditor source={{ kind: "error", onRetry: frame.onRetry }} />
      </EditorPage>
    );
  }
  return <SessionWork {...frame} />;
}

function SessionWork({ assignmentId, course, title, topBar, length, onRetry, exerciseFeedback }: Frame) {
  const [attempt, setAttempt] = useState(0);
  const session = useSlidesSession(assignmentId, attempt);
  const retry = () => { setAttempt((n) => n + 1); onRetry(); };
  const submitted = session.phase === "ready" && session.readOnly;
  return (
    <EditorPage course={course} title={title} topBar={topBar} status={<StatusBar save={slidesStatusOf(session)} readOnly={submitted} length={length} />}>
      <Body session={session} retry={retry} title={title} here={`/student/radni-prostor/${assignmentId}`} assignmentId={assignmentId} />
      {session.phase === "ready" && !session.snapshot.stopped && exerciseFeedback?.(session.documentId)}
    </EditorPage>
  );
}

/** U9 (401): the local changes stay in the journal on this device; sign-in goes through AAI@EduHr and returns to the work. */
function SignedOut({ assignmentId }: { assignmentId: string }) {
  const { base } = useHost();
  useEffect(() => { goToSignIn(appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}`)); }, [assignmentId, base]);
  return <Card title={sync.signedOutTitle}><p role="status">{sync.signedOutBody}</p></Card>;
}

function Body({ session, retry, title, here, assignmentId }: { session: SlidesSession; retry: () => void; title: string | null; here: string; assignmentId: string }) {
  const editor = useRef<EditorLock | null>(null);
  switch (session.phase) {
    case "loading": return <SlideEditor source={{ kind: "loading" }} />;
    case "blocked": return <Card title={sync.blockedTitle}><p role="status">{sync.blockedBody}</p></Card>;
    case "signed-out": return <SignedOut assignmentId={assignmentId} />;
    case "unavailable": return (
      <Card title={sync.unavailableTitle}>
        <LoadAlert body={sync.unavailableBody} />
        <Button tone="secondary" onClick={retry}>{sync.retry}</Button>
      </Card>
    );
    case "recovery": return <Recovery session={session} />;
    case "ready": {
      const source: SlideEditorSource = { kind: "ready", doc: session.document, readOnly: session.readOnly };
      return (
        <>
          {session.snapshot.undelivered
            ? <Undelivered editor={editor} session={session} retry={retry} />
            : session.snapshot.stopped ? <LoadAlert body={sync.stoppedNote} />
            : session.snapshot.refused ? <LoadAlert body={sync.refusedNote} /> : null}
          <SlideEditor editorLock={editor} source={source} onSteps={session.onSteps} unsavedNote={false} />
          <SavedVersions key={session.documentId} documentId={session.documentId} path={here} kind="slides" />
          <SlidesExport documentId={session.documentId} title={title} confirmed={session.snapshot.receiptVerified} here={here} />
        </>
      );
    }
  }
}

function Recovery({ session }: { session: Extract<SlidesSession, { phase: "recovery" }> }) {
  const [step, setStep] = useState<"idle" | "confirm" | "done" | "failed">("idle");
  const take = async () => {
    const result = await session.adopt(true).catch(() => ({ kind: "unavailable" as const }));
    setStep(result.kind === "adopted" ? "done" : "failed");
  };
  return (
    <Card title={sync.recoveryTitle}>
      <p role="alert">{sync.recoveryBody}</p>
      {step === "done" ? <p role="status">{sync.adoptDone}</p> : (
        <>
          <p>{sync.adoptNote}</p>
          {step === "failed" && <LoadAlert body={sync.adoptFailed} />}
          {step === "confirm"
            ? <Button tone="secondary" onClick={() => void take()}>{sync.adoptConfirm}</Button>
            : <Button tone="secondary" onClick={() => setStep("confirm")}>{sync.adopt}</Button>}
        </>
      )}
      {session.document !== null && <SlideEditor source={{ kind: "ready", doc: session.document, readOnly: true }} unsavedNote={false} />}
    </Card>
  );
}

const shared = messagesHr.editor.conflictDialog;
const dialog = messagesHr.editor.undeliveredDialog;
const t = sync.undelivered;

function slideText(slide: Slide, index: number) {
  return [
    fill(slidesEditorText.slideN, { n: index + 1 }), layoutLabels[slide.layout],
    ...slide.blocks.map(block => [
      slotLabels[block.slot], t.blockType[block.type],
      block.type === "list" ? "\n" + block.items.map((item, n) => `${n + 1}. ${item}`).join("\n")
        : block.type === "image" ? block.alt : block.text,
    ].join(" — ")),
    ...(slide.notes ? [slidesEditorText.notesLabel, slide.notes] : []),
  ].join("\n");
}

// Compare by position, including order, layout and notes. Identical alt text can conceal a replaced image.
function SlideDifferences({ shown }: { shown: SlidesOffer }) {
  const a = shown.server.slides, b = shown.mine.slides;
  const images = (slide: Slide) => slide.blocks.flatMap(block => block.type === "image" ? [block.attachmentSha256] : []).join();
  const parts: { kind: "removed" | "added"; text: string }[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const before = a[i], after = b[i];
    if (before && after && canonicalizeJcs(before) === canonicalizeJcs(after)) continue;
    const old = before && slideText(before, i), current = after && slideText(after, i);
    const replaced = before && after && images(before) !== images(after);
    if (old) parts.push({ kind: "removed", text: shared.details.server + "\n" + old + "\n" });
    if (current) parts.push({ kind: "added", text: shared.details.device + "\n" + current + (replaced ? "\n" + t.imageChanged : "") + "\n" });
  }
  if (!parts.length) return <p className={oglStyles.note}>{t.equal}</p>;
  return <>
    <h3 className={oglStyles.group}>{shared.details.title}</h3>
    <div className={styles.text} data-both><DiffView parts={parts} /></div>
  </>;
}

function Undelivered({ session, retry, editor }: { editor: RefObject<EditorLock | null>; session: Extract<SlidesSession, { phase: "ready" }>; retry: () => void }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<SlidesOffer | null | undefined>();
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const reading = useRef(0);
  const chosen = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const lock = editor.current;
    return () => {
      // A late confirmation can remove the dialog without a close event.
      ++reading.current;
      if (editor.current === lock) lock?.resume();
    };
  }, [open, editor]);
  const read = async () => {
    const id = ++reading.current;
    setShown(undefined);
    // The saver can only flush edits that have reached it. Keep the editor paused
    // from this comparison through adoption, including retries after a stale offer.
    const lock = editor.current;
    if (!lock) { setShown(null); return; }
    await lock.pause();
    if (id !== reading.current || editor.current !== lock) return;
    const next = await session.offer().catch(() => null);
    if (id === reading.current) setShown(next);
  };
  const choose = async (choice: "mine" | "server", button: HTMLButtonElement) => {
    const id = reading.current;
    const lock = editor.current;
    if (!shown || working || !lock) return;
    chosen.current = button;
    setWorking(true);
    setFailed(false);
    await lock.pause();
    if (id !== reading.current || editor.current !== lock) return;
    const result = await session.resolve(shown, choice).catch(() => null);
    if (result?.kind === "adopted") { retry(); return; }
    if (id !== reading.current) return;
    setWorking(false);
    setFailed(true);
    void read();
  };
  useEffect(() => {
    if (shown) { chosen.current?.focus(); chosen.current = null; }
  }, [shown]);
  return <>
    <LoadAlert body={dialog.title} />
    <button type="button" className="btn editor-conflict" onClick={() => { setOpen(true); setFailed(false); void read(); }}>{shared.open}</button>
    {open && createPortal(<Dialog open sheet wide title={dialog.title} dismissible={!working} onClose={() => {
      if (!working) { ++reading.current; setOpen(false); chosen.current = null; }
    }}>
      <OglScope />
      <OglInfoBox title={t.introTitle}>{t.intro}</OglInfoBox>
      {shown === undefined ? <p role="status" className={oglStyles.note}>{shared.loading}</p>
        : shown === null ? <p role="alert" className={oglStyles.note}>{t.unavailable} <button type="button" className={oglStyles.quiet} onClick={() => void read()}>{shared.retry}</button></p>
        : <SlideDifferences shown={shown} />}
      <div className={styles.choices}>
        <OglEntry title={t.keepMine} small={t.keepMineHelp} onClick={event => void choose("mine", event.currentTarget)} disabled={working || !shown} />
        <OglEntry title={dialog.takeServer} small={t.takeServerHelp} onClick={event => void choose("server", event.currentTarget)} disabled={working || !shown} />
      </div>
      {working && <p role="status" className={oglStyles.note}>{shared.working}</p>}
      {failed && <p role="alert" className={oglStyles.error}>{t.refused}</p>}
    </Dialog>, document.body)}
  </>;
}
