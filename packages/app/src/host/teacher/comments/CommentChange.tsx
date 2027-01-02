import { DiffView } from "@ductura/ui";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useMemo, useEffectEvent, useState, type ReactNode } from "react";
import type { CommentThread } from "@/client/comments";
import { blockText, commentBlocks, type LiveBlock, type LiveTextDocument } from "@/components/teacher/comment-place";
import type { TextAnchor } from "@/domain/collaboration";
import { readEarlierPlace, type EarlierPlace } from "../../editor/comments/earlier-place";
import { wordDiff } from "../../shared/text-diff/word-diff";
import { previousPassage, type PendingComparisons, type PreviousPassage } from "./previous-passage";
import s from "./change.module.css";

type ReviewText = {
  documentId: string;
  edition: number | "live";
  pending: NonNullable<Parameters<typeof readEarlierPlace>[4]>;
  comparisons: PendingComparisons;
  blocks: ReadonlyMap<string, LiveBlock>;
};
const TextContext = createContext<ReviewText | null>(null);

export function ReviewTextProvider({ documentId, doc, edition, children }: {
  documentId: string; doc?: LiveTextDocument | null; edition: number | "live" | null; children: ReactNode;
}) {
  const value = useMemo<ReviewText | null>(() => doc && edition !== null ? {
    documentId, edition, pending: new Map(), comparisons: new Map(), blocks: new Map(commentBlocks(doc).map(block => [block.id, block])),
  } : null, [doc, documentId, edition]);
  return <TextContext.Provider value={value}>{children}</TextContext.Provider>;
}

export function CommentChange({ thread, expand }: { thread: CommentThread; expand?: boolean }) {
  const review = useContext(TextContext);
  const { anchor, revision } = thread;
  if (!review || !anchor || revision === null || thread.comments[0]?.role !== "teacher" ||
      !thread.comments[0].body || (review.edition !== "live" && review.edition < revision)) return null;
  // OC-51: the comment's own version is shown, so there is no later change to open: say so.
  if (review.edition === revision) return <div className={s.change} data-comment-change="">
    <p role="note">Komentar je na prikazanoj verziji, pa nema izmjena za usporedbu.</p>
  </div>;
  // A rewritten quote may no longer resolve. Only the original block id can link the paragraphs.
  const block = review.blocks.get(anchor.nodeId);
  // A submitted comparison belongs to exactly the text we asked about. Live
  // edits can still reuse the earlier paragraph verified by its identifier.
  const snapshot = review.edition === "live" || !block ? null : blockText(block);
  return <Disclosure key={JSON.stringify([review.documentId, review.edition, thread.id, revision, anchor, snapshot])}
    expand={expand} review={review} revision={revision} anchor={anchor} />;
}

function Disclosure({ review, revision, anchor, expand }: { expand?: boolean; review: ReviewText; revision: number; anchor: TextAnchor }) {
  const [open, setOpen] = useState(!!expand);
  const [lastExpand, setLastExpand] = useState(expand);
  if (lastExpand !== expand) {
    setLastExpand(expand);
    setOpen(!!expand);
  }
  const pending = useRef<symbol | null>(null);
  useLayoutEffect(() => () => { pending.current = null; }, []);
  const [result, setResult] = useState<EarlierPlace | PreviousPassage | null>(null);
  const [loading, setLoading] = useState(false);
  const block = review.blocks.get(anchor.nodeId);
  async function load() {
    if (pending.current || !block) return;
    const token = Symbol();
    pending.current = token;
    setLoading(true);
    const original = await readEarlierPlace(review.documentId, anchor, revision, undefined, review.pending);
    if (pending.current !== token) return;
    const next = (original.kind === "noVersion" || original.kind === "unavailable") && review.edition !== "live"
      ? await previousPassage(review.documentId, revision, review.edition, anchor, blockText(block), review.comparisons)
      : original;
    if (pending.current !== token) return;
    setResult(next);
    pending.current = null;
    setLoading(false);
  }
  const loadOnOpen = useEffectEvent(load);
  useEffect(() => {
    if (open && !result) void loadOnOpen();
  }, [open, result, block]);
  return <div className={s.change} data-comment-change="">
    <button type="button" aria-expanded={open} onClick={(event) => {
      const button = event.currentTarget;
      if (!open && button.getBoundingClientRect().bottom > window.innerHeight * .55) {
        requestAnimationFrame(() => button.scrollIntoView({ block: "start" }));
      }
      setOpen(!open);
    }}>{open ? "Sakrij usporedbu" : "Usporedi odlomak"}<span aria-hidden="true">{open ? "−" : "+"}</span></button>
    {open && <div className={s.body}>
      <strong>V{revision} → {review.edition === "live" ? "prikazani tekst" : "V" + review.edition}</strong>
      <p>Uz komentar „{anchor.quote}”</p>
      {!block ? <p role="status">U prikazanom tekstu nema odlomka s istom oznakom.</p> :
        loading ? <p role="status">Učitavam odlomak…</p> :
        result?.kind === "textMatch" ? <TextMatch match={result} current={blockText(block)} /> :
        result?.kind === "found" ? <Passage original={result} current={blockText(block)} /> :
        <>
          <p role="status">{result?.kind === "notInVersion" ? "Položaj navoda u ranijoj verziji nije moguće pouzdano potvrditi." :
            "Ranija verzija nije dostupna za usporedbu."}</p>
          <button type="button" onClick={load}>Pokušaj ponovno</button>
        </>}
    </div>}
  </div>;
}

