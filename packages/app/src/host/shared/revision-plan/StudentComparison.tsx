import type { HostSectionContext } from "@/components/editor/EditorPageWork";
import { useEffect, useMemo, useState } from "react";
import { useSettledDoc } from "@/components/editor/use-editor-read";
import type { TextAnchor } from "@/domain/collaboration";
import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop";
import { readEarlierPlace, type EarlierPlace } from "../../editor/comments/earlier-place";
import { wordDiff } from "../text-diff/word-diff";
import s from "./plan.module.css";

type Editor = NonNullable<HostSectionContext["editor"]>;
export type PendingVersions = NonNullable<Parameters<typeof readEarlierPlace>[4]>;
type Doc = Editor["state"]["doc"];
type Original = Extract<EarlierPlace, { kind: "found" }>;
const index = new WeakMap<Doc, Map<string, Doc | null>>();

// Index a settled editor snapshot once. Repeated IDs cannot identify a unique passage.
export function currentParagraph(doc: Doc, id: string) {
  let blocks = index.get(doc);
  if (!blocks) {
    const byId = new Map<string, Doc | null>();
    doc.descendants(node => {
      if (!node.isTextblock) return true;
      const key = node.attrs[NODE_ID_ATTRIBUTE];
      if (typeof key === "string") byId.set(key, byId.has(key) ? null : node);
      return false;
    });
    index.set(doc, byId);
    blocks = byId;
  }
  const block = blocks.get(id);
  if (!block) return null;
  let text = "";
  block.forEach(child => { text += child.isText ? child.text : child.type?.name === "hardBreak" ? "\n" : ""; });
  return text;
}

export function comparisonRange(original: Original, current: string) {
  const { before, quote, after } = original;
  const end = current.length - after.length;
  // Chromium can substitute a non-breaking space next to a freshly replaced selection.
  // Match equal-length boundaries only. Preserve the actual text in the full view.
  const spaces = (text: string) => text.replace(/\u00a0/g, " ");
  const exact = end >= before.length && spaces(current.slice(0, before.length)) === spaces(before)
    && spaces(current.slice(end)) === spaces(after);
  return exact
    ? { previous: quote, now: current.slice(before.length, end), paragraph: false }
    : { previous: before + quote + after, now: current, paragraph: true };
}

function Comparison({ original, current }: { original: Original; current: string }) {
  const [whole, setWhole] = useState(false);
  const range = comparisonRange(original, current);
  const paragraph = whole || range.paragraph;
  const previous = paragraph ? original.before + original.quote + original.after : range.previous;
  const now = paragraph ? current : range.now;
  const parts = useMemo(() => previous === now ? null : wordDiff(previous, now), [previous, now]);
  if (previous === now) return <><q>{original.quote}</q><small>Tekst odlomka nije se promijenio.</small></>;
  return <div className={s.comparison}>
    {paragraph && <small>Usporedba cijelog odlomka</small>}
    <b>Prije, V{original.revision}</b>
    <div>{parts ? parts.map((part, i) => part.kind === "added" ? null :
      part.kind === "removed" ? <del key={i}>{part.text}</del> : part.text) : previous}</div>
    <b>Sada</b>
    <div>{!now.trim() ? <em>{paragraph ? "Odlomak je prazan." : "Navod je uklonjen."}</em> :
      parts ? parts.map((part, i) => part.kind === "removed" ? null :
        part.kind === "added" ? <ins key={i}>{part.text}</ins> : part.text) : now}</div>
    {!range.paragraph && (original.before || original.after) &&
      <button type="button" data-bare="" aria-expanded={whole} onClick={() => setWhole(!whole)}>
        {whole ? "Prikaži samo izmjenu" : "Prikaži cijeli odlomak"}
      </button>}
  </div>;
}

export function StudentComparison({ documentId, editor, revision, anchor, pending }: {
  pending: PendingVersions; documentId: string; editor: Editor; revision: number; anchor: TextAnchor;
}) {
  const doc = useSettledDoc(editor);
  const current = useMemo(() => doc && currentParagraph(doc, anchor.nodeId), [doc, anchor.nodeId]);
  const [original, setOriginal] = useState<EarlierPlace>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readEarlierPlace(documentId, anchor, revision, undefined, pending).then(place => {
      if (active) setOriginal(place);
    });
    return () => { active = false; };
  }, [documentId, anchor, revision, attempt, pending]);
  if (current === null) return <><q>{anchor.quote}</q><small>Izvorni odlomak nije moguće prepoznati u radu.</small></>;
  if (original?.kind === "found") return <Comparison original={original} current={current} />;
  return <>
    <q>{anchor.quote}</q>
    <small role="status">{!original ? "Uspoređujem tekst…" : original.kind === "notInVersion"
      ? "Navod nije pronađen u izvornoj verziji." : "Izvorna verzija nije dostupna za usporedbu."}</small>
    {original && <button type="button" data-bare="" onClick={() => {
      setOriginal(undefined);
      setAttempt(n => n + 1);
    }}>Ponovi usporedbu</button>}
  </>;
}
