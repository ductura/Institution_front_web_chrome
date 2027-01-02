"use client";

/**
 * The local-only writing surface on /rad (F-3 step 1b, plan #197).
 *
 * One provider owns the editor, the Web Lock and the `LocalDocumentSaver`;
 * the sheet (`LocalEditor`) and the status bar (`useLocalStatus`) only render
 * what it holds. The one request it starts is the live view's publisher
 * (`src/client/live-publisher.ts`, B-LIVE step 4): for a signed-in person it
 * sends the last state of the document, stops before the sign-out fence and
 * starts again on "Ostani". It is not the evidence: the journal, the drain
 * and the save state know nothing of it.
 *
 * - One writer per document: the tab holding the Web Lock journals; any other
 *   tab shows the blocked notice, stays read-only and reads the journal again
 *   once the lock is free (#197 attack 4).
 * - Every change calls `edit()` at once; the canonical candidate is built and
 *   proposed after a debounce and on `pagehide` or a hidden page (attack 1).
 * - Block ids belong to the identity plugin (#226): it mints them and strips
 *   pasted ones (attack 11). The stored document enters only through
 *   `replaceWithStoredDocument`, so a reload gives back the same ids and a
 *   stored document with a repeated id, or with text the editor would change
 *   on entry, is refused, never repaired: the editor shows the journal's text
 *   or nothing.
 * - Text the journal would store differently (NUL, a lone surrogate) is made
 *   storable in the editor itself (`StorableInput`), so the editor never
 *   shows other text than the journal holds once a save has succeeded.
 * - Signing out (F-5, D-118) always ends the session: writing stops, the
 *   typed text reaches the journal, the logout route answers, and only then
 *   is a journal with nothing unconfirmed deleted. Work the server has not
 *   confirmed stays in this person's journal, which only their next sign-in
 *   opens. "Odjava" first stops writing and opens a dialog (FE-D7) with the
 *   number of saved steps the journal still holds; text the device could not
 *   store is the one thing sign-out would lose, so the dialog says so and
 *   offers the export. "Odjavi se" signs out all the same; "Ostani" resumes.
 * - A tab whose session has ended, here or by a sign-in that replaced the
 *   cookie, stops for good and clears the sheet (src/client/session-marks.ts).
 */

import { undoDepth } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import {
  createContext, startTransition, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent, type ReactNode,
} from "react";

import type { WorkLanguage } from "@/domain/assignment/work-language";
import { documentWordCount, documentWordCountV4, type CanonicalDocument, type CanonicalDocumentV3, type CanonicalDocumentV4, type CanonicalDocumentV4Plus } from "@/domain/document";
import {
  browserMarkStore, currentSession, endAfterLogout, hasEnded, SESSION_END_CHANNEL, type SessionMark,
} from "@/client/session-marks";
import { localChip, type LocalChip } from "@/domain/sync/labels";
import type { SyncState } from "@/domain/sync/states";
import {
  countWords, NODE_ID_ATTRIBUTE, tiptapToCanonical, startFreshHistory, replaceWithStoredDocument,
  createEditorExtensions, ArrowCollapse, ChapterNumbers, LongChapterWindow, StorableInput, storableDocument, SourceObserver,
  createEditorExtensionsV3, replaceWithStoredDocumentV3, sheetSchemaVersion, storableDocumentV3, tiptapToCanonicalV3,
  createEditorExtensionsV4, replaceWithStoredDocumentV4, storableDocumentV4, tiptapToCanonicalV4,
  createEditorExtensionsV5, tiptapToCanonicalV5, coreExtensionsFor,
  type SheetSchemaVersion,
} from "@/editor";
import { messagesHr as t } from "@/lib/i18n/messages.hr";
import { createLivePublisher, livePublishAllowed, type LiveDocument, type LivePublisher } from "@/client/live-publisher";
import { followLogoutNatively, forgetAfterLogout, postLogout } from "@/client/logout-request";
import { signInHref } from "@/client/api";
import { postTimeMachineCheckpoint } from "@/client/time-machine";
import { prepareDocument } from "./document-prepare";
import "./long-text.css";
import { saveDelay } from "./save-wait";
import { createOriginSegmentsPort } from "@/client/origin-segments";
import {
  editorSignOutPlan, planAfterDiscard, readLogoutHold, unsavedAfterSettle, untilLoaded, withinHoldLimit, type HoldRead,
} from "@/client/logout-hold";
import { AtomicDexieJournal, type PreparedSubmissionDiscard } from "@/lib/journal/atomic-dexie-journal";
import { LAST_WRITE_LIMIT_MS } from "../../../packages/editor-core/src/journal/session-key";
import { CroatianQuotes } from "../../../packages/editor-core/src/typography/croatian-quotes";
import { DashEllipsis } from "../../../packages/editor-core/src/typography/dash-ellipsis";
// ED-33 (P2-2): Alt+Shift+↑/↓ moves the chapter, Alt+↑/↓ the sentence (listed in commands/shortcut-definitions.ts).
import { ChapterMove, SentenceMove } from "../../../packages/editor-core/src/outline";
import type { SaverFailure } from "@/lib/journal/local-document-saver";

import {
  createDocumentSaver, deviceLacksText, evidenceNotice, saveAnnouncement, snapshotSpeaks, stoppedSaved, submittedOf, unconfirmedOf, writingClosed, type DocumentSaver,
  type DocumentSnapshot,
} from "./document-saver";
import { ConflictDialog } from "./ConflictDialog";
import { UndeliveredDialog } from "./UndeliveredDialog";
import { applyKeptDocument, resolveConflict, type ConflictChoice, type ConflictOffer, type ConflictOutcome, type UndeliveredOffer } from "./conflict-resolution";
import type { EvidenceSession, SheetDocument } from "./evidence-session";
import { EditHoldNotice } from "./EditHoldNotice";
import { keepStorage } from "./durable-storage";
import { createIsolatedEdit, type IsolatedEdit } from "./isolated-edit";
import { CompositionWatch } from "./origin/composition-watch";
import { KeyPaceWatch } from "./origin/key-pace-watch";
import { provideOrigins } from "./origin/origin-query";
import { OriginReporter } from "./origin/origin-reporter";
import { appChange } from "./origin/origin-tracker";
import LogoutDialog from "./LogoutDialog";
import { blockedLastSavedText } from "./blocked-notice";
import { StoppedReport } from "./stopped-report/StoppedReport";
import { endRun } from "./run-refs";
import { livePublishAction } from "./live-hold";
import { scheduleOpeningPreview } from "./opening-preview";
import { keepSheetText, sheetLacksText, type SheetText } from "./sheet-text";
import { workText } from "./work-text";
import { nothingHeld, type LogoutPlan } from "./logout-plan";
import { trackManuscriptEntry } from "./manuscript-entry";

/** Quiet time after the last change before a candidate is proposed. */
/** A hold shorter than this is not said. */
const HOLD_SAID_MS = 500;
const EXPORT_FILE_NAME = "ductus-rad.txt";

/** Nothing to subscribe to: only the server and browser snapshots differ. */
const never = () => () => {};

/**
 * Checked here, not left to Dexie: browsers report a missing IndexedDB under
 * different error names, and the author must see the same notice.
 */
function noBrowserStorage(): boolean {
  return typeof navigator === "undefined" || !navigator.locks || typeof indexedDB === "undefined" || !indexedDB;
}

type Phase = "loading" | "blocked" | "ready" | "recovery" | "unavailable" | "signed-out";

type Failure = SaverFailure | "invalid" | "unreadable";

/** What the tab holding the document's lock does for a sign-out. */
type EditorLogoutPlan = LogoutPlan & { confirmDiscard?: () => Promise<HoldRead> };

type LockedLogout = {
  /** Stops writing, lets the typed text reach the journal; true if some of it did not. */
  quiesce: () => Promise<boolean>;
  resume: () => void;
  /** Deletes the journal unless it holds unconfirmed work (D-118). */
  clear: () => Promise<void>;
  /** Rows this document holds; null when they cannot be read. */
  held: () => Promise<number | null>;
  /** F-154: deletes what this device holds of this document, on the author's second click only. */
  prepareDiscard: () => Promise<PreparedSubmissionDiscard | null>;
};

/**
 * OPORAVAK-SLANJA: the texts of this device kept outside the work. "elsewhere": there are some, and the tab that has the
 * work open can show them; null: there may be some and they cannot be read.
 */
export type KeptCopies = NonNullable<Awaited<ReturnType<EvidenceSession["salvage"]>>> | "elsewhere" | null;

