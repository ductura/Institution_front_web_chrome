import { useSyncExternalStore } from "react";
import type { ConversationReview } from "./conversation-review";
import { OpenReading } from "../../shared/open-reading/OpenReading";
import type { readConversationReplay } from "./record-facts";
import { conversationLinks as text } from "./conversation-links.messages.hr";

type Read = NonNullable<Awaited<ReturnType<typeof readConversationReplay>>>;

// Isolated presentation for synthetic review. No route supplies this component.
// EF-20 requires an authoritative, shared pause decision before any live use.
type Preview = { review: ConversationReview; read: Pick<Read, "boundTo" | "links"> | null };

export function ConversationLinks({ preview }: { preview: Preview | null }) {
  return preview ? <ReviewedLinks {...preview} /> : null;
}

function ReviewedLinks({ review, read }: Preview) {
  const status = useSyncExternalStore(review.subscribe, review.snapshot, review.snapshot);
  if (status === "hidden") return null;
  // Never render the raw decision, card, notice or an earlier view's links.
  const items = status === "approved" && read?.boundTo(review.signal) ? read.links() : [];
  if (status === "approved" && read && !items.length) return null;
  return <>
    <span role="status" aria-atomic="true">{status === "approved" ? null : text[status]}</span>
    {items.length > 0 && (
      <section aria-label={text.title}>
        <h3>{text.title}</h3>
        <p>{text.limit}</p>
        <ol>
          {items.map(({ step, source, characters, href }) => (
            <li key={step}>
              <a href={href}>{text.step(step, source)}</a>
              <p>{text.count(characters)}</p>
              {source === "paste" ? <OpenReading fact="paste" /> : <p>{text.editor} {text.question}</p>}
            </li>
          ))}
        </ol>
        <p>{text.grouping}</p>
        <p>{text.unit}</p>
      </section>
    )}
  </>;
}
