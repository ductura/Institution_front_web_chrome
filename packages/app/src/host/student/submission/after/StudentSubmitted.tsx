"use client";

// The student's submitted work. The screen itself is the accepted prototype's markup, script and styles (uzor/);
// this component only gives it the data, the text from our engine and the actions.
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

import { createApi } from "@/client/api";
import { replyComment, type ReplyOutcome } from "@/client/comments";
import { downloadBlob } from "@/components/editor/EarlierDraft";
import { saveTheme } from "@/components/shell/theme";
import { setSheetTheme } from "@/components/shell/useSheetTheme";
import { readSheetTheme } from "@/lib/ui/sheet-theme";

import { anchorRange } from "../../../../../../editor-core/src/editor/comment-anchor";
import { downloadPlainText, plainTextFileName, workToPlainText } from "../../../editor/ogl-alati/plain-text";
import type { CountNode } from "../../../editor/ogl-alati/word-count";
import CopiedScreen, { type CopiedPlace } from "../../../submitted/CopiedScreen";
import "../../../submitted/uzor/style.ograden.css";
import "../../../submitted/uzor/reader.ograden.css";
import { receiptPdf } from "../receipt/pdf";
import { readSubmittedBlocks, SubmittedWork } from "../SubmittedWork";
import type { SubmittedBlock } from "../submitted-text";
import { radOf, type Byline, type Moments, type Texts } from "./data";
import { readAfterSubmission, type AfterSubmission } from "./read";
import "./uzor/student.ograden.css";
import { mountSubmitted, type Look, type Place, type Rad } from "./uzor/student";

const MARK = '<img width="34" height="31" alt="" src="/favicon.svg">';
const LOOK_KEY = "ductura.predani-rad.prikaz";

/** Why a reply did not go out; the typed text stays in the field. */
const REFUSED: Record<Exclude<ReplyOutcome, "ok">, string> = {
  signedOut: "Prijava je istekla. Kopiraj odgovor pa se ponovno prijavi.",
  forbidden: "Na ovaj komentar ne možeš odgovoriti.",
  conflict: "Komentar je u međuvremenu riješen. Odgovor nije poslan.",
  invalid: "Odgovor nije poslan. Provjeri tekst.",
  // No answer: the server may have kept it, so it must not say that nothing was sent.
  unavailable: "Nije potvrđeno da je odgovor poslan. Osvježi komentare prije ponovnog slanja.",
};

const placeKey = new PluginKey<DecorationSet>("submitted-place");
const placePlugin = () => new Plugin<DecorationSet>({
  key: placeKey,
  state: { init: () => DecorationSet.empty, apply: (tr, set) => (tr.getMeta(placeKey) as DecorationSet | undefined) ?? set.map(tr.mapping, tr.doc) },
  props: { decorations: (state) => placeKey.getState(state) },
});

function showPlace(editor: Editor | null, place: Place | null) {
  if (!editor || editor.isDestroyed) return;
  const { doc, tr } = editor.state;
  const at = place && anchorRange(doc, { nodeId: place.block as never, quote: place.quote, prefix: "", suffix: "", startHint: place.start, endHint: place.end });
  const marks = at ? [Decoration.inline(at.from, at.to, { nodeName: "mark", class: "fr-hit" })] : [];
  editor.view.dispatch(tr.setMeta(placeKey, DecorationSet.create(doc, marks)));
}

// How the page looks is a preference of this browser; nothing of the work is kept here.
function readLook(): Look {
  const look: Look = { theme: document.documentElement.dataset.theme === "light" ? "light" : "dark", paper: "light", size: 100, sans: false };
  try {
    look.paper = readSheetTheme(window.localStorage);
    const kept = JSON.parse(window.localStorage.getItem(LOOK_KEY) ?? "{}") as Partial<Look>;
    if (typeof kept.size === "number" && kept.size >= 80 && kept.size <= 150) look.size = kept.size;
    look.sans = kept.sans === true;
  } catch { /* The defaults stand. */ }
  return look;
}

function saveLook({ theme, paper, size, sans }: Look) {
  setSheetTheme(paper);
  try {
    saveTheme(window.localStorage, theme);
    window.localStorage.setItem(LOOK_KEY, JSON.stringify({ size, sans }));
  } catch { /* The choice lasts this visit. */ }
}

function printSheet(root: HTMLElement, sheet: HTMLElement) {
  const copy = document.createElement("div");
  copy.id = "fr-print";
  copy.className = "fr-sheet";
  const cover = root.querySelector(".fr-cover");
  if (cover) copy.append(cover.cloneNode(true));
  copy.append(sheet.cloneNode(true));
  root.append(copy);
  try { window.print(); } finally { copy.remove(); }
}

