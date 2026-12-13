"use client";

import { Button, Dialog } from "@ductura/ui";
import { useRef, useState, type ReactNode } from "react";

import { Glyph } from "./Glyph";
import { osvrtMessages as t } from "./messages.hr";
import { canPublish, isDone, publicPreview, type OsvrtNote, type Packet, type Published } from "./model";
import css from "./osvrt.module.css";

/**
 * P2, the final review of a submitted work (package `dist/predaja/reader.js`: showReview, preview, finish,
 * studentCopy). One component that shows the right dialog for `stage`; the host owns the stage, the draft, the
 * notes and the confirmed packet, so saving and publishing stay on the server's side.
 *
 * Props the host provides:
 * - `stage`/`onStage`: which dialog is open ("closed" shows nothing).
 * - `student`, `teacher`, `title`, `version`: who and what is reviewed (the submitted version, locked).
 * - `readCount`/`chapterCount`: the teacher's reading progress.
 * - `notes`: all the teacher's notes on this version, private ones included; private notes never leave this
 *   component's packet (see `publicPreview`).
 * - `draft`/`onDraftChange`/`draftState`: the message to the student; the host saves it (draft route).
 * - `published`: the confirmed packet, or null. `onPublish` confirms the draft; without it the dialog says the
 *   server cannot confirm yet and the button stays off.
 * - `onPublished(published)`: the host stores what the server returned.
 * - `onAddNote`/`onEditNote(id)`/`onLocateNote(id)`: the note dialogs belong to the margin part (P1).
 * - `onDownload`: exports the confirmed review (optional).
 * - `studentCopy`: the work as the student reads it (render node, from the frame).
 */

export type Stage = "closed" | "review" | "check" | "preview" | "done" | "student" | "conflict";

export type DraftState = "saved" | "saving" | "unsaved";

export type PublishResult =
  | { readonly kind: "ok"; readonly published: Published }
  | { readonly kind: "conflict" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "error" };

export type FinalReviewProps = {
  readonly stage: Stage;
  readonly onStage: (stage: Stage) => void;
  readonly student: string;
  readonly teacher: string;
  readonly title: string;
  readonly version: number;
  readonly readCount: number;
  readonly chapterCount: number;
  readonly notes: readonly OsvrtNote[];
  readonly draft: string;
  readonly onDraftChange: (body: string) => void;
  readonly draftState?: DraftState;
  readonly published: Published | null;
  readonly onPublish?: (packet: Packet) => Promise<PublishResult>;
  readonly onPublished?: (published: Published) => void;
  readonly onAddNote?: () => void;
  readonly onEditNote?: (id: string) => void;
  readonly onLocateNote?: (id: string) => void;
  readonly onDownload?: () => void;
  readonly onOpenDefense?: () => void;
  readonly studentCopy?: ReactNode;
};

/** The top-bar button: "Završni osvrt", or "Pregled završen" once the confirmed packet equals the draft. */
export function ReviewButton({ done, onClick }: { done: boolean; onClick: () => void }) {
  return (
    <Button onClick={onClick}>
      <span className={css.mark}><Glyph name={done ? "CircleCheck" : "Feather"} />{done ? t.reviewDone : t.reviewButton}</span>
    </Button>
  );
}

/** The side-panel button "Prikaz studenta". */
export function StudentViewButton({ onClick }: { onClick: () => void }) {
  return (
    <Button tone="quiet" onClick={onClick}>
      <span className={css.mark}><Glyph name="Eye" />{t.studentView}</span>
    </Button>
  );
}

function Labeled({ icon, children }: { icon: Parameters<typeof Glyph>[0]["name"]; children: ReactNode }) {
  return <span className={css.mark}><Glyph name={icon} />{children}</span>;
}

