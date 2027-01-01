"use client";

// E-6 for the app host: the notice of the shared screen with what the prototype
// adds (who set the rule, the faculty rule, three columns) and an editor link
// that goes to /rad/<assignmentId>. The acknowledgment is the shared one.
import { useEffect, useReducer, useRef, useSyncExternalStore, type FormEvent, type ReactNode } from "react";

import { AI_PURPOSES } from "../../../../../../src/components/teacher/assignment-create.ts";
import type { StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";
import { noticeTools } from "../../../../../../src/components/student/obavijest/notice-tools.ts";
import { acknowledgeNotice, initialNotice, noticeStep, type NoticeEvent, type NoticeState } from "../../../../../../src/components/student/notice-gate.ts";
import { useRegion } from "../../settings/region/use-region";
import { wordRangeHr } from "../../../../../../src/lib/i18n/length-line.ts";
import { studentHostHr as t } from "../i18n/messages.hr.ts";
import { accessibilityAidNote } from "../statement/messages.hr";

import { noticeText } from "./messages.hr";
import { NoticeChanges } from "./NoticeChanges";

import LateRule from "../submission/submit/LateRule";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import { assistantState } from "../notice/summary";
import { noticeTemplate } from "../notice/template";
import type { NoticeWindow } from "../notice/window";
import sheet from "../sheet/sheet.module.css";
import own from "./HostNotice.module.css";

/** The notice as student.notice reads it (the shape of src/client, no copy). */
type NoticeView = Extract<StudentNoticeRead, { kind: "available" }>["view"];
/** F4-STU-R08: the optional course, mentor and faculty-rule fields of student.notice.get (absent or null = not known). */
type NoticeContext = { courseName?: string | null; mentorName?: string | null; differsFromFacultyRules?: boolean | null };

const s = t.student;
const workTypes: Record<string, string> = t.teacher.assignment.workTypes;
const never = () => () => {};

function reduce(state: NoticeState, event: NoticeEvent): NoticeState {
  return noticeStep(state, event).state;
}

type Mark = string | { text: string; why?: string };

/** A list of ✓ or × lines; a × line may carry the teacher's reason under it (ED-D-SVRHE, prototype `.aiwhy`). */
function Marks({ items, mark }: { items: Mark[]; mark: "yes" | "no" }) {
  return (
    <ul className={own.marks} data-mark={mark}>
      {items.map((item) => {
        const { text, why } = typeof item === "string" ? { text: item, why: undefined } : item;
        return (
          <li key={text}>
            <span aria-hidden="true">{mark === "yes" ? "✓" : "×"}</span>
            {why ? <span>{text}<span className={own.why}>{why}</span></span> : text}
          </li>
        );
      })}
    </ul>
  );
}

function ToolsCard({ view }: { view: NoticeView & NoticeContext }) {
  const tools = noticeTools(view.templateVersion);
  const differs = view.differsFromFacultyRules === true;
  const course = view.courseName?.trim();
  const mentor = view.mentorName?.trim();
  const ruleBy = [
    mentor ? noticeText.ruleByMentor.replace("{mentor}", mentor) : noticeText.ruleByTeacher,
    course ? noticeText.course.replace("{course}", course) : null,
    // Only an explicit true: absent or null means the server does not know, and nothing is claimed.
    differs ? noticeText.differsFromFaculty : null,
  ].filter(Boolean).join(" ");
  const allowed = AI_PURPOSES.filter((p) => view.aiPurposes.includes(p));
  const reasons = view.aiPurposeReasons ?? {};
  const banned: Mark[] = [
    ...AI_PURPOSES.filter((p) => !allowed.includes(p)).map((p) => ({ text: tools.purposes[p], why: reasons[p] })),
    ...tools.alwaysBanned,
  ];
  return (
    <>
      <p className={own.brief}>{view.instructions}</p>
      <section className={own.clause} aria-labelledby="alati">
        <h2 id="alati">{tools.heading}</h2>
        {/* AI-RAZINA-OBAVIJEST-IME: the rule's own name; a value this app does not know is not named, not guessed. */}
        {Object.hasOwn(noticeText.level, view.aiPolicy) ? (
          <p className={own.level} data-ai-level={view.aiPolicy}>{noticeText.level[view.aiPolicy as keyof typeof noticeText.level]}</p>
        ) : null}
        <p role="note">{accessibilityAidNote}</p>
        {allowed.length ? (
          <>
            <h3>{tools.allowed}</h3>
            <Marks mark="yes" items={allowed.map((p) => tools.purposes[p])} />
            {tools.conditions.map((text) => <p key={text}>{text}</p>)}
          </>
        ) : (
          <p>{tools.noTools}</p>
        )}
        {banned.length ? (
          <>
            <h3>{tools.banned}</h3>
            <Marks mark="no" items={banned} />
          </>
        ) : null}
        <p className={own.source}>{ruleBy}</p>
        {tools.faculty ? (
          <details>
            <summary>{tools.faculty.summary}</summary>
            <h3>{tools.faculty.allowed}</h3>
            <Marks mark="yes" items={AI_PURPOSES.map((p) => tools.purposes[p])} />
            {tools.conditions.map((text) => <p key={text}>{text}</p>)}
            <h3>{tools.faculty.banned}</h3>
            <Marks mark="no" items={[...tools.alwaysBanned]} />
          </details>
        ) : null}
        {/* "Not entered" never stands next to "differs from the faculty's rule": the two would contradict each other. */}
        {tools.faculty || !differs ? <p className={own.source}>{tools.source}</p> : null}
      </section>
    </>
  );
}

function RecordCard({ version, extended, assistant }: { version: NoticeView["templateVersion"]; extended: boolean; assistant: boolean }) {
  // E-6 item 6: "Ductura ne procjenjuje ..." is the prototype's `.note` under the columns, not a list item.
  const { recorded, notRecorded, teacher, noVerdict, retention } = noticeTemplate(version);
  return (
    <section className={own.clause} aria-labelledby="biljezi">
      <div className={own.cols}>
        <section>
          <h2 id="biljezi">{s.recordedHeading}</h2>
          <ul>
            {recorded.map((text) => <li key={text}>{text}</li>)}
            {assistant ? <li>{s.recordedAssistant}</li> : null}
          </ul>
        </section>
        <section>
          <h2>{s.notRecordedHeading}</h2>
          <ul>{notRecorded.map((text) => <li key={text}>{text}</li>)}</ul>
        </section>
      </div>
      <section className={own.clause}>
        <h2>{s.teacherHeading}</h2>
        <ul>
          {teacher.map((text) => <li key={text}>{text}</li>)}
          {extended ? <li>{s.teacherExtended}</li> : null}
        </ul>
      </section>
      <footer className={own.end}>
        <p className={own.level}>{noVerdict}</p>
        <p>{retention}</p>
        <p>{s.note}</p>
      </footer>
    </section>
  );
}

type HostNoticeProps = {
  view: NoticeView;
  timing: NoticeWindow;
  editorHref: string;
  /** Where a 403 leads back to (E-6 `bezprava`). */
  backHref: string;
  /** Reads the notice again (E-6 `promijenjeno`, R-21). */
  onReload: () => void;
  /** Goes to the work after a fresh confirmation (R-19, E-7); the link is the way for a returning student. */
  onOpenWork: () => void;
  /** The way back above the title, as on every student page (PageFrame). */
  back?: { href: string; label: string; inBar?: true };
  /** "Ukratko", beside the sheet. */
  summary?: ReactNode;
  /** The ways into the team, Word and peer review. */
  ways?: ReactNode;
};

export default function HostNotice({ view, timing, editorHref, backHref, onReload, onOpenWork, back, summary, ways }: HostNoticeProps) {
  const [state, dispatch] = useReducer(reduce, view.acknowledgedAt, initialNotice);
  const sending = useRef(false);
  const fresh = useRef(false);
  const region = useRegion("hr");
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const time = (iso: string) => (inBrowser ? region.dateTime(iso) || iso : "…");

  const confirmedNow = state.phase === "acknowledged" && fresh.current;
  useEffect(() => {
    if (confirmedNow) onOpenWork();
  }, [confirmedNow, onOpenWork]);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    // aria-disabled keeps the button in the tab order, so the guard is here and not in `disabled`.
    if (sending.current || !noticeStep(state, { type: "confirm" }).send) return;
    sending.current = true;
    dispatch({ type: "confirm" });
    const result = await acknowledgeNotice(view);
    sending.current = false;
    if (result.kind === "acknowledged") fresh.current = true;
    dispatch({ type: "settled", result });
  }

  const kindLine = [workTypes[view.workType], wordRangeHr({ min: view.wordMin, max: view.wordMax })].filter(Boolean).join(", ");
  // E-6 lead: the course above the title; shown only when student.notice.get knows the course.
  const courseName = (view as NoticeView & NoticeContext).courseName?.trim();
  const lead = (
    <section className={own.lead} aria-label={view.title}>
      {courseName ? <p className={sheet.over}>{courseName}</p> : null}
      <h2 className={sheet.title}>{view.title}</h2>
      <p className={sheet.over}>{kindLine}{kindLine ? <br /> : null}{s.dueAt.replace("{time}", time(view.dueAt))}</p>
      <LateRule assignmentId={view.assignmentId} className={sheet.over} />
    </section>
  );
  const page = (title: string, sub: string, content: ReactNode) => (
    <LookPage title={title} sub={sub} back={back}><div className={`${sheet.split} ${sheet.full}`}>{content}</div></LookPage>
  );

  // E-6 `nijeotvoren`: only the assignment; the notice and the confirmation come when it opens.
  if (timing === "notOpen") {
    return page(`${noticeText.heroBefore} ${noticeText.heroAccent}`, noticeText.lede, (
      <>
        <article className={sheet.plain}>{lead}</article>
        <p className={`${sheet.side} ${sheet.warn}`} role="status">{s.notOpen.replace("{time}", time(view.opensAt))}</p>
      </>
    ));
  }

  const note = timing === "pastDue" ? <p className={sheet.warn} role="status">{s.pastDue.replace("{time}", time(view.dueAt))}</p> : null;
  const body = (
    <>
      <ToolsCard view={view} />
      <RecordCard version={view.templateVersion} extended={view.evidenceProfile === "extended"} assistant={assistantState(view) !== "unavailable"} />
    </>
  );

  // E-6 `potvrdeno`: "Pročitana obavijest", the confirmation on the sheet, the full notice behind a details.
  if (state.phase === "acknowledged") {
    return page(`${s.confirmedHeadingBefore} ${s.confirmedHeadingAccent}`, s.confirmedEyebrow, (
      <>
        <div className={`${sheet.side} ${own.first}`}>{note}{summary}</div>
        <article className={sheet.plain}>
          <section className={own.lead} aria-label={view.title}>
            {courseName ? <p className={sheet.over}>{courseName}</p> : null}
            <h2 className={sheet.title}>{view.title}</h2>
            <p className={own.seen} role="status">{ICONS.tick}{s.confirmed.replace("{time}", time(state.at))}</p>
            <LateRule assignmentId={view.assignmentId} className={sheet.over} />
          </section>
          <details className={own.whole}>
            <summary>{s.showNotice}</summary>
            {body}
          </details>
        </article>
        <div className={`${sheet.side} ${sheet.stick} ${own.last}`}>
          <a className={`${look.btn} ${look.main}`} href={editorHref}>{s.openEditor}{ICONS.arrow}</a>
          {ways}
        </div>
      </>
    ));
  }

  const error = state.phase === "reading" ? state.error : undefined;
  const ready = state.phase === "reading" && state.checked;
  return page(`${noticeText.heroBefore} ${noticeText.heroAccent}`, noticeText.lede, (
    <>
      <div className={`${sheet.side} ${own.first}`}>{note}{summary}</div>
      <article className={sheet.plain}>
        {lead}
        {error === "stale" ? <p className={own.level} role="status">{s.staleTag.replace("{version}", String(view.versionNo))}</p> : null}
        {view.previousVersion ? <NoticeChanges previous={view.previousVersion} current={view} time={time} template={view.templateVersion} /> : null}
        {body}
      </article>
      <div className={`${sheet.side} ${sheet.stick} ${own.last}`}>
        <form className={own.ack} onSubmit={confirm}>
          <label>
            <input
              type="checkbox"
              checked={ready}
              disabled={state.phase === "sending"}
              onChange={() => dispatch({ type: "toggle" })}
            />
            {s.checkbox}
          </label>
          <button className={`${look.btn} ${look.main}`} type="submit" aria-disabled={!ready}>
            {state.phase === "sending" ? s.confirming : s.confirm}
          </button>
          {error ? <p className={sheet.error} role="alert">{s.errors[error]}</p> : null}
          {error === "stale" ? <button className={look.btn} type="button" onClick={onReload}>{s.reload}</button> : null}
          {error === "forbidden" ? <p><a className={look.link} href={backHref}>{s.backFromForbidden}</a></p> : null}
          <p className={sheet.fine}>{s.notConsent}</p>
        </form>
        {ways}
      </div>
    </>
  ));
}