type LocalDocumentValue = {
  /** The document this provider holds (the work's id on the server). */
  documentId: string;
  editor: Editor | null;
  isolatedEdit: IsolatedEdit;
  /** A special edit waits for the server and the sheet takes no typing; not said for the first moments. */
  editHeld: boolean;
  phase: Phase;
  snapshot: DocumentSnapshot | null;
  words: number;
  invalid: boolean;
  /** Only after the session ended: the last typed text did not reach this device. */
  lastTextLost: boolean;
  /** The live view's publisher was told 422: this version of the work is not sent there; the device still holds it. */
  liveRejected: boolean;
  /**
   * The evidence session loaded the text in a sticky state (CONFLICT or
   * RECOVERY_REQUIRED): the local record was read, and the server's work
   * differs (3d-2c2 §3).
   */
  stickyLoad: boolean;
  /**
   * F4-EDI-R05: while the work is in CONFLICT, the way to decide between the
   * server's version and the text of this device; null otherwise.
   */
  conflict: ConflictOffer | null;
  /** OPORAVAK-SLANJA: the choice while the server takes no more changes of this device's text. */
  undelivered: UndeliveredOffer | null;
  /** OPORAVAK-SLANJA: the texts of this device kept outside the work, newest first; null when they cannot be read. */
  keptCopies: () => Promise<KeptCopies>;
  /**
   * Stops writing and says what a sign-out would leave behind (FE-D7), or
   * "leave" when the page's session has ended.
   */
  prepareSignOut: () => Promise<EditorLogoutPlan | "leave">;
  /** Writing goes on after the dialog was left with "Ostani". */
  staySignedIn: () => void;
  /** Ends the session; resolves true once the logout route has answered. */
  signOut: () => Promise<boolean>;
  /**
   * F-154 (owner decision 1.3): deletes what this device holds of the work
   * after its submission. Rejects unless this tab holds the lock and the
   * server confirmed the submission in this page session. Resolves with
   * what the journal holds afterwards, read again for the open dialog.
   */
  /** `unconfirmedOf` read from the saver at the moment of the call, not from the last render (DAN-314). */
  unconfirmedNow: () => boolean;
  /**
   * How many changes the editor has reported in this tab, read at the moment
   * of the call. Compared before and after an await, it tells a change typed
   * meanwhile even when the server has already confirmed it (DAN-314).
   */
  editsNow: () => number;
  /**
   * ED-01c (NF2-P2 c): how many changes the journal holds unsent, read at
   * the moment of the call; null while no journal is open here or it does
   * not answer within the hold limit (the read sign-out uses).
   */
  pendingNow: () => Promise<number | null>;
  /** OPORAVAK-SLANJA: saves what the sheet holds once more if the device lacks it, and says what came of it. */
  keepText: () => Promise<SheetText>;
  /** Whether the author typed words this device does not hold yet, read at the moment of the call. */
  lacksText: () => boolean;
};

const LocalDocumentContext = createContext<LocalDocumentValue | null>(null);

/** The editor of a page with no journal, session or server work (a skica kept on the device). */
const BareEditorContext = createContext<Editor | null | undefined>(undefined);

/** Gives the toolbar and the side panels an editor that saves by itself, without a LocalDocumentProvider. */
export function BareEditorProvider({ editor, children }: { editor: Editor | null; children: ReactNode }) {
  return <BareEditorContext.Provider value={editor}>{children}</BareEditorContext.Provider>;
}

function useLocalDocument(): LocalDocumentValue {
  const value = useContext(LocalDocumentContext);
  if (!value) throw new Error("LocalEditor and the status bar need a LocalDocumentProvider");
  return value;
}

/** null: a bare editor, which has no session to sign out of and no submission. */
function useLocalDocumentOrBare(): LocalDocumentValue | null {
  const value = useContext(LocalDocumentContext);
  const bare = useContext(BareEditorContext);
  if (!value && bare === undefined) throw new Error("LocalEditor and the status bar need a LocalDocumentProvider");
  return value;
}

/**
 * The editor of the provider, for the toolbar and the heading list (F-8).
 * They change the document only through editor commands, which reach the
 * journal the same way typing does (`onUpdate`); whether writing is allowed
 * is the editor's own `isEditable`, which only this provider sets.
 */
export function useLocalEditor(): Editor | null {
  const value = useLocalDocumentOrBare();
  const bare = useContext(BareEditorContext);
  return value ? value.editor : (bare ?? null);
}

/** The editor of the provider, or null outside one (for a list that only adds to what the page already shows). */
export function useLocalEditorIfAny(): Editor | null {
  const value = useContext(LocalDocumentContext);
  const bare = useContext(BareEditorContext);
  return value ? value.editor : (bare ?? null);
}

/** Reads the texts of this device kept outside the work (`EvidenceSession.salvage`); null outside a provider, until the work has opened and after a sign-out. */
export function useLocalKeptCopies(): LocalDocumentValue["keptCopies"] | null {
  const value = useContext(LocalDocumentContext);
  return value === null || value.phase === "loading" || value.phase === "signed-out" ? null : value.keptCopies;
}

/** Special edits use the same held editor and verified save path; unavailable outside its provider. */
export function useLocalIsolatedEditIfAny(): IsolatedEdit | null {
  return useContext(LocalDocumentContext)?.isolatedEdit ?? null;
}

/** The status bar's word count, for the panels that repeat it; null outside a provider or while the journal is read. */
export function useLocalWordsIfAny(): number | null {
  const value = useContext(LocalDocumentContext);
  return value && value.phase !== "loading" ? value.words : null;
}

/** The id of the document of this provider, for what the work keeps beside its text (chapter deadlines); "" outside one. */
export function useLocalDocumentId(): string {
  return useContext(LocalDocumentContext)?.documentId ?? "";
}

/**
 * True once this tab has stopped for good because the session ended, here or
 * elsewhere (D-118). Anything else that shows this person's work, such as the
 * comment panel, must drop it at that moment, as the sheet does.
 */
export function useLocalSignedOut(): boolean {
  const value = useLocalDocumentOrBare();
  return value !== null && value.phase === "signed-out";
}

/** OPORAVAK-SLANJA: the author's choice while the server takes no more of this device's text; null when there is none to make. */
export function useLocalUndeliveredIfAny(): UndeliveredOffer | null {
  return useContext(LocalDocumentContext)?.undelivered ?? null;
}

/** OPORAVAK-SLANJA: whether the device has every word of the open sheet, asked before a submission; null outside a provider. */
export function useLocalKeepTextIfAny(): (() => Promise<SheetText>) | null {
  return useContext(LocalDocumentContext)?.keepText ?? null;
}

/** Whether the open sheet has the author's words this device does not hold, asked before leaving the work; null outside a provider. */
export function useLocalLacksTextIfAny(): (() => boolean) | null {
  return useContext(LocalDocumentContext)?.lacksText ?? null;
}

/** Like `useLocalSignedOut`, but false outside a provider (for panels that may also stand without an open text). */
export function useLocalSignedOutIfAny(): boolean {
  return useContext(LocalDocumentContext)?.phase === "signed-out";
}

/**
 * True once the work in this tab is submitted (DAN-215): closed by its
 * submission, or the server confirmed it while the load stopped in a sticky
 * local state (review codex:cxcr1742, c.6726896384).
 */
export function useLocalSubmitted(): boolean {
  const value = useLocalDocumentOrBare();
  return value !== null && submittedOf(value.snapshot);
}

/** As `useLocalSubmitted`, but null outside a provider (for parts that also render without a document). */
export function useLocalSubmittedIfAny(): boolean | null {
  const value = useContext(LocalDocumentContext);
  return value === null ? null : submittedOf(value.snapshot);
}

/**
 * Whether the text in this tab may hold changes the server has not confirmed
 * (DAN-314): `unconfirmed` for the render, `now` for a check after an await,
 * when a change typed meanwhile may not have rendered yet; `edits` counts
 * the changes, so a change made and confirmed during the await is still seen.
 */
export function useLocalUnconfirmed(): { unconfirmed: boolean; now: () => boolean; edits: () => number } {
  const { phase, snapshot, invalid, unconfirmedNow, editsNow } = useLocalDocument();
  return { unconfirmed: unconfirmedOf(phase, snapshot, invalid), now: unconfirmedNow, edits: editsNow };
}

/**
 * Whether the candidate holds exactly the ids the editor holds. The identity
 * plugin (#226) gives every block its id, so interop never mints one; if it
 * did, the journal would hold ids the editor lacks and a reload would not
 * give the same blocks back, so such a candidate is refused, not written back.
 */
function sameIds(editor: { state: Pick<Editor["state"], "doc"> }, doc: SheetDocument): boolean {
  const { doc: shownDoc } = editor.state;
  if (shownDoc.childCount !== doc.nodes.length) return false;
  let same = true;
  shownDoc.forEach((node, _offset, index) => {
    if (node.attrs[NODE_ID_ATTRIBUTE] !== doc.nodes[index]!.id) same = false;
  });
  return same;
}

/**
 * What the sheet holds as the document it proposes, or null when it cannot
 * be stored as shown (PIL-K-SPREMANJE-V3: a v3 sheet projects with the v3
 * interop; the v1 sheet exactly as before). KR-V4-WEB: a v4 sheet the same
 * way with the v4 interop.
 */
