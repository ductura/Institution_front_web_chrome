import type { TeacherDeclarationRead } from "../../../../../../src/client/declaration.ts";
import { aiDeclarationMessages as text } from "./messages.hr";

type Withheld = Extract<TeacherDeclarationRead, { kind: "withheld" }>;

/**
 * ARH-S8c: the declaration of a work whose student's name is not shown. What the student declared is
 * read here; the time, the conversations and the files are named and open with the names.
 */
export default function WithheldDeclaration({ read }: { read: Withheld }) {
  const freeText = read.uses.length > 0 || (read.answer ?? null) !== null;
  return (
    <div data-part="withheld-declaration">
      <p>{read.used ? text.withheldUsed : text.withheldNotUsed}</p>
      {read.uses.length > 0 && (
        <ul className="list">
          {read.uses.map((use, i) => (
            <li key={i} className="item">
              <span className="title">{use.purpose}</span>
              <span className="meta">{[use.provider, use.phase].filter((part) => part !== "").join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      {freeText && <p className="meta">{text.withheldText}</p>}
      {read.conversations > 0 && <p className="meta">{text.withheldConversations(read.conversations)}</p>}
      {read.files > 0 && <p className="meta">{text.withheldFiles(read.files)}</p>}
      <p className="meta">{text.withheldTime}</p>
    </div>
  );
}
