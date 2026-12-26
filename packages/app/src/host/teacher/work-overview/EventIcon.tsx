import { KindIcon } from "../n09/KindIcon";
import type { EventKind } from "./columns";

/** The icon of a way the text came in without typing, the same in the columns, the chapters and "Za razgovor". */
export function EventIcon({ kind }: { kind: EventKind }) {
  if (kind === "paste" || kind === "restore") return <KindIcon name={kind} size={16} />;
  if (kind === "review" || kind === "submitted") return <KindIcon name={kind === "review" ? "send" : "check"} size={16} />;
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={kind === "import" ? "M12 3v12M7 10l5 5 5-5M5 21h14" : "M12 3l2 6.5 6.5 2.5-6.5 2.5L12 21l-2-6.5L3.5 12 10 9.5z"} />
    </svg>
  );
}