export function sheetCandidate(editor: Pick<Editor, "getJSON"> & { state: Pick<Editor["state"], "doc"> }, sheet: SheetSchemaVersion): { doc: SheetDocument; words: number } | null {
  if (sheet === 4 || sheet === 5) {
    // ED-OGL-POPISI: a v5 sheet projects with the v5 interop, everything else as v4.
    const candidate = sheet === 5 ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
    if (!candidate.ok || !sameIds(editor, candidate.doc) || storableDocumentV4(candidate.doc) !== candidate.doc) return null;
    return { doc: candidate.doc, words: documentWordCountV4(candidate.doc) };
  }
  if (sheet === 3) {
    const candidate = tiptapToCanonicalV3(editor.getJSON());
    if (!candidate.ok || !sameIds(editor, candidate.doc) || storableDocumentV3(candidate.doc) !== candidate.doc) return null;
    return { doc: candidate.doc, words: documentWordCount(candidate.doc) };
  }
  const candidate = tiptapToCanonical(editor.getJSON());
  // `StorableInput` keeps unstorable text out of the editor; should any
  // remain, the journal would hold other text than shown, so it is refused.
  if (!candidate.ok || !sameIds(editor, candidate.doc) || storableDocument(candidate.doc) !== candidate.doc) return null;
  return { doc: candidate.doc, words: countWords(candidate.doc) };
}

/** Loads the stored document into the sheet; false when it is refused, never repaired. */
export function loadStored(editor: Editor, doc: SheetDocument, sheet: SheetSchemaVersion): boolean {
  if (sheet === 4 || sheet === 5) {
    const v4 = doc as CanonicalDocumentV4Plus;
    return v4.schemaVersion === sheet && storableDocumentV4(v4) === v4 && replaceWithStoredDocumentV4(editor.view, v4).ok;
  }
  if (sheet === 3) {
    const v3 = doc as CanonicalDocumentV3;
    return v3.schemaVersion === 3 && storableDocumentV3(v3) === v3 && replaceWithStoredDocumentV3(editor.view, v3).ok;
  }
  const v1 = doc as CanonicalDocument;
  return storableDocument(v1) === v1 && replaceWithStoredDocument(editor.view, v1).ok;
}

/**
 * The document the live view takes. The route accepts JCS v1 to v4 and wants the
 * same version as the work's revision 0, which is the sheet's own version, so a
 * v4 work publishes its v4 document like a v1 or v3 one.
 */
function liveOf(doc: SheetDocument): LiveDocument {
  return doc;
}

/**
 * The saver reports after every typed letter, mostly a snapshot equal to the last one. Keeping the old object
 * then spares the provider, and every reader of its context, a render per letter (Daniel 7. 12.: letters lagged).
 */
export function sameSnapshot<T extends object>(a: T | null, b: T | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  const keys = Object.keys(a) as (keyof T)[];
  return keys.length === Object.keys(b).length && keys.every((k) => Object.is(a[k], b[k]));
}

function wordsOf(doc: SheetDocument, sheet: SheetSchemaVersion): number {
  if (sheet === 4 || sheet === 5) return documentWordCountV4(doc as CanonicalDocumentV4Plus);
  return sheet === 3 ? documentWordCount(doc as CanonicalDocumentV3) : countWords(doc as CanonicalDocument);
}

/**
 * F4-V17-R01: the faculty template's skeleton (title lines, headings, hint paragraphs) as editor
 * blocks, put into a work that has nothing yet. Only an empty, writable sheet takes it, and
 * only once: text the author typed meanwhile is never overwritten. It is one ordinary edit,
 * so it is saved and recorded like any other; false when nothing was put in.
 */
export function seedStartContent(editor: Editor, blocks: readonly unknown[] | null | undefined): boolean {
  if (!blocks || blocks.length === 0 || !editor.isEditable || !editor.isEmpty) return false;
  return editor.chain().command(appChange()).setContent({ type: "doc", content: blocks as never[] }).run();
}

