"use client";

// ED-D-SVRHE (SRV#1317): an optional reason under each purpose the assignment does not
// allow, as the prototype's "+ obrazloženje". The student sees it under the × line of
// the notice and in the editor's rules card. A purpose that is allowed has no field.
import { TextArea } from "@ductura/ui";

import { AI_PURPOSES, type AiPurpose } from "@/components/teacher/assignment-create";
import { isReasonValid, type PurposeReasons } from "@/components/teacher/purpose-reasons";
import { messagesHr } from "@/lib/i18n/messages.hr";

const tools = messagesHr.teacher.tools;

/** The purpose's catalogue text without the article's closing semicolon. */
const purposeLabel = (p: AiPurpose) => tools.purposes[p].replace(/;$/, "");

export function PurposeReasonsField({ allowed, value, onChange }: {
  allowed: readonly AiPurpose[];
  value: PurposeReasons | undefined;
  onChange: (next: PurposeReasons) => void;
}) {
  const banned = AI_PURPOSES.filter((p) => !allowed.includes(p));
  if (banned.length === 0) return null;
  return (
    <>
      {banned.map((p) => {
        const text = value?.[p] ?? "";
        return (
          <TextArea key={p} rows={2} label={tools.reasonLabel.replace("{purpose}", purposeLabel(p))} value={text}
            {...(isReasonValid(text) ? {} : { error: tools.reasonInvalid })}
            onChange={(event) => onChange({ ...value, [p]: event.target.value })} />
        );
      })}
      <p className="meta">{tools.reasonHint}</p>
    </>
  );
}
