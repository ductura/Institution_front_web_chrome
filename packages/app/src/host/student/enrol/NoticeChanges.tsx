// F4-STU-R11 (P-16, INVENTAR-student E-6c): "Što se promijenilo (v1 → v2)" on the notice, from the previous version
// that student.notice.get carries (previousVersion). Three rows as in the prototype: the deadline, the word range and
// the rule on tools. The types are read from the notice view itself, so nothing of the contract is copied here.
import { AI_PURPOSES } from "../../../../../../src/components/teacher/assignment-create.ts";
import type { NoticeTemplateVersion } from "../../../../../../src/components/student/obavijest/notice-fingerprint.ts";
import { noticeTools } from "../../../../../../src/components/student/obavijest/notice-tools.ts";
import type { StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";
import { wordRangeHr } from "../../../../../../src/lib/i18n/length-line.ts";

import { changesText } from "./messages.hr";
import own from "./HostNotice.module.css";

type NoticeView = Extract<StudentNoticeRead, { kind: "available" }>["view"];
/** The fields of a notice version the table compares; the previous version has at least these. */
export type ComparedVersion = Pick<NoticeView, "versionNo" | "dueAt" | "wordMin" | "wordMax" | "aiPurposes"> & Partial<Pick<NoticeView, "aiPurposeReasons">>;

const NONE = "—";

/** The rows of the table, in the prototype's order, in the words of the notice's own template (it is part of what is confirmed). `changed` is false when both versions say the same. */
export function noticeChanges(previous: ComparedVersion, current: ComparedVersion, time: (iso: string) => string, template: NoticeTemplateVersion) {
  const tools = noticeTools(template);
  const purposes = (version: ComparedVersion) => {
    // Template 2's purposes are list items ending in ";" or "."; in one cell they are joined with "; ".
    const allowed = AI_PURPOSES.filter((p) => version.aiPurposes.includes(p)).map((p) => tools.purposes[p].replace(/[;.]\s*$/, ""));
    return allowed.length ? changesText.allowed.replace("{purposes}", allowed.join("; ")) : tools.noTools;
  };
  const words = (version: ComparedVersion) => wordRangeHr({ min: version.wordMin, max: version.wordMax }) ?? NONE;
  // ED-D-SVRHE: a changed reason changes the notice too, so it gets its own row, shown only when the reasons differ.
  const reasons = (version: ComparedVersion) => AI_PURPOSES.flatMap((p) => {
    const reason = version.aiPurposeReasons?.[p];
    return reason ? [`${tools.purposes[p].replace(/[;.]\s*$/, "")}: ${reason}`] : [];
  }).join("; ") || NONE;
  const rows = [
    { label: changesText.due, before: time(previous.dueAt), after: time(current.dueAt) },
    { label: changesText.words, before: words(previous), after: words(current) },
    { label: changesText.tools, before: purposes(previous), after: purposes(current) },
  ];
  const why = { label: changesText.reasons, before: reasons(previous), after: reasons(current) };
  return [...rows, ...(why.before !== why.after ? [why] : [])].map((row) => ({ ...row, changed: row.before !== row.after }));
}

export function NoticeChanges({ previous, current, time, template }: { previous: ComparedVersion; current: ComparedVersion; time: (iso: string) => string; template: NoticeTemplateVersion }) {
  const from = String(previous.versionNo);
  const to = String(current.versionNo);
  return (
    <table className={own.changes}>
      <caption>{changesText.caption.replace("{from}", from).replace("{to}", to)}</caption>
      <thead>
        <tr>
          <th scope="col">{changesText.item}</th>
          <th scope="col">{changesText.before.replace("{from}", from)}</th>
          <th scope="col">{changesText.after.replace("{to}", to)}</th>
        </tr>
      </thead>
      <tbody>
        {noticeChanges(previous, current, time, template).map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            <td>{row.before}</td>
            <td className={row.changed ? own.changed : undefined}>{row.after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