export function LocalDocumentProvider({
  scope, documentId, assignmentId = null, session = null, livePublish = false, publishHeld = false, schemaVersion, startContent, children,
}: {
  scope: string;
  documentId: string;
  /**
   * The assignment whose work `documentId` is (F1 plan `assignment`). With it
   * the sheet records, chains and sends the evidence (3d-2c2); without it no
   * request goes to `/api/evidence/*` (W6).
   */
  assignmentId?: string | null;
  session?: SessionMark | null;
  /**
   * True only when the page read that this student acknowledged the current
   * notice of the assignment (PRODUCT §5 rules 6 and 14, F-121): without it
   * the publisher is never made, so no text leaves the tab.
   */
  livePublish?: boolean;
  /**
   * True while the page shows how the teacher sees the work (#882): the
   * publisher, if any, sends nothing until the page is back to writing. It
   * is read through a ref, so a change neither reloads the journal nor
   * restarts the lock run.
   */
  publishHeld?: boolean;
  /**
   * The schema version the server confirmed for the work (PIL-K-SPREMANJE-V3).
   * Only exactly 3, with an assignment, builds the v3 sheet; an absent,
   * unknown or other version keeps the v1 sheet, journal and evidence.
   */
  schemaVersion?: number;
  /**
   * F4-V17-R01: the blocks a work with no stored text starts with (the faculty template's
   * skeleton), or null for none. Asked once per opened journal; only an empty sheet takes it, so stored text is never touched.
   */
  startContent?: () => Promise<readonly unknown[] | null>;
  children: ReactNode;
}) {
  const startContentRef = useRef(startContent);
  useLayoutEffect(() => { startContentRef.current = startContent; });
  const sheet: SheetSchemaVersion = assignmentId ? sheetSchemaVersion(schemaVersion) : 1;
  // Read by the save flush, which is made once.
  const sheetRef = useRef(sheet);
  useLayoutEffect(() => { sheetRef.current = sheet; });
  const [loadPhase, setPhase] = useState<Phase>("loading");
  // A browser without Web Locks or IndexedDB never leaves "loading" by itself:
  // it shows "unavailable" from the first render after hydration (the server
  // has no storage to judge).
  const storageMissing = useSyncExternalStore(never, noBrowserStorage, () => false);
  const phase: Phase = storageMissing && loadPhase === "loading" ? "unavailable" : loadPhase;
  // The phase as last rendered, for a sign-out that waits out the load (#874).
  const phaseRef = useRef<Phase>(phase);
  const wakeRef = useRef(new Set<() => void>());
  useEffect(() => {
    phaseRef.current = phase;
    for (const wake of [...wakeRef.current]) wake();
  }, [phase]);
  const [snapshot, setSnapshot] = useState<DocumentSnapshot | null>(null);
  const [words, setWords] = useState(0);
  const [invalid, setInvalid] = useState(false);
  /** The session ended and the last typed text did not reach this device. */
  const [lastTextLost, setLastTextLost] = useState(false);
  const [liveRejected, setLiveRejected] = useState(false);
  const [stickyLoad, setStickyLoad] = useState(false);
  // F4-EDI-R05: bumped after a decision, so the lock run reads the journal again, the kept text included (`keptText`).
  const [reloadKey, setReloadKey] = useState(0);
  // ED-POB-16: the server said this person cannot name a version of the work, so "both" is not offered again.
  const [bothRefused, setBothRefused] = useState(false);
  // Set while this tab holds the lock with an editable document.
  const logoutRef = useRef<LockedLogout | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  // Whose journal the sheet shows (`scope` and document), or null while it is empty.
  const sheetOwnerRef = useRef<string | null>(null);
  // How this tab stops once its session has ended.
  const stopRef = useRef<(() => void) | null>(null);
  const markTag = session?.tag ?? null;
  const markAt = session?.at ?? 0;
  const saverRef = useRef<DocumentSaver | null>(null);
  // Set while an evidence session writes the sheet; it alone records changes.
  const evidenceRef = useRef<EvidenceSession | null>(null);
  // PM1-R01: the origin ranges of the sheet, sent after each revision the server confirms.
  const originsRef = useRef<OriginReporter | null>(null);
  // Only watches the editor's events (3d-1c, I6); one per provider.
  const [observer] = useState(() => new SourceObserver());
  // WEB-PODRIJETLO-UNOSA: keeps a trusted IME composition open across its tasks, so its completed text is typed.
  const [composition] = useState(() => new CompositionWatch());
  // ED-NEMOGUC-UNOS-WEB: keys whose timing completed a run of the watch are not typed.
  const [pace] = useState(() => new KeyPaceWatch());
  const editorRef = useRef<Editor | null>(null);
  const readyRef = useRef(false);
  // A renewed writer (including "Ostani" after quiesce) cannot inherit an old remote decision.
  const writerGeneration = useRef(0);
  const dirtyRef = useRef(false);
  // The author changed the text of this saver; a sheet only opened never asks before the page closes.
  const typedRef = useRef(false);
  const storageAskedRef = useRef(false);
  // Only grows: every change the editor reports, confirmed or not (DAN-314).
  const editsRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Since when a change waits for its write, and how long the last write took (see save-wait.ts).
  const waitingSinceRef = useRef<number | null>(null);
  const lastWriteMsRef = useRef(0);
  // The live view's publisher (B-LIVE step 4): only while a signed-in tab
  // holds the lock and may write. It is not the evidence and never sets SYNCED.
  const publisherRef = useRef<LivePublisher | null>(null);
  // The view as last rendered, for a load or "Ostani" that ends after a change.
  const heldRef = useRef(publishHeld);
  useLayoutEffect(() => { heldRef.current = publishHeld; });

  // A change waiting out the debounce has already called `edit()`, so the saver's own snapshot says it.
  const [unconfirmedNow] = useState(() => () =>
    unconfirmedOf(phaseRef.current, saverRef.current?.snapshot() ?? null, dirtyRef.current));
  const [editsNow] = useState(() => () => editsRef.current);
  const [pendingNow] = useState(() => (): Promise<number | null> =>
    logoutRef.current ? logoutRef.current.held().catch(() => null) : Promise.resolve(null));

  // Builds and proposes the candidate for what the editor holds now.
  const flushRef = useRef(async () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
    waitingSinceRef.current = null;
    const editor = editorRef.current;
    const saver = saverRef.current;
    if (!dirtyRef.current || !editor || editor.isDestroyed || !saver || !readyRef.current) return;
    dirtyRef.current = false;
    const started = performance.now();
    const candidate = sheetCandidate(editor, sheetRef.current);
    if (!candidate) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setWords(candidate.words);
    const saved = saver.propose(candidate.doc);
    // The same candidate the journal takes, v1, v3 or v4 (INT-26, KR-V4-WEB).
    const live = liveOf(candidate.doc);
    if (live) publisherRef.current?.offer(live);
    await saved;
    lastWriteMsRef.current = performance.now() - started;
  });

  const [held] = useState(() => ({
    writes: () => phaseRef.current === "ready",
    dirty: () => dirtyRef.current,
    snapshot: () => saverRef.current?.snapshot() ?? null,
  }));
  const [lacksText] = useState(() => () => typedRef.current && sheetLacksText(held));
  const [keepText] = useState(() => () => keepSheetText({
    ...held,
    // A failed candidate is not proposed again by itself: the sheet's text counts as changed until it is written.
    save: () => { dirtyRef.current = true; return flushRef.current(); },
  }));

  const [editHeld, setEditHeld] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(holdTimer.current), []);
  const [isolatedEdit] = useState(() => createIsolatedEdit({
    onHold: (held) => {
      clearTimeout(holdTimer.current);
      if (held) holdTimer.current = setTimeout(() => setEditHeld(true), HOLD_SAID_MS);
      else setEditHeld(false);
    },
    read: () => {
      const currentEditor = editorRef.current;
      const evidence = evidenceRef.current;
      const generation = writerGeneration.current;
      if (!currentEditor || !evidence || !readyRef.current) return null;
      const available = () => generation === writerGeneration.current && readyRef.current && editorRef.current === currentEditor &&
        evidenceRef.current === evidence && saverRef.current === evidence && !currentEditor.isDestroyed;
      return {
        editor: currentEditor, evidence, publisher: publisherRef.current,
        current: () => available() && !heldRef.current,
        canResumeEditing: available,
        signedOut: () => phaseRef.current === "signed-out",
      };
    },
    flush: () => flushRef.current(),
    project: (transaction) => sheetCandidate({ state: { doc: transaction.doc }, getJSON: () => transaction.doc.toJSON() }, sheetRef.current)?.doc ?? null,
  }));

  // The schema and observers belong to the sheet. Saving and recounting words
  // should not rebuild every extension on each render of the provider.
  const extensions = useMemo(() => [...(sheet === 5 ? createEditorExtensionsV5(t.editor.placeholder) : sheet === 4 ? createEditorExtensionsV4(t.editor.placeholder) : sheet === 3 ? createEditorExtensionsV3(t.editor.placeholder) : createEditorExtensions(t.editor.placeholder)), StorableInput, ArrowCollapse, LongChapterWindow.configure({ placeholderLabel: t.editor.longChapterBlock }), ChapterNumbers, ChapterMove, SentenceMove, CroatianQuotes, DashEllipsis, observer.extension, composition.extension, pace.extension], [sheet, observer, composition, pace]);
  const editor = useEditor({
    // ArrowCollapse: a plain arrow on a selection across blocks moves the
    // caret in the editor state at once, never after the next letter (DAN-247).
    // The source observer's priority puts it before ArrowCollapse's keydown.
    // ChapterNumbers: heading numbers as decorations, never text (DAN-395).
    // CroatianQuotes: a typed straight quote becomes „ ” or ‚ ’ (WEB-1605).
    // DashEllipsis: " - " becomes " – " and "..." becomes "…" (ED-48).
    // PIL-K-SPREMANJE-V3: the v3 schema (footnote, cross reference) only for a confirmed v3 work.
    // KR-V4-WEB: the v4 schema only for a confirmed v4 work.
    extensions,
    enableCoreExtensions: coreExtensionsFor(extensions),
    editable: false,
    immediatelyRender: false,
    injectCSS: false, // the CSP refuses an injected inline style (DAN-489)
    editorProps: {
      attributes: () => ({
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": t.workspace.documentLabel,
        "aria-readonly": readyRef.current && editorRef.current?.isEditable ? "false" : "true",
        // A read-only text (the work open in another tab) stays reachable from the keyboard, so its
        // sheet can be read and scrolled without a mouse (axe scrollable-region-focusable).
        tabindex: "0",
        class: "manuscript",
        // As the prototype (docs/prototip/editor/app.js editorProps): no browser spelling marks over the text.
        spellcheck: "false",
      }),
    },
    onUpdate: () => {
      editsRef.current += 1;
      if (!readyRef.current) return;
      saverRef.current?.edit();
      dirtyRef.current = true;
      typedRef.current = true;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      waitingSinceRef.current ??= performance.now();
      const timer = setTimeout(() => {
        flushRef.current();
        // ED-POB-09: once per opened work, for the author's own text; the faculty's skeleton is not (see typedRef).
        if (markTag !== null && typedRef.current && !storageAskedRef.current) {
          storageAskedRef.current = true;
          void keepStorage();
        }
      }, saveDelay(performance.now() - waitingSinceRef.current, lastWriteMsRef.current));
      timerRef.current = timer;
      // The final keyboard update can arrive after visibilitychange. A phone
      // may suspend the 400 ms timer. Finish the transaction first, then
      // propose only the latest update, unless pagehide or cleanup already did.
      if (document.visibilityState === "hidden") {
        queueMicrotask(() => { if (timerRef.current === timer) void flushRef.current(); });
      }
    },
  }, [sheet]);
  // Set after each commit, before any timer, listener or effect of it can flush.
  useLayoutEffect(() => { editorRef.current = editor; });

  useEffect(() => (editor ? trackManuscriptEntry(editor.view.dom) : undefined), [editor]);

  // Daniel 7. 12.: at most 20 ms a letter. ProseMirror dispatches a typed letter inside the browser's input event, so every
  // panel that reads the editor on its events would be drawn before the letter. As transitions they are drawn right after it.
  // Only while typing: a click or a command draws its panels at once, as before.
  useLayoutEffect(() => {
    if (!editor) return;
    const emit = editor.emit;
    const deferred = new Set(["transaction", "update", "selectionUpdate"]);
    const typing = new Set(["beforeinput", "input", "keydown", "keypress", "textInput", "compositionend"]);
    editor.emit = function deferredEmit(this: typeof editor, ...args: Parameters<typeof emit>) {
      const event = typeof window === "undefined" ? undefined : window.event;
      // Formatting and undo change the save indicator in the same event as the document.
      // Keep IME and AltGr input on the ordinary typing path.
      const command = event?.type === "keydown" && event instanceof KeyboardEvent && (event.ctrlKey || event.metaKey) && !event.altKey && !event.isComposing;
      if (!deferred.has(args[0] as string) || !event || command || !typing.has(event.type)) return emit.apply(this, args);
      // Retire the previous save claim with the first edit of a new batch.
      // Otherwise closing the tab on that stale claim can beat the journal write.
      if (args[0] === "update" && !dirtyRef.current) return emit.apply(this, args);
      let out!: ReturnType<typeof emit>;
      startTransition(() => { out = emit.apply(this, args); });
      return out;
    } as typeof emit;
    return () => { editor.emit = emit; };
  }, [editor]);

  // Every change the author makes while the sheet is writable, with its
  // source; loading the stored document happens while it is not (3d-2c2 §2).
  useEffect(() => {
    if (!editor) return;
    const onTransaction = ({ transaction, appendedTransactions }: {
      transaction: Transaction; appendedTransactions: Transaction[];
    }) => {
      const evidence = evidenceRef.current;
      if (!evidence) return;
      const all = [transaction, ...appendedTransactions];
      const seen = observer.take(all);
      if (!readyRef.current) return;
      const source = evidence.record(all, seen, Date.now());
      originsRef.current?.note(all, source, undoDepth(editor.state), composition.composed(seen), pace.impossible);
    };
    editor.on("transaction", onTransaction);
    return () => { editor.off("transaction", onTransaction); };
  }, [editor, observer, composition, pace]);

  useEffect(() => {
    const flush = () => flushRef.current();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    // A page that closes is gone before the write it starts on `pagehide` ends. Until the last words are on the
    // device the browser asks first; an author who stays finds them saved.
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!readyRef.current || !typedRef.current) return;
      void flush();
      const saver = saverRef.current;
      if (!saver || !deviceLacksText(saver.snapshot())) return;
      event.preventDefault();
      event.returnValue = ""; // older browsers ask only for this
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!editor) return;
    const flush = flushRef.current;
    // The sheet still shows another journal: this page is now another
    // person's or document's, though no end of the session reached this tab.
    // It is emptied before anything else, with nothing to undo (F-086).
    const owner = `${scope}\n${documentId}`;
    if (sheetOwnerRef.current !== null && sheetOwnerRef.current !== owner) {
      sheetOwnerRef.current = null;
      if (!editor.isDestroyed) startFreshHistory(editor.view, "empty");
      setWords(0);
    }
    typedRef.current = false;
    let disposed = false;
    let release: (() => void) | null = null;
    const abort = new AbortController();
    // Nothing to open: the phase above already reads "unavailable".
    if (noBrowserStorage()) return;
    const locks = navigator.locks;
    // The session of this page has ended: what was typed still goes to this
    // person's journal, then the sheet is emptied so the next person at the
    // browser neither reads nor writes it. The lock is kept, so this tab
    // never opens the journal again; it goes with the page.
    const stop = () => {
      // Nothing more is published for a session that has ended.
      publisherRef.current?.stop();
      const saver = saverRef.current;
      const waiting = lacksText();
      // Reads the sheet before it is emptied below; the journal's key stays until this is written (session-key.ts).
      flush();
      if (waiting && saver) {
        void withinHoldLimit(() => saver.settled().then(() => deviceLacksText(saver.snapshot())), true, LAST_WRITE_LIMIT_MS)
          .then(setLastTextLost);
      }
      // The typed text still reaches the journal; then no timer, step or
      // listener of the evidence session outlives the session (3d-2c2 §4).
      const evidence = evidenceRef.current;
      if (evidence) {
        evidence.pause();
        void evidence.settled().then(() => evidence.close());
      }
      disposed = true;
      readyRef.current = false;
      abort.abort();
      if (!editor.isDestroyed) {
        editor.setEditable(false, false);
        startFreshHistory(editor.view, "empty");
      }
      sheetOwnerRef.current = null;
      setWords(0);
      setPhase("signed-out");
    };
    stopRef.current = stop;
    const ended = () => markTag !== null && hasEnded(browserMarkStore(), { tag: markTag, at: markAt });
    if (ended()) {
      stop();
      return;
    }
    const channel = markTag === null || typeof BroadcastChannel === "undefined"
      ? null : new BroadcastChannel(SESSION_END_CHANNEL);
    channelRef.current = channel;
    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        if (event.data === markTag) stop();
      };
    }
    // Another tab recorded an ended or a newer session; a page restored from
    // the back-forward cache missed both.
    const recheck = () => {
      if (!disposed && ended()) stop();
    };
    window.addEventListener("storage", recheck);
    window.addEventListener("pageshow", recheck);

    // Runs while this tab holds the lock; resolving releases it.
    const write = async (lock: Lock | null): Promise<void> => {
      if (!lock || disposed) return;
      // An end this tab did not hear (it was not listening yet) was recorded
      // before the tab that signed out let go of the lock.
      if (ended()) {
        stop();
        return;
      }
      setPhase("loading");
      setStickyLoad(false);
      let journal = new AtomicDexieJournal(scope);
      // An earlier sign-out was cut off after its fence: finish it before
      // anything is read. The fence exists only when nothing was unsynced,
      // so this deletes no work (journal contract, sign-in).
      try {
        if (await journal.hasPendingLogout()) {
          await journal.destroyForLogout();
          journal = new AtomicDexieJournal(scope);
        }
      } catch {
        journal.close();
        if (!disposed) setPhase("unavailable");
        return;
      }
      if (disposed) {
        journal.close();
        return;
      }
      // Only the tab holding the lock opens the work (3d-2c2 §4, one writer).
      // No evidence request leaves a tab whose sign-in has ended (F-154).
      const { saver, evidence } = createDocumentSaver({
        journal, documentId, assignmentId, current: () => !ended(), ...(sheet !== 1 ? { schemaVersion: sheet } : {}),
      });
      let publisher: LivePublisher | null = null;
      // The cleanup's flush may still emit after `setSnapshot(null)`; what the
      // old saver reports then must not come back as the next lock's notice.
      const unsubscribe = saver.subscribe((next) => {
        // load() publishes its final snapshot below together with the document.
        // Avoid a second render for intermediate notifications before it is attached.
        if (disposed || saverRef.current !== saver) return;
        // A command must retire the previous receipt as soon as its change appears.
        // Subsequent keystrokes run in deferredEmit's transition. Background
        // notifications can still yield to input (20 ms per letter).
        const publish = () => setSnapshot((old) => (sameSnapshot(old, next) ? old : next));
        if (next.state === "EDITING" || next.state === "SAVING_LOCAL") publish();
        else startTransition(publish);
        // A submission closed the package, or the server's work differs: the
        // sheet takes no more text, as nothing more would be kept or sent.
        if (writingClosed(next) && readyRef.current) {
          readyRef.current = false;
          // Cancel queued and in-flight live writes as soon as the saver closes.
          publisher?.stop();
          if (!editor.isDestroyed) editor.setEditable(false, false);
        }
      });
      // This run's own values: the refs are shared with the next run (F-125 t. 2).
      let locked: LockedLogout | null = null;
      // A sign-out elsewhere drops the key as soon as any part of the page hears of it; the sheet is written first.
      const offLastWrite = journal.beforeLocks(() => {
        // Nothing of an ended session goes out, the live copy included.
        publisher?.stop();
        void flush();
        return saver.settled();
      });
      let offConfirmed: () => void = () => {};
      let offOrigins: () => void = () => {};
      const origins = evidence ? new OriginReporter(createOriginSegmentsPort(), documentId) : null;
      try {
        const result = await saver.load();
        if (disposed) return;
        // Undo never reaches past this load: not into an earlier person's
        // or document's sheet, nor into the one emptied when a session ended.
        startFreshHistory(editor.view, "keep");
        saverRef.current = saver;
        evidenceRef.current = evidence;
        offOrigins = provideOrigins(editor, origins);
        // PM1-R01: a failed send of the ranges never reaches the writing or the saving of the text.
        if (evidence && origins) {
          originsRef.current = origins;
          offConfirmed = evidence.onConfirmed(({ revision, document }) => { void origins.confirmed(revision, document).catch(() => null); });
          if (result.kind === "ready") void origins.seed(evidence.loadedRevision(), result.document).catch(() => null);
        }
        setSnapshot(saver.snapshot());
        if (result.kind !== "unavailable" && result.document) {
          // The only way stored ids enter the editor (#226): validated, never
          // re-minted. A refused document is a journal this tab cannot trust,
          // so it stays untouched and the editor stays empty and read-only.
          const preparing = prepareDocument(result.document);
          if (preparing) {
            await preparing;
            if (disposed) return;
          }
          if (!loadStored(editor, result.document, sheet)) {
            setPhase("recovery");
            return;
          }
          setWords(wordsOf(result.document, sheet));
        }
        sheetOwnerRef.current = owner;
        if (result.kind !== "ready") {
          // Only the evidence session's own sticky state; the local saver's
          // keeps its recovery notice as before (D8).
          const sticky = evidence !== null && result.kind === "recovery" && result.reason === "sticky";
          setStickyLoad(sticky);
          setPhase(result.kind);
          // F4-EDI-R05: a sticky load keeps the lock, the journal and the evidence session until the
          // run ends, since the conflict dialog reads and takes the server's version through them.
          if (sticky) {
            await new Promise<void>((resolve) => {
              release = resolve;
              if (disposed) resolve();
            });
          }
          return;
        }
        if (!writingClosed(saver.snapshot())) {
          writerGeneration.current += 1;
          readyRef.current = true;
          editor.setEditable(true, false);
        }
        setPhase("ready");
        // F4-EDI-R05: the text of this device goes in as one change on the server's version, so the
        // saver journals it, the recorder records it and the drain sends it as a new commit.
        // KR-V4-RESOLUTION: the segment of that change is committed with a keep_local resolution over `keep.over`.
        // ED-POB-16: the journal holds the choice until that save, so a refresh or a failed load brings it here again.
        const keep = evidence?.keptText() ?? null;
        const kept = evidence !== null && keep !== null && readyRef.current &&
          evidence.keepLocal(keep.over, () => applyKeptDocument(editor, keep.document, sheet), keep.stepsNotReceived, keep.interruption);
        if (kept) {
          // The replacement raises no update itself: the change goes on as the author's own would.
          editsRef.current += 1;
          saver.edit();
          dirtyRef.current = true;
          typedRef.current = true;
          flushRef.current();
        }
        // F4-V17-R01: a work whose loaded text is empty starts with the faculty template's skeleton.
        // The evidence session always returns a document (the server's opening one, empty for a new
        // work), so "fresh" is read from the sheet itself: seedStartContent takes only an empty sheet.
        // A failed read leaves the sheet empty, as before; the author can always start typing.
        if (readyRef.current && startContentRef.current) {
          void startContentRef.current().catch(() => null).then((blocks) => {
            if (disposed || !readyRef.current || editor.isDestroyed) return;
            const typed = typedRef.current;
            // The skeleton is not the author's words: a page closed before it is saved gets it again.
            if (seedStartContent(editor, blocks)) typedRef.current = typed;
          });
        }
        // Only a signed-in person who acknowledged the notice publishes; the
        // local demo journal never does, nor a submitted work (O2, #756). A v3
        // sheet publishes under exactly these rules (INT-26): the gate does not
        // read the version.
        const submitted = saver.snapshot().closedBy === "submission";
        publisher = livePublishAllowed({ signedIn: markTag !== null, noticeAcknowledged: livePublish, submitted }) && readyRef.current
          ? createLivePublisher({
            documentId, current: () => !disposed && !ended(), held: () => heldRef.current || !readyRef.current,
            onRejectedChange: (rejected) => { if (!disposed) setLiveRejected(rejected); },
          }) : null;
        publisherRef.current = publisher;
        const own = publisher;
        // A kept local version was applied before the publisher was installed.
        // Offer that validated document instead of the superseded opening state.
        const shown = kept ? sheetCandidate(editor, sheet)?.doc : result.document;
        if (own && shown) {
          scheduleOpeningPreview(abort.signal, editsNow, () => {
            if (publisherRef.current === own && !writingClosed(saver.snapshot()) && !own.halted()) {
              own.offer(liveOf(shown));
            }
          });
        }
        // The teacher view holds it from the start: what was offered waits.
        if (!heldRef.current) own?.start();
        let logoutAttempt = 0;
        locked = {
          quiesce: async () => {
            logoutAttempt += 1;
            // Nothing typed after this point is accepted.
            flush();
            // Publishing stops before the sign-out fence (BACKEND 4.12 t. 8).
            own?.stop();
            readyRef.current = false;
            editor.setEditable(false, false);
            // No new send starts behind the dialog; the one in flight ends
            // (W4), but a server that does not answer holds nothing (#1542).
            evidence?.pause();
            return unsavedAfterSettle(saver, () => editor.isEmpty);
          },
          resume: () => {
            logoutAttempt += 1;
            if (disposed) return;
            evidence?.resume();
            if (!writingClosed(saver.snapshot())) {
              writerGeneration.current += 1;
              readyRef.current = true;
              editor.setEditable(true, false);
            }
            // "Ostani" in the teacher view keeps the publisher held (#882).
            if (readyRef.current && !heldRef.current) own?.start();
          },
          clear: async () => {
            try {
              await journal.destroyForLogout();
            } catch {
              // Unconfirmed work, or a deletion cut off after its fence: the
              // journal stays this person's, and their next sign-in finishes
              // a fenced deletion (above).
            }
          },
          // Under the same limit as the read of the whole scope: a journal
          // another tab blocks never holds the dialog back (D-118).
          held: () => withinHoldLimit<number | null>(
            async () => (await journal.read(documentId)).pending.length, null,
          ),
          // Only a submission the server confirmed in this page session: the
          // session sets `closedBy` from a 409 or an open, never from the journal.
          // Once this session has ended here, nothing more is deleted for it.
          prepareDiscard: () => withinHoldLimit<PreparedSubmissionDiscard | null>(async () => {
            const attempt = logoutAttempt;
            const shown = await journal.prepareSubmissionDiscard(documentId);
            if (!shown) return null;
            return {
              count: shown.count,
              discard: async (current) => {
                if (saver.snapshot().closedBy !== "submission") throw new Error("not_submitted");
                await shown.discard(() =>
                  current() && attempt === logoutAttempt && !disposed && !ended() && markTag !== null &&
                  currentSession(browserMarkStore())?.tag === markTag && saver.snapshot().closedBy === "submission");
              },
            };
          }, null),
        };
        // A v3 (or v4) work's journal is read under its verified opening, which only
        // the session holds (PIL-K-SPREMANJE-V3); the v1 read above is unchanged.
        if (evidence) locked.held = () => withinHoldLimit<number | null>(() => evidence.heldRows(), null);
        logoutRef.current = locked;
        await new Promise<void>((resolve) => {
          release = resolve;
          if (disposed) resolve();
        });
      } finally {
        endRun({ publisher: publisherRef, logout: logoutRef }, { publisher, logout: locked });
        if (evidenceRef.current === evidence) evidenceRef.current = null;
        if (originsRef.current === origins) originsRef.current = null;
        offConfirmed();
        offOrigins();
        evidence?.pause();
        await saver.settled();
        // Kept until here: the key may be forgotten while the run that just ended is still writing.
        offLastWrite();
        evidence?.close();
        unsubscribe();
        journal.close();
      }
    };

    locks.request(`ductus-journal:${scope}:${documentId}`, { ifAvailable: true }, (lock) => {
      if (lock) return write(lock);
      if (disposed) return undefined;
      setPhase("blocked");
      // A refused wait would leave this tab blocked for good; say instead
      // that this device does not save (an abort on cleanup is disposed).
      return void locks.request(`ductus-journal:${scope}:${documentId}`, { signal: abort.signal }, write)
        .catch(() => {
          if (!disposed) setPhase("unavailable");
        });
    }).catch(() => {
      if (!disposed) setPhase("unavailable");
    });

    return () => {
      if (stopRef.current === stop) stopRef.current = null;
      flush();
      disposed = true;
      readyRef.current = false;
      saverRef.current = null;
      setLastTextLost(false);
      // A notice belongs to the saver it came from, not to the next document.
      setSnapshot(null);
      setInvalid(false);
      // Read-only until the next lock is held, so nothing typed in between is
      // lost to the next load (the editor may outlive this effect).
      if (!editor.isDestroyed) editor.setEditable(false, false);
      abort.abort();
      release?.();
      channel?.close();
      channelRef.current = null;
      window.removeEventListener("storage", recheck);
      window.removeEventListener("pageshow", recheck);
    };
  }, [editor, scope, documentId, assignmentId, markTag, markAt, livePublish, sheet, reloadKey, editsNow]);

  // A change between writing and the teacher view (#882): the run's own
  // publisher stops at once, an answer in flight included, and starts again
  // only while this run may still write. A layout effect, after the one that
  // sets heldRef: it runs in the commit that shows the view, before a timer
  // can come due; the publisher also asks heldRef before every request.
  useLayoutEffect(() => {
    const publisher = publisherRef.current;
    if (!publisher) return;
    const action = livePublishAction({ held: publishHeld, writable: readyRef.current, halted: publisher.halted() });
    if (action === "stop") publisher.stop();
    else if (action === "start") publisher.start();
  }, [publishHeld]);

  // Writing stays stopped from here until "Ostani" or the end of the
  // session, so the count the dialog shows cannot grow behind it (I2).
  // The whole scope, as the shell counts it (O2): every document of this person.
  // A page whose session has ended stops and reads nothing (leave).
  // A click while this tab still reads its journal waits for the read, so the
  // plan comes from what the journal holds, never from an unread one (#874).
  const prepareSignOut = async (): Promise<EditorLogoutPlan | "leave"> => {
    await untilLoaded(() => phaseRef.current === "loading", (wake) => {
      wakeRef.current.add(wake);
      return () => wakeRef.current.delete(wake);
    });
    const locked = logoutRef.current;
    const plan = await editorSignOutPlan(locked && (() => locked.quiesce()), scope, { session });
    // After a submission the steps still held are never sent (3d-2c2 O3);
    // only this document's are counted as such (F-154).
    const submitted = saverRef.current?.snapshot().closedBy === "submission";
    if (plan === "leave" || !submitted) return plan;
    const shown = !plan.unsaved && locked ? await locked.prepareDiscard() : null;
    if (shown) return {
      ...plan, submitted, afterSubmission: shown.count,
      confirmDiscard: async () => {
        await shown.discard(() => logoutRef.current === locked);
        return readLogoutHold(scope, { session });
      },
    };
    const own = locked ? await locked.held() : null;
    return own === null ? { ...plan, submitted } : { ...plan, submitted, afterSubmission: own };
  };

  const staySignedIn = () => logoutRef.current?.resume();

  const signOut = async (): Promise<boolean> => {
    const locked = logoutRef.current;
    const store = browserMarkStore();
    // Taken now: a session that becomes current meanwhile stays (#1444).
    const own = markTag ?? currentSession(store)?.tag ?? null;
    if (session && hasEnded(store, session)) return false;
    const reached = await postLogout().catch(() => false);
    // Confirmed: the side bar's pins leave with the person, as on the shell's sign-out.
    if (reached) forgetAfterLogout();
    // Ended here either way; without an answer nothing calls the route again.
    const ended = endAfterLogout(store, own);
    for (const tag of ended) channelRef.current?.postMessage(tag);
    if (editor && !editor.isDestroyed) {
      editor.setEditable(false, false);
      startFreshHistory(editor.view, "empty");
    }
    sheetOwnerRef.current = null;
    // Unconfirmed work stays for this person's next sign-in (D-118).
    await withinHoldLimit(() => locked ? locked.clear() : clearWithoutEditor(scope, documentId), undefined);
    if (reached) return true;
    if (stopRef.current) stopRef.current();
    else setPhase("signed-out");
    return false;
  };

  const localText = () => {
    const current = editorRef.current;
    return current && !current.isDestroyed ? sheetCandidate(current, sheetRef.current)?.doc ?? null : null;
  };
  const conflict: ConflictOffer | null = snapshotSpeaks(phase, stickyLoad) && evidenceNotice(snapshot) === "conflict" ? {
    serverVersion: async () => {
      const read = await evidenceRef.current?.readServerVersion();
      if (read?.kind === "signed-out") return "signed-out";
      return read?.kind === "version" ? { doc: read.doc, revision: read.revision } : null;
    },
    local: localText,
    bothOffered: !bothRefused,
    resolve: async (choice: ConflictChoice, reviewedRevision: number): Promise<ConflictOutcome> => {
      const evidence = evidenceRef.current;
      const current = editorRef.current;
      if (!evidence || !current || current.isDestroyed) return "unavailable";
      const done = await resolveConflict(choice, {
        reviewedRevision,
        local: () => sheetCandidate(current, sheetRef.current)?.doc ?? null,
        keepServer: () => postTimeMachineCheckpoint(documentId, t.editor.conflictDialog.serverCopyName),
        adopt: (keep, only) => evidence.adoptServer(true, only, keep ?? undefined),
      });
      if (done === "not-holder") setBothRefused(true);
      if (done !== "done") return done;
      setReloadKey((key) => key + 1);
      return "done";
    },
  } : null;
  const undelivered: UndeliveredOffer | null = phase === "ready" && snapshot !== null && "undelivered" in snapshot && snapshot.undelivered && !snapshot.failure ? {
    serverVersion: async () => {
      const read = await evidenceRef.current?.readServerVersion();
      if (read?.kind === "signed-out") return "signed-out";
      return read?.kind === "version" ? { doc: read.doc, revision: read.revision } : null;
    },
    local: localText,
    resolve: async (choice, revision) => {
      const evidence = evidenceRef.current;
      const mine = localText();
      if (!evidence || !mine) return "unavailable";
      const result = await evidence.adoptServer(true, revision, choice === "mine" ? mine : undefined, "undelivered");
      if (result.kind !== "adopted") return result.kind;
      setReloadKey((key) => key + 1);
      return "done";
    },
  } : null;
  const blocked = phase === "blocked";
  const keptCopies = useCallback(async (): Promise<KeptCopies> => {
    // A mounted history can outlive a session. A reader belongs to exactly one journal and work.
    const read = sheetOwnerRef.current === `${scope}\n${documentId}` ? await evidenceRef.current?.salvage() : null;
    if (read) return read;
    // Without them it is said only when this device has some, or cannot tell.
    const some = await withinHoldLimit<boolean | null>(() => AtomicDexieJournal.peekCopies(scope, documentId), null);
    return some === false ? [] : some && blocked ? "elsewhere" : null;
  }, [scope, documentId, blocked]);
  const value: LocalDocumentValue = {
    documentId, editor, isolatedEdit, editHeld, phase, snapshot, words, invalid, lastTextLost, liveRejected, stickyLoad, conflict, undelivered, keptCopies, prepareSignOut, staySignedIn, signOut,
    unconfirmedNow, editsNow, pendingNow, keepText, lacksText,
  };
  return <LocalDocumentContext.Provider value={value}>{children}</LocalDocumentContext.Provider>;
}