// These are two independently readable texts, not a history of the selection.
function TextMatch({ match, current }: { match: Extract<PreviousPassage, { kind: "textMatch" }>; current: string }) {
  const earlier = match.before + match.quote + match.after;
  const parts = useMemo(() => earlier === current ? null : wordDiff(earlier, current), [earlier, current]);
  return <>
    <p role="status">Usporedba nema oznake odlomaka. Podudaranje teksta ne potvrđuje da je riječ o istom odlomku ili njegovoj izmjeni.</p>
    {parts && <p>Istaknute su razlike između dvaju tekstova.</p>}
    <strong>Podudaranje u V{match.revision}</strong>
    <p>{parts ? parts.map((part, i) => part.kind === "removed" ? <mark key={i}>{part.text}</mark> :
      part.kind === "same" ? part.text : null) : earlier}</p>
    <strong>Prikazani tekst</strong>
    <p>{parts ? parts.map((part, i) => part.kind === "added" ? <ins key={i}>{part.text}</ins> :
      part.kind === "same" ? part.text : null) : current}</p>
  </>;
}

// Only narrow the diff when both sides of the original selection are intact.
// The student's reply is free text and is never used to locate the passage.
function Passage({ original, current }: { original: Extract<EarlierPlace, { kind: "found" }>; current: string }) {
  const [whole, setWhole] = useState(false);
  const { before, quote, after } = original;
  const paragraph = before + quote + after;
  if (paragraph === current || (!before && !after)) return <Changes before={paragraph} after={current} />;

  const end = current.length - after.length;
  if (end < before.length || !current.startsWith(before) || !current.endsWith(after)) {
    return <>
      <p>{current.includes(quote) ? "Izvorni navod postoji u odlomku. Prikazane su sve izmjene odlomka." :
        "Granice navoda nisu jasne. Prikazane su sve izmjene odlomka."}</p>
      <Changes before={paragraph} after={current} />
    </>;
  }
  const replacement = current.slice(before.length, end);
  return <>
    <strong>{whole ? "Cijeli odlomak" : replacement ? "Na mjestu navoda" : "Navod je uklonjen"}</strong>
    <Changes before={whole ? paragraph : quote} after={whole ? current : replacement} />
    <button type="button" onClick={() => setWhole(!whole)}>{whole ? "Prikaži samo izmjenu" : "Prikaži cijeli odlomak"}</button>
  </>;
}

function Changes({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => before === after ? null : wordDiff(before, after), [before, after]);
  if (before === after) return <p role="status">Tekst odlomka nije se promijenio.</p>;
  return parts ? <DiffView parts={parts} /> : <>
    <p>Odlomak je predug za označavanje pojedinih izmjena.</p>
    <strong>Prije</strong><p>{before}</p><strong>Poslije</strong><p>{after}</p>
  </>;
}