function NoteBox({ note, onEdit, onLocate }: { note: OsvrtNote; onEdit?: (id: string) => void; onLocate?: (id: string) => void }) {
  return (
    <section className={css.record} data-note={note.id}>
      <div className={css.between}>
        <span className={css.tag}><Glyph name={note.type === "personal" ? "Lock" : note.type === "question" ? "Speech" : "Feather"} size={15} />{t.noteTypes[note.type]}</span>
        {onEdit ? <button type="button" className={css.noteEdit} aria-label={t.editNote} onClick={() => onEdit(note.id)}><Glyph name="Pencil" size={15} /></button> : null}
      </div>
      <blockquote className={css.quote}>{note.quote}</blockquote>
      <p>{note.text}</p>
      <div className={css.between}>
        <small className={css.small}>{note.blockName}</small>
        {onLocate ? <button type="button" className={css.link} onClick={() => onLocate(note.id)}><Glyph name="ScanText" size={15} />{t.inWork}</button> : null}
      </div>
    </section>
  );
}

function Letter({ packet, teacher }: { packet: Packet; teacher: string }) {
  return (
    <>
      <h3 className={css.h3}>{t.letterHeading(teacher)}</h3>
      {packet.body !== "" ? <p className={css.letter}>{packet.body}</p> : null}
      {packet.items.map((n, i) => (
        <div className={css.record} key={`${n.block}:${i}`}>
          <b>{`${t.noteTypes[n.type]}, ${n.blockName}`}</b>
          <blockquote className={css.quote}>{n.quote}</blockquote>
          <p>{n.text}</p>
        </div>
      ))}
    </>
  );
}