/**
 * After sign-out, from a tab that does not write the document: deletes the
 * journal if no other tab holds the document and nothing is unconfirmed.
 * Anything else leaves it to this person's next sign-in.
 */
async function clearWithoutEditor(scope: string, documentId: string): Promise<void> {
  if (typeof indexedDB === "undefined" || !indexedDB) return;
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return;
  try {
    await locks.request(`ductus-journal:${scope}:${documentId}`, { ifAvailable: true }, async (lock) => {
      if (!lock) return;
      const journal = new AtomicDexieJournal(scope);
      try {
        await journal.destroyForLogout();
      } finally {
        journal.close();
      }
    });
  } catch {
    // Kept, under this person's scope only (D-118).
  }
}

/** Why saving stopped, as far as the saver or the provider knows. */
function failureOf({ phase, snapshot, invalid }: LocalDocumentValue): Failure | null {
  if (invalid) return "invalid";
  if (snapshot && "unreadable" in snapshot && snapshot.unreadable) return "unreadable";
  return snapshot?.failure ?? (phase === "unavailable" ? "unavailable" : null);
}

const FAILURE_TEXT: Record<Failure, string> = {
  quota: t.editor.failureQuota,
  unavailable: t.editor.failureUnavailable,
  limit: t.editor.failureLimit,
  stale: t.editor.failureStale,
  unknown: t.editor.failureUnknown,
  invalid: t.editor.failureInvalid,
  unreadable: t.workspace.openFailure.reload,
  corrupt: t.editor.recovery,
};

