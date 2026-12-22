"use client";

// The student's submitted work. The screen itself is the accepted prototype's markup, script and styles (uzor/);
// this component only starts it, gives it the data, the text from our engine and the actions, and stops it.
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createApi } from "@/client/api";
import { replyComment, type ReplyOutcome } from "@/client/comments";
import { downloadBlob } from "@/components/editor/EarlierDraft";
import { readSheetTheme } from "@/lib/ui/sheet-theme";
import { setSheetTheme } from "@/components/shell/useSheetTheme";
import { saveTheme } from "@/components/shell/theme";
import { anchorRange } from "../../../../../../editor-core/src/editor/comment-anchor";
import { downloadPlainText, plainTextFileName, workToPlainText } from "../../../editor/ogl-alati/plain-text";
import type { CountNode } from "../../../editor/ogl-alati/word-count";
import { receiptPdf } from "../receipt/pdf";
import { readSubmittedBlocks, SubmittedWork } from "../SubmittedWork";
import type { SubmittedBlock } from "../submitted-text";
import { radOf, type Byline, type Moments, type Texts } from "./data";
import { readAfterSubmission, type AfterSubmission } from "./read";
import { mountSubmitted, type Look, type Place, type Ports } from "./uzor/student";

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
  editor.view.dispatch(tr.setMeta(placeKey, at ? DecorationSet.create(doc, [Decoration.inline(at.from, at.to, { nodeName: "mark", class: "fr-hit" })]) : DecorationSet.empty));
}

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
  const [slots, setSlots] = useState<{ sheet: HTMLElement; extra: HTMLElement } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor | null>(null);
  const screen = useRef<ReturnType<typeof mountSubmitted> | null>(null);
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

  useEffect(() => {
    const host = root.current!;
    let live = true;
    const loading = new Set<number>();
    const refresh = async () => {
      const read = await readAfterSubmission(assignmentId).catch(() => null);
      if (!live) return;
      if (read?.kind === "ready") setWork(read.work);
      else if (read?.kind === "signedOut") now.current.props.onSignedOut();
    };
    const sheet = document.createElement("div"), extra = document.createElement("div");
    const print = () => {
      const page = document.createElement("div");
      page.id = "fr-print";
      page.className = "fr-sheet";
      const cover = host.querySelector(".fr-cover");
      if (cover) page.append(cover.cloneNode(true));
      page.append(sheet.cloneNode(true));
      host.append(page);
      try { window.print(); } finally { page.remove(); }
    };
    const ports: Ports = {
      mark: MARK, sheet, extra, print, look: readLook, saveLook,
      highlight: (place) => showPlace(editor.current, place),
      refresh: () => void refresh(),
      loadVersion: (revision) => {
        const version = now.current.work.versions.find((v) => v.revision === revision);
        if (!version || loading.has(revision)) return;
        loading.add(revision);
        void readSubmittedBlocks(version.documentId, revision).then((blocks) => {
          loading.delete(revision);
          if (live) keep(revision, blocks);
        });
      },
      reply: async (id, text) => {
        const outcome = await replyComment(id, text, () => live).catch(() => "unavailable" as const);
        if (outcome !== "ok") return REFUSED[outcome];
        await refresh();
        return null;
      },
      download: async (what) => {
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
        if (pdf.kind === "ok") { downloadBlob(pdf.blob, pdf.filename); return null; }
        return pdf.kind === "signedOut" ? "Prijava je istekla. Ponovno se prijavi." : "Potvrdu trenutačno nije moguće preuzeti. Pokušaj ponovno.";
      },
      openEditor: () => now.current.props.onContinue(),
      applyLook: ({ theme, paper, size, sans }) => {
        document.documentElement.dataset.theme = theme;
        host.dataset.paper = paper;
        host.style.setProperty("--reading-size", String(size / 100));
        host.classList.toggle("sanserif", sans);
      },
    };
    const mounted = mountSubmitted(host, now.current.rad, ports);
    screen.current = mounted;
    setSlots({ sheet, extra });
    return () => {
      live = false;
      screen.current = null;
      mounted.destroy();
      host.replaceChildren();
    };
  }, [assignmentId, keep]);

  // A version that failed is asked for again only when the student asks for it.
  useEffect(() => { screen.current?.update(rad); }, [rad]);

  return (
    <>
      <div ref={root} data-predani-rad="" />
      {slots && createPortal(<SubmittedWork documentId={submitted.documentId} revision={submitted.revision} assignmentId={assignmentId}
        showToolbar={false} onEditor={onEditor} onBlocks={onBlocks} />, slots.sheet)}
      {slots && createPortal(children, slots.extra)}
    </>
  );
}