export function FinalReview(p: FinalReviewProps) {
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [saved, setSaved] = useState<Packet | null>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const { stage, onStage } = p;
  if (stage === "closed") return null;

  const packet = publicPreview(p.notes, p.draft, p.version);
  const done = isDone(p.published, packet);
  const ready = canPublish(packet);
  const close = () => { setFailure(undefined); onStage("closed"); };

  async function finish() {
    if (!p.onPublish || inFlight.current || !ready) return;
    inFlight.current = true;
    setBusy(true);
    setFailure(undefined);
    let result: PublishResult;
    try { result = await p.onPublish(packet); } catch { result = { kind: "error" }; }
    inFlight.current = false;
    setBusy(false);
    if (result.kind === "ok") { p.onPublished?.(result.published); onStage("done"); return; }
    if (result.kind === "conflict") { setSaved(packet); onStage("conflict"); return; }
    setFailure(result.kind === "signed-out" ? t.signedOut : t.failed);
  }

  const shared = p.notes.filter((n) => n.type !== "personal");
  const privateCount = p.notes.length - shared.length;
  const autoText = done ? t.autoDone : p.draftState === "unsaved" ? t.autoUnsaved : p.draftState === "saving" ? t.autoSaving : p.draftState === "saved" ? t.autoSaved : "";

  if (stage === "review") {
    return (
      <div className={`${css.wrap} ${css.w580}`}>
        <Dialog key="review" open title={t.reviewTitle} onClose={close} initialFocus={messageRef}
          actions={<>
            <Button tone="quiet" onClick={close}>{t.backToWork}</Button>
            <Button onClick={() => onStage("check")}><Labeled icon="Eye">{t.checkAsStudent}</Labeled></Button>
          </>}>
          <div className={css.stack}>
            <div className={css.badge}>
              <Glyph name="BookCheck" size={22} />
              <span><b>{t.badgeLine(p.student, p.version)}</b><small>{t.readLine(p.readCount, p.chapterCount)}</small></span>
            </div>
            <label className={css.field}>
              {t.messageLabel}
              <textarea ref={messageRef} rows={5} maxLength={8000} placeholder={t.messagePlaceholder} value={p.draft}
                onChange={(e) => p.onDraftChange(e.target.value)} />
            </label>
            <div className={css.fine} role="status">{autoText}</div>
            <div className={css.between}>
              <strong>{t.withText(packet.items.length)}</strong>
              {p.onAddNote ? <Button tone="ghost" size="dense" onClick={p.onAddNote}><Labeled icon="Plus">{t.add}</Labeled></Button> : null}
            </div>
            {shared.map((n) => <NoteBox key={n.id} note={n} onEdit={p.onEditNote} onLocate={p.onLocateNote} />)}
            <div className={css.fine}><Glyph name="Lock" size={15} />{t.privateLine(privateCount)} {t.gradeLine}</div>
          </div>
        </Dialog>
      </div>
    );
  }

  if (stage === "check" || stage === "preview") {
    const draftMode = stage === "check";
    const shown: Packet | null = draftMode ? packet : p.published;
    const filled = shown !== null && (shown.body !== "" || shown.items.length > 0);
    return (
      <div className={`${css.wrap} ${css.w580}`}>
        <Dialog key={stage} open title={draftMode ? t.checkTitle : t.previewTitle} onClose={close} error={failure}
          actions={draftMode ? <>
            <Button tone="quiet" onClick={() => onStage("review")}>{t.edit}</Button>
            {done ? <Button onClick={close}><Labeled icon="Check">{t.closeDone}</Labeled></Button> : (
              <Button busy={busy} busyLabel={t.finishWorking} disabled={!ready || !p.onPublish} onClick={() => void finish()}>
                <Labeled icon="Check">{p.published ? t.update : t.finish}</Labeled>
              </Button>)}
          </> : <>
            {filled && p.onDownload ? <Button tone="secondary" onClick={p.onDownload}><Labeled icon="FileDown">{t.download}</Labeled></Button> : null}
            <Button tone="quiet" onClick={close}>{t.close}</Button>
          </>}>
          <div className={css.stack}>
            <div className={css.proofread}>
              <div className={css.eyebrow}>{draftMode ? t.draftEyebrow : t.versionEyebrow(p.version)}</div>
              <h3>{p.title}</h3>
              <span>{t.studentLine(p.student, p.version)}</span>
            </div>
            <div className={css.fine}>{draftMode ? t.draftNote : t.confirmedNote}</div>
            {draftMode && !p.onPublish ? <div className={css.fine} role="status">{t.publishMissing}</div> : null}
            {filled && shown ? <Letter packet={shown} teacher={p.teacher} /> : <p>{draftMode ? t.emptyDraft : t.emptyConfirmed}</p>}
            {!draftMode && p.studentCopy ? <Button tone="secondary" onClick={() => onStage("student")}><Labeled icon="BookOpen">{t.readAsStudent}</Labeled></Button> : null}
          </div>
        </Dialog>
      </div>
    );
  }

  if (stage === "done") {
    return (
      <div className={`${css.wrap} ${css.w580}`}>
        <Dialog key="done" open title={t.doneTitle} onClose={close}
          actions={<>
            {p.onDownload ? <Button tone="quiet" onClick={p.onDownload}><Labeled icon="FileDown">{t.download}</Labeled></Button> : null}
            <Button onClick={close}><Labeled icon="Check">{t.closeDone}</Labeled></Button>
          </>}>
          <div className={css.stack}>
            <div className={css.badge}>
              <Glyph name="CircleCheck" size={26} />
              <span><b>{t.doneBadge}</b><small>{t.doneBadgeNote}</small></span>
            </div>
            <p>{t.doneBody}</p>
            <div className={css.fine}>{t.gradeLine}</div>
            <Button tone="secondary" onClick={() => onStage("preview")}><Labeled icon="Eye">{t.seeStudentView}</Labeled></Button>
            {p.onOpenDefense ? <button type="button" className={css.link} onClick={p.onOpenDefense}><Glyph name="Speech" size={15} />{t.openDefense}</button> : null}
          </div>
        </Dialog>
      </div>
    );
  }

  if (stage === "student") {
    return (
      <div className={`${css.wrap} ${css.w920}`}>
        <Dialog key="student" open title={t.studentCopyTitle} onClose={close}
          actions={<>
            <Button tone="secondary" onClick={() => onStage("preview")}><Labeled icon="Eye">{t.studentCopyBack}</Labeled></Button>
            <Button tone="quiet" onClick={close}>{t.close}</Button>
          </>}>
          <div className={css.sheet}>{p.studentCopy}</div>
        </Dialog>
      </div>
    );
  }

  // conflict: someone else changed the review; the draft is shown so nothing is lost.
  return (
    <div className={`${css.wrap} ${css.w580}`}>
      <Dialog key="conflict" open title={t.conflictTitle} onClose={close}
        actions={<Button tone="quiet" onClick={close}>{t.backToWork}</Button>}>
        <div className={css.stack}>
          <p>{t.conflictBody}</p>
          <textarea className={css.readonly} aria-label={t.conflictDraft} rows={5} readOnly value={saved?.body ?? packet.body} />
        </div>
      </Dialog>
    </div>
  );
}