function showsSaverState({ phase, stickyLoad }: LocalDocumentValue): boolean {
  return snapshotSpeaks(phase, stickyLoad);
}

const EVIDENCE_TEXT = {
  conflict: t.editor.evidenceConflict,
  stopped: t.editor.sendStopped,
} as const;

export function exportText(editor: Editor): void {
  const text = workText(editor.state.doc);
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = EXPORT_FILE_NAME;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The sheet: notices, the export escape hatch and the editor itself. `lang`
 * is the language of the work (M2.10-P02; WCAG 2.2 3.1.2, D-248) and marks
 * the manuscript only: the notices above it are interface text and keep the
 * page's language. Without a known language nothing is marked.
 */
export function LocalEditor({ lang = null, lastSignedAt }: {
  lang?: WorkLanguage | null;
  /** ED-22 (NF2-P26): the server's minute of the last signed save, said while another tab holds the work. */
  lastSignedAt?: string;
} = {}) {
  const value = useLocalDocument();
  const { editor, phase } = value;
  const failure = failureOf(value);
  // A sheet in recovery could not read its local record: that notice comes
  // first, unless the evidence session read it and the server's work differs
  // (a sticky load after a reload, 3d-2c2 §3).
  // A refused send is said by the save mark and its dialog, which offers the export too; the sheet stays the student's text.
  const spoken = showsSaverState(value) ? evidenceNotice(value.snapshot) : null;
  const notice = spoken === "refused" ? null : spoken;
  const alert = phase === "signed-out" ? t.auth.signedOutElsewhere
    : notice ? EVIDENCE_TEXT[notice]
    : phase === "recovery" ? t.editor.recovery : failure ? FAILURE_TEXT[failure] : null;
  const canExport = editor !== null && (alert !== null) && !editor.isEmpty;
  return (
    <>
      {/* Live regions exist before their text does, so it is announced. */}
      <div className="editor-notice" role="alert">
        {alert ? <p>{alert}</p> : null}
        {phase === "signed-out" && value.lastTextLost ? <p>{t.auth.signedOutLastTextLost}</p> : null}
        {phase === "signed-out" ? <SignInAgain /> : null}
      </div>
      {/* Not live: inside the alert it would be read out again at every pause
          in typing. The status region by the chip already says the save. */}
      {notice === "stopped" && stoppedSaved(value.snapshot) ? (
        <p className="editor-notice">{t.editor.sendStoppedSaved}</p>
      ) : null}
      <div className="editor-notice" role="status">
        {phase === "blocked" ? <p>{t.editor.blockedHint}{lastSignedAt
          ? ` ${blockedLastSavedText(lastSignedAt)}` : null}</p>
          : phase === "ready" && value.snapshot?.closedBy === "submission" ? <p>{t.editor.submittedReadOnly}</p>
          : liveRejectedText(phase, value.liveRejected) ? <p>{liveRejectedText(phase, value.liveRejected)}</p>
          : null}
      </div>
      <EditHoldNotice held={value.editHeld} />
      {/* F4-EDI-R05: the decision between the server's version and the text of this device. */}
      {value.conflict && notice === "conflict" ? <ConflictDialog offer={value.conflict} /> : null}
      {value.undelivered ? <UndeliveredDialog offer={value.undelivered} /> : null}
      {canExport ? (
        <button type="button" className="btn editor-export" onClick={() => exportText(editor)}>
          {t.editor.exportText}
        </button>
      ) : null}
      {notice === "stopped" ? <StoppedReport /> : null}
      {/* `data-phase` is for tests and styling only; it carries no text. */}
      <EditorContent editor={editor} className="editor-surface" data-phase={phase} lang={lang ?? undefined} />
    </>
  );
}

/**
 * A new sign-in through the login route (D-09), back to this page; /prijava
 * would forward a kept cookie straight back here (#1444).
 */
function SignInAgain() {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.currentTarget.href = signInHref(window.location.pathname + window.location.search);
  };
  return (
    <p>
      <a className="btn" href={signInHref("/")} onClick={onClick}>{t.auth.signInAgain}</a>
    </p>
  );
}