export type StudentSubmittedProps = Moments & {
  readonly assignmentId: string;
  readonly work: AfterSubmission;
  readonly title: string;
  readonly byline: Byline;
  readonly replay: string | null;
  /** What the app shows with a submitted work beyond the prototype: withdrawal, attachments, grade. */
  readonly children?: ReactNode;
  readonly onSignedOut: () => void;
  readonly onContinue: () => void;
};

export default function StudentSubmitted(props: StudentSubmittedProps) {
  const { assignmentId, title, byline, replay, moment, day, children } = props;
  const [work, setWork] = useState(props.work);
  const [texts, setTexts] = useState<Texts>(new Map());
  const editor = useRef<Editor | null>(null);
  const { submitted } = work;
  const rad = useMemo(() => radOf(work, texts, { title, byline, replay, moment, day }), [work, texts, title, byline, replay, moment, day]);
  const now = useRef({ rad, props, work });
  now.current = { rad, props, work };

  const keep = useCallback((revision: number, blocks: readonly SubmittedBlock[] | null) => setTexts((old) => new Map(old).set(revision, blocks)), []);
  const onBlocks = useCallback((blocks: readonly SubmittedBlock[] | null) => keep(submitted.revision, blocks), [keep, submitted.revision]);
  const onEditor = useCallback((next: Editor | null) => {
    editor.current = next;
    next?.registerPlugin(placePlugin());
  }, []);

  const download = async (what: "proof" | "text" | "review"): Promise<string | null> => {
    const { rad: shown, props: { title: name } } = now.current;
    if (what === "review") {
      if (shown.conclusion) downloadPlainText(`${name}\n${shown.conclusion.at}\n\n${shown.conclusion.body}`, plainTextFileName(`Osvrt ${name}`));
      return null;
    }
    if (what === "text") {
      const content = editor.current?.getJSON().content;
      if (!content) return "Tekst rada trenutačno nije moguće preuzeti.";
      downloadPlainText(workToPlainText(content as CountNode[]), plainTextFileName(name));
      return null;
    }
    const pdf = await receiptPdf(createApi(), assignmentId);
    if (pdf.kind === "ok") {
      downloadBlob(pdf.blob, pdf.filename);
      return null;
    }
    return pdf.kind === "signedOut" ? "Prijava je istekla. Ponovno se prijavi." : "Potvrdu trenutačno nije moguće preuzeti. Pokušaj ponovno.";
  };

  const start = ({ page, root, slots, signal }: CopiedPlace<"sheet" | "extra">, first: Rad) => {
    const loading = new Set<number>();
    const refresh = async () => {
      const read = await readAfterSubmission(assignmentId).catch(() => null);
      if (signal.aborted) return;
      if (read?.kind === "ready") setWork(read.work);
      else if (read?.kind === "signedOut") now.current.props.onSignedOut();
    };
    return mountSubmitted(root, first, {
      ...slots, mark: MARK, look: readLook, saveLook, download,
      print: () => printSheet(root, slots.sheet),
      highlight: (place) => showPlace(editor.current, place),
      refresh: () => void refresh(),
      loadVersion: (revision) => {
        const version = now.current.work.versions.find((v) => v.revision === revision);
        if (!version || loading.has(revision)) return;
        loading.add(revision);
        // Asked again after a failure: the screen shows that it is loading.
        setTexts((old) => { const next = new Map(old); next.delete(revision); return next; });
        void readSubmittedBlocks(version.documentId, revision).then((blocks) => {
          loading.delete(revision);
          if (!signal.aborted) keep(revision, blocks);
        });
      },
      reply: async (id, text) => {
        const outcome = await replyComment(id, text, () => !signal.aborted).catch(() => "unavailable" as const);
        if (outcome !== "ok") return REFUSED[outcome];
        await refresh();
        return null;
      },
      openEditor: () => now.current.props.onContinue(),
      applyLook: ({ theme, paper, size, sans }) => {
        document.documentElement.dataset.theme = theme;
        page.dataset.paper = paper;
        page.style.setProperty("--reading-size", String(size / 100));
        page.classList.toggle("sanserif", sans);
      },
    });
  };

  return (
    <CopiedScreen name={assignmentId} data={rad} start={start} slots={{
      sheet: <SubmittedWork documentId={submitted.documentId} revision={submitted.revision} assignmentId={assignmentId}
        showToolbar={false} onEditor={onEditor} onBlocks={onBlocks} />,
      extra: children,
    }} />
  );
}
