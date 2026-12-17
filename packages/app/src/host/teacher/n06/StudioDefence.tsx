import { Button, Dialog } from "@ductura/ui";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { replyComment, type ListOutcome } from "@/client/comments";
import { isCommentBody } from "@/domain/collaboration";
import { defenceRound, firstQuestion, nextMessage, verifiedEvidence, verifiedTransfer, type Manuscript } from "../../defence";
import { discussionReply, discussionTopic } from "../../studio-discussion";

type Conversation = {
  outcome: (ListOutcome & { stale?: boolean }) | null;
  current: () => boolean;
  refresh: () => void;
  submitted: boolean;
};

export const DefenceContext = createContext<Conversation | null>(null);

type Preview = { discussion: boolean; needsEvidence: boolean; number: number; body: string; thread: string; snapshot: string };

/** Read the comments already polled by the teacher reader. The review frame
 * never receives account IDs, thread IDs, other comments or write access. */
export function useDefence(visible: boolean, channel: RefObject<MessagePort | null>, manuscript: () => Manuscript) {
  const source = useContext(DefenceContext);
  const outcome = source?.outcome;
  const feed = useMemo(() => ({
    rounds: outcome?.kind === "ok" ? outcome.threads.map(defenceRound).filter(r => r !== null) : [],
    topics: outcome?.kind === "ok" ? outcome.threads.map(discussionTopic).filter(t => t !== null) : [],
    available: outcome?.kind === "ok" && !outcome.stale,
    submitted: !!source?.submitted,
    firstQuestion,
  }), [outcome, source?.submitted]);
  const latest = useRef(feed);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    latest.current = feed;
    if (visible) channel.current?.postMessage({ type: "studio-defence", feed });
    else setPreview(null);
  }, [channel, visible, feed]);

  function target(discussion: boolean, number: unknown) {
    if (!visible || !source || !source.current() || !feed.available || feed.submitted || outcome?.kind !== "ok") return;
    const active = discussion ? feed.topics.find(t => t.number === number) : feed.rounds.findLast(r => !r.closed);
    if (!active || active.closed || active.number !== number) return;
    const thread = outcome.threads.find(t => t.number === active.number);
    return thread && { active, thread: thread.id, snapshot: JSON.stringify(active) };
  }

  function prepare(message: Record<string, unknown>) {
    const discussion = message.op === "discussion";
    const current = target(discussion, message.number);
    if (!current || preview || busy || current.active.count !== message.count) {
      channel.current?.postMessage({ type: "studio-defence-error" });
      return;
    }
    const { active, thread, snapshot } = current;
    const transfer = "kind" in active && active.kind === "hints" && typeof message.body === "string"
      && message.body.trim().split("\n")[0]?.trim() === "Primjena je potvrđena.";
    if (transfer && !verifiedTransfer(active, manuscript())) {
      channel.current?.postMessage({ type: "studio-defence-error" });
      return;
    }
    const needsEvidence = transfer || message.op === "against" || message.op === "close";
    const body = "kind" in active
      ? discussionReply(active, message.body)
      : nextMessage(active, message.op, message.question, message.review, needsEvidence ? manuscript() : [])?.normalize("NFC");
    if (!isCommentBody(body)) {
      channel.current?.postMessage({ type: "studio-defence-error", invalid: !needsEvidence || body !== undefined });
      return;
    }
    setError(undefined);
    setPreview({ discussion, needsEvidence, thread, number: active.number, body, snapshot });
  }
  const current = preview && target(preview.discussion, preview.number);
  const changed = !current || !preview || preview.thread !== current.thread || preview.snapshot !== current.snapshot;
  const dismiss = () => { setPreview(null); };
  async function send() {
    if (!preview || !source?.current() || busy || changed) return;
    // A student can edit the work while the teacher reads the confirmation.
    // Re-read the same manuscript as Studio, not a verdict from the frame.
    if (preview.needsEvidence && (!current || !("kind" in current.active
      ? verifiedTransfer(current.active, manuscript()) : verifiedEvidence(current.active, manuscript())))) {
      setError("Dokaz više ne odgovara tekstu rada. Ponovno otvori Studio i provjeri navod.");
      return;
    }
    setBusy(true);
    try {
      const result = await replyComment(preview.thread, preview.body, source.current);
      if (result === "ok") dismiss();
      else setError("Slanje nije potvrđeno. Provjeri razgovor prije ponovnog slanja.");
      source.refresh();
    } finally { setBusy(false); }
  }
  const dialog = preview && <Dialog open title="Poruka studentu" dismissible={!busy} onClose={dismiss}
    error={changed ? "Razgovor se promijenio. Ponovno pogledaj pitanje i odgovor." : error} actions={<>
      <Button tone="quiet" disabled={busy} onClick={dismiss}>{preview.discussion ? "Natrag u Studio" : "Natrag na obranu"}</Button>
      <Button disabled={changed || busy} busy={busy} onClick={() => void send()}>Pošalji studentu</Button>
    </>}>
    <p>Poruka će se prikazati u komentarima uz rad, u razgovoru broj {preview.number}.</p>
    <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{preview.body}</p>
  </Dialog>;
  return { latest, prepare, dialog };
}