/** The short note when the live view refused this version of the work; only while the sheet is writable. */
export function liveRejectedText(phase: Phase, rejected: boolean): string | null {
  return phase === "ready" && rejected ? t.editor.liveRejected : null;
}

/** What the save chip says, or null while the journal is still being read. */
function chipOf(value: LocalDocumentValue): LocalChip | null {
  const failure = failureOf(value);
  return localChip({
    blocked: value.phase === "blocked",
    // A sticky load says its own state: CONFLICT stays "Sukob" after a reload.
    recoveryRequired: (value.phase === "recovery" && !value.stickyLoad) || failure === "corrupt",
    // DAN-699: a stopped recorder never shows "Spremljeno na uređaju" as if
    // all were well; its notice says what stays on the device. A refused send
    // is no "Spremljeno na uređaju, šalje se" either.
    failed: failure !== null || (showsSaverState(value) && ["stopped", "refused"].includes(evidenceNotice(value.snapshot) ?? "")),
    saverState: showsSaverState(value) ? value.snapshot?.state ?? null : null,
  });
}

/**
 * The save state in the status bar (#197 step 1 and line 53). The chip itself
 * is not live: it changes when typing starts and again when it pauses, which
 * a screen reader would read out over the typing. The polite region beside it
 * says only that the text is now on the device (attack 14), and only once
 * something was typed in this tab: opening a document that is already stored
 * changes nothing worth announcing. A failure is announced by the alert above
 * the sheet, a blocked tab by its status notice.
 */
