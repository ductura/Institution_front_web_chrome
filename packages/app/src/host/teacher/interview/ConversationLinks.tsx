import { OpenReading } from "../../shared/open-reading/OpenReading";
import type { readConversationReplay } from "./record-facts";
import { conversationLinks as text } from "./conversation-links.messages.hr";

type Read = NonNullable<Awaited<ReturnType<typeof readConversationReplay>>>;

// Isolated presentation for synthetic review. No route supplies this component.
// EF-20 requires an authoritative, shared pause decision before any live use.
type Preview = { kind: "example"; read: Pick<Read, "links"> } | { kind: "paused" } | null;

export function ConversationLinks({ preview }: { preview: Preview }) {
  if (preview?.kind === "paused") return <p>{text.paused}</p>;
  if (preview?.kind !== "example") return null;
  const items = preview.read.links();
  if (!items.length) return null;
  return (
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
  );
}