export function LocalSaveChip() {
  const value = useLocalDocument();
  const chip = chipOf(value);
  const said = saveAnnouncement(chip?.state ?? null, showsSaverState(value) ? value.snapshot : null);
  const [edited, setEdited] = useState(false);
  if (!edited && said.typing) setEdited(true);
  return (
    <>
      {chip ? (
        // `data-state` is for tests only; the label carries the meaning.
        <span className="sync-chip" data-tone={chip.tone} data-state={chip.state}>
          <span className="sync-chip__dot" aria-hidden="true" />
          {chip.text}
        </span>
      ) : null}
      <span className="visually-hidden" role="status">
        {!edited ? null : said.saved === "durable" ? chip?.text : said.saved === "stoppedSaved" ? t.editor.sendStoppedSaved : null}
      </span>
    </>
  );
}

/**
 * WEB-14b: what the page's status bar reads (StatusBar `statusSaveOf`): the
 * provider's phase and the very state `LocalSaveChip` would show, never the
 * stored state on its own.
 */
export function useLocalSaveRead(): { phase: Phase; state: SyncState | null; receiptVerified: boolean; awaitingReply: boolean; localOnError?: boolean; confirmedAt?: string } {
  const value = useLocalDocument();
  const chip = chipOf(value);
  const state = chip === null || chip.state === "blocked" ? null : chip.state;
  // INT-11: the saver's own result of the receipt check, not a guess from the state.
  const sendError = state === "ERROR" && value.phase === "ready" && failureOf(value) === null;
  const awaitingReply = sendError && value.snapshot?.awaitingReply === true;
  // ERROR also masks local failures and a stopped recorder that may still be writing.
  const localOnError = sendError && (value.snapshot?.state === "ERROR" || stoppedSaved(value.snapshot));
  return { phase: value.phase, state, awaitingReply, localOnError, confirmedAt: value.snapshot?.confirmedAt, receiptVerified: state === "SYNCED" && value.snapshot?.receiptVerified === true };
}

/**
 * ED-01c (NF2-P2 c): how many changes wait to be sent, read again whenever
 * the saver reports or the network changes; null while it is not known.
 */
export function useLocalPending(online: boolean): number | null {
  const { snapshot, pendingNow } = useLocalDocument();
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    void pendingNow().then((n) => {
      if (current) setPending(n);
    });
    return () => {
      current = false;
    };
  }, [snapshot, online, pendingNow]);
  return pending;
}

/** States in which this tab is putting the text on the device. */
const SAVING_ON_DEVICE: readonly LocalChip["state"][] = ["EDITING", "SAVING_LOCAL", "LOCAL_DURABLE"];

/**
 * True while this tab writes the document and its saves reach the journal:
 * the same condition under which the chip may show a local state, so the
 * offline notice (F-8) never says text is saved on the device while the
 * chip or a notice says saving has stopped.
 */
export function useLocalSavingOnDevice(): boolean {
  const state = chipOf(useLocalDocument())?.state;
  return state !== undefined && SAVING_ON_DEVICE.includes(state);
}

/**
 * Read-only view for the status bar (FE-D6): whether the journal is still
 * being read, and the words of the document as last proposed to it.
 */
export function useLocalStatus(): { loading: boolean; words: number } {
  const { phase, words } = useLocalDocument();
  return { loading: phase === "loading", words };
}

/**
 * The sign-out button of the workspace bar (F-5, D-118) and its dialog
 * (FE-D7). Disabled only while writing stops or a sign-out runs, which
 * includes waiting, at most `LOGOUT_LOAD_LIMIT_MS`, for a journal this tab
 * is still reading (#874): whatever the
 * journal or the tab holds, the dialog always offers "Odjavi se", so the
 * session can always be ended (I1). Without script the form posts to the
 * logout route directly, which ends it as well.
 */
export function LocalLogout({
  buttonClassName = "btn",
  action = "/api/auth/logout",
  afterSignOut = followLogoutNatively,
  keepCopy,
  unsavedWarning,
  renderTrigger = (trigger) => trigger,
}: {
  buttonClassName?: string;
  action?: string;
  afterSignOut?: () => void;
  keepCopy?: (text: string | null) => boolean;
  unsavedWarning?: string;
  renderTrigger?: (trigger: ReactNode) => ReactNode;
} = {}) {
  const { editor, phase, prepareSignOut, staySignedIn, signOut, unconfirmedNow } = useLocalDocument();
  const [preparing, setPreparing] = useState(false);
  const [plan, setPlan] = useState<EditorLogoutPlan | null>(null);
  const [working, setWorking] = useState(false);
  const [signedOutHere, setSignedOutHere] = useState(false);
  const [keptOnDevice, setKeptOnDevice] = useState<boolean>();
  const preparedRef = useRef<LogoutPlan>({ unsaved: false, pending: null });
  const buttonRef = useRef<HTMLButtonElement>(null);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (preparing || plan) return;
    setPreparing(true);
    void prepareSignOut()
      // Writing has stopped either way; an unknown count shows no number.
      .catch((): LogoutPlan => ({
        unsaved: Boolean(keepCopy && editor && !editor.isDestroyed && !editor.isEmpty && unconfirmedNow()),
        pending: null,
      }))
      .then((next) => {
        // The page's session has ended: `/` renders under the browser's cookie.
        if (next === "leave") {
          window.location.assign("/");
          return;
        }
        setPreparing(false);
        preparedRef.current = next;
        // Nothing at all stays on this device: no dialog (O1, #476 c.6396707923).
        if (nothingHeld(next)) confirm(next);
        else setPlan(next);
      });
  };
  const confirm = (next = preparedRef.current) => {
    if (working) return;
    setWorking(true);
    if (keepCopy) {
      let kept = Boolean(next.copies || next.pending || next.kept);
      try {
        const copySaved = next.unsaved && editor && !editor.isDestroyed &&
          keepCopy(editor.getText({ blockSeparator: "\n\n" }));
        if (!copySaved && kept && phase === "ready" && unconfirmedNow()) {
          keepCopy(null);
        }
        kept = kept || Boolean(copySaved);
      } catch {
        // A failure to keep the extra copy never holds the sign-out.
      }
      setKeptOnDevice(kept);
    }
    // Without the server's answer the dialog says it ended here (D-118).
    const failure = () => {
      setPlan((open) => open ?? preparedRef.current);
      setSignedOutHere(true);
      setWorking(false);
    };
    void signOut().then((done) => {
      if (done) afterSignOut();
      else failure();
    }, failure);
  };
  const stay = () => {
    setPlan(null);
    if (!signedOutHere) staySignedIn();
  };
  // Focus goes back to "Odjava" once the dialog has closed: while the modal
  // is open, the button behind it is inert and cannot take focus.
  const confirmDiscard = plan?.confirmDiscard;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (plan) wasOpen.current = true;
    else if (wasOpen.current) {
      wasOpen.current = false;
      buttonRef.current?.focus();
    }
  }, [plan]);
  return (
    <>
      {renderTrigger(<form method="post" action={action} onSubmit={onSubmit}>
        <button ref={buttonRef} type="submit" className={buttonClassName} disabled={preparing || working || signedOutHere}>
          {preparing || working ? t.auth.loggingOut : t.auth.logout}
        </button>
      </form>)}
      {plan ? (
        <LogoutDialog
          plan={plan}
          working={working}
          signedOutHere={signedOutHere}
          keptOnDevice={keptOnDevice}
          unsavedWarning={unsavedWarning}
          onConfirm={() => confirm(plan)}
          onStay={stay}
          copies={plan.copies}
          onExport={() => {
            if (editor && !editor.isDestroyed) exportText(editor);
          }}
          // A session ended in another tab leaves no deletion in this dialog.
          onDiscardAfterSubmission={phase === "signed-out" || !confirmDiscard ? undefined : async () => {
            // Gone from this device: the dialog counts what the journal still holds.
            const read = await confirmDiscard();
            setPlan((open) => open === plan ? planAfterDiscard(open, read) : open);
          }}
        />
      ) : null}
    </>
  );
}

