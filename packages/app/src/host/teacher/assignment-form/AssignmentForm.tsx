"use client";

import { ActionRow, Button, Notice, FieldGrid, FormSection as Section, LinkArrow, OptionGroup, Select, SummaryList, TextArea, TextField } from "@ductura/ui";
import { useContext, useEffect, useRef, useState } from "react";

import {
  AI_PURPOSES, assignmentBody, parseWordRange, type AssignmentCreation, type AssignmentDraft, type WorkType,
} from "@/components/teacher/assignment-create";
import { createApi, leaveFor } from "@/client/api";
import { watchSessionEnd } from "@/client/session-end";
import { publishAssignment } from "@/components/teacher/TeacherSetup/assignment-mutations";
import type { TeacherCourse } from "@/components/teacher/teacher-courses-read";
import { useRegion } from "../../settings/region/use-region";
import { zagrebInstant } from "@/lib/i18n/zagreb";
import { wordRangeHr } from "@/lib/i18n/length-line";
import { assignmentSetupHr as setup, messagesHr as t } from "@/lib/i18n/messages.hr";

import { checkForm, errorSummary, withPractice, type FormErrors } from "./form-checks";
import { DocumentKindField, withDocumentKind, kindOf, type DocumentKind } from "./DocumentKindField";
import { ImportAllowedField } from "./ImportAllowedField";
import { PracticeField } from "./PracticeField";
import { PurposeReasonsField } from "./PurposeReasonsField";
import { QuestionField, checkQuestion, normalizeQuestion, saveQuestion, type QuestionOutcome } from "./QuestionField";
import { SubmissionRules, seesLine } from "./SubmissionRules";
import { applyRules, bodyExtras, consequenceOf, defaultChoices, groupsMissing, readGroups, type Call, type GroupsRead, type RuleChoices, type RuleFailure } from "./rules";
import { assignmentFormHr as f, declarationQuestionHr as questionHr, documentKindHr, templateFieldHr } from "./messages.hr";
import { longSentences } from "./long-sentences";
import { PreviewExtras } from "./PreviewExtras";
import { readOutline, saveTemplate, TemplateField, type LoadOutline, type TemplateOutcome } from "./TemplateField";
import { rubricFormHr } from "../rubric/messages.hr";
import { saveRubric, type SaveOutcome } from "../rubric/port";
import { RubricField } from "../rubric/RubricField";
import { checkRubric, type Rubric, type RubricErrors } from "../rubric/rubric-model";
import { publishCheckHr, publishHr } from "../publish/messages.hr";
import { MaterialQuestions } from "../publish/MaterialQuestions";
import { PublishChecklist } from "../publish/PublishChecklist";
import { PublishDone } from "../publish/PublishDone";
import { HostContext } from "../../context";
import { appHref } from "@/components/shell/nav";
import { InterruptedPublish } from "../assignment-facts/InterruptedPublish";
import { assignmentFactsMessages as recoveryText } from "../assignment-facts/messages.hr";
import { forgetPublishAttempt, markPublishCreated, readPublishAttempt, readPublishSession, preparePublishAttempt, type PublishAttempt, type PublishSession } from "../assignment-facts/publish-recovery";
import { formPrefill, useTeacherDefaults } from "./deadline-defaults";
import type { PersonalStore } from "../../settings/personal/store";
import { isUncertain, publishOutcome } from "../publish/publish-outcome";
import { handOverPublished } from "../publish/published-handoff";
import { toastWhenConfirmed } from "../toast";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import layout from "./AssignmentForm.module.css";
import { NoticePreview } from "../publish/NoticePreview";

type Course = Pick<TeacherCourse, "id" | "name" | "academicYear" | "aiPolicy">;
/** `isPractice` is the contract's practice-assignment flag (WEB-1901); the server stores it and returns it, no grade field exists for it. */
type PracticeBody = NonNullable<ReturnType<typeof assignmentBody>> & { isPractice?: true; documentKind?: DocumentKind };
type Publish = (courseId: string, body: PracticeBody, requestKey: string) => Promise<AssignmentCreation>;
type LoadGroups = (courseId: string) => Promise<GroupsRead>;
type SaveRubric = (assignmentId: string, rubric: Rubric) => Promise<SaveOutcome>;
type SaveQuestion = (assignmentId: string, question: string) => Promise<QuestionOutcome>;
type SaveTemplate = (assignmentId: string, use: boolean) => Promise<TemplateOutcome>;
const loadOutlineDefault: LoadOutline = (workType) => readOutline(createApi() as Call, workType);
type ApplyRules = (assignmentId: string, choices: RuleChoices) => Promise<RuleFailure[]>;
type FormDraft = AssignmentDraft & { practice?: boolean; documentKind?: DocumentKind };
type Navigate = (href: string) => void;
/** Every navigation out of a page goes through the client's one exit (no-direct-api). */
const goTo: Navigate = leaveFor;
type Phase = "form" | "review" | "publishing" | "published";

const a = t.teacher.assignment;
const workOptions = (["seminar_paper", "essay"] as const).map((value) => ({ value, label: a.workTypes[value] }));
const initialDraft: FormDraft = {
  title: "", workType: "seminar_paper", opensAt: "", dueAt: "", instructions: "",
  wordMin: "", wordMax: "", aiPurposes: [...AI_PURPOSES],
};

/**
 * The teacher's "Novi zadatak" (WEB-2146, N-02/N-03): one form in sections zs-1 to zs-4, then a separate
 * "Pregled i objava" with "Objavi zadatak" and "Natrag na obrazac" (kartice: not a five-step wizard).
 * Publishing calls the existing create-assignment route (`publishAssignment`); `publish` is injectable for tests.
 * NAS-19: after the server confirmed, and every follow-up switch was set, the teacher goes back to /nastavnik,
 * where the toast says the assignment is published (3200 ms). A follow-up that failed keeps this screen with its alert.
 */
export default function AssignmentForm({ course, onPhaseChange, onDirtyChange, publish = publishAssignment, cancelHref = "/nastavnik/moji-kolegiji", doneHref = cancelHref, navigate = goTo, loadGroups, setRules, setRubricFor, setTemplateFor, setQuestionFor, loadOutline = loadOutlineDefault, rubricClient, personalStore, now = Date.now }: {
  onPhaseChange?: (phase: Phase) => void;
  onDirtyChange?: (dirty: boolean) => void;
  course: Course; publish?: Publish; cancelHref?: string; doneHref?: string; navigate?: Navigate; loadGroups?: LoadGroups; setRules?: ApplyRules; setRubricFor?: SaveRubric;
  setTemplateFor?: SaveTemplate; setQuestionFor?: SaveQuestion; loadOutline?: LoadOutline;
  /** Client for the "take over a rubric" action; injectable for tests. */
  rubricClient?: Call;
  /** The teacher's own settings (defaults of "Za nastavu"); injectable for tests. */
  personalStore?: PersonalStore;
  /** The clock the predefined deadline counts from; injectable for tests. */
  now?: () => number;
}) {
  const host = useContext(HostContext);
  const request = useRef<{ body: string; key: string; recoveryId: string } | null>(null);
  const summary = useRef<HTMLParagraphElement>(null);
  const [draft, setDraft] = useState<FormDraft>(initialDraft);
  const [phase, setPhase] = useState<Phase>("form");
  const wasReview = useRef(false);
  const reviewIntro = useRef<HTMLParagraphElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const previewShortcut = useRef<HTMLButtonElement>(null);
  const groupPanel = useRef<HTMLDetailsElement>(null);
  const rubricPanel = useRef<HTMLDetailsElement>(null);
  const assistance = useRef<HTMLDetailsElement>(null);
  const changed = useRef(false);
  const markEdited = () => {
    if (changed.current) return;
    changed.current = true;
    onDirtyChange?.(true);
  };
  useEffect(() => {
    onPhaseChange?.(phase);
    if (phase === "review") reviewIntro.current?.focus();
    if (phase === "form" && wasReview.current) {
      previewShortcut.current?.parentElement?.querySelector<HTMLInputElement>("input")?.focus();
    }
    wasReview.current = phase === "review";
    if (phase === "published") onDirtyChange?.(false);
  }, [phase, onPhaseChange, onDirtyChange]);
  // EF-194: "Uredi" in the check list goes back to the form and on to that part of it; declared after the effect above,
  // so it has the last word on the focus.
  const jumpTo = useRef<string | null>(null);
  useEffect(() => {
    const target = phase === "form" && jumpTo.current ? document.getElementById(jumpTo.current) : null;
    if (!target) return;
    jumpTo.current = null;
    const fold = target.closest("details");
    if (fold) fold.open = true;
    const place = fold ? target : target.closest("section")?.querySelector<HTMLElement>("textarea") ?? target;
    place.scrollIntoView?.({ block: "center" });
    place.focus();
  }, [phase]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [uncertain, setUncertain] = useState<PublishAttempt | null>(null);
  const [restored, setRestored] = useState<{ attempt: PublishAttempt; session: PublishSession } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [choices, setChoices] = useState<RuleChoices>(defaultChoices);
  const [groups, setGroups] = useState<GroupsRead | null>(null);
  const [ruleFailures, setRuleFailures] = useState<RuleFailure[]>([]);
  const [rubric, setRubric] = useState<Rubric>([]);
  const [rubricErrors, setRubricErrors] = useState<RubricErrors | undefined>(undefined);
  // "Take over a rubric" is reading another assignment: the review and the publishing wait until the criteria are final.
  const [rubricTaking, setRubricTaking] = useState(false);
  const [rubricOutcome, setRubricOutcome] = useState<SaveOutcome>("none");
  const [useTemplate, setUseTemplate] = useState(false);
  const [question, setQuestion] = useState("");
  const [questionOutcome, setQuestionOutcome] = useState<QuestionOutcome>("none");
  const [templateOutcome, setTemplateOutcome] = useState<TemplateOutcome>("none");
  // The defaults of "Za nastavu" fill the deadline and the late rule once, and only a field the teacher has not touched.
  const region = useRegion("hr", personalStore);
  const defaults = useTeacherDefaults(personalStore);
  const touched = useRef({ due: false, late: false, done: false });
  const [duePrefilled, setDuePrefilled] = useState(false);
  useEffect(() => {
    if (touched.current.done) return;
    const fill = formPrefill(defaults, now());
    if (fill === null) return;
    touched.current.done = true;
    if (!touched.current.due) { setDraft((current) => (current.dueAt === "" ? { ...current, dueAt: fill.dueAt } : current)); setDuePrefilled(true); }
    if (!touched.current.late && fill.lateAllowed !== null) setChoices((current) => ({ ...current, lateAllowed: fill.lateAllowed! }));
  }, [defaults, now]);
  const courseProhibits = course.aiPolicy === "prohibited";
  const set = <K extends keyof FormDraft>(key: K, value: FormDraft[K]) => {
    // The calendar can commit a prefilled time directly, without a React change event.
    markEdited();
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const allowsHelp = !courseProhibits && draft.aiPurposes.length > 0;
  // The fields leave the page in the review; what they said is still unsent.
  useUnsentSource((text) => phase !== "form" && phase !== "published" && JSON.stringify([draft, question, rubric]).includes(JSON.stringify(text)) ? { fill: true } : null);
  const summaryText = errorSummary(errors);

  useEffect(() => { if (summaryText) summary.current?.focus(); }, [summaryText]);
  useEffect(() => {
    let current = true;
    setRestored(null);
    void readPublishSession().then((session) => {
      if (!current || !session) return;
      const attempt = readPublishAttempt(session, course.id);
      if (attempt) setRestored({ attempt, session });
    });
    return () => { current = false; };
  }, [course.id]);

  useEffect(() => {
    const watch = watchSessionEnd(restored?.session.mark ?? null, () => setRestored(null));
    return watch.close;
  }, [restored]);

  // The course groups are read once per course; a failed read is shown, never taken for "no groups".
  useEffect(() => {
    let live = true;
    void (loadGroups ?? ((id: string) => readGroups(createApi() as Call, id)))(course.id).catch((): GroupsRead => ({ kind: "unavailable" })).then((read) => {
      if (!live) return;
      setGroups(read);
      // Every group is ticked at first: the assignment goes to all of them until the teacher narrows it.
      if (read.kind === "ready") setChoices((current) => ({ ...current, groupIds: read.groups.map((g) => g.id) }));
    });
    return () => { live = false; };
  }, [course.id, loadGroups]);

  function toReview() {
    if (rubricTaking) return;
    const found = checkForm(draft, courseProhibits);
    if (groupsMissing(groups, choices)) found.groups = f.errors.groups;
    const rubricFound = checkRubric(rubric);
    const rubricBad = rubricFound.list !== undefined || Object.keys(rubricFound.fields).length > 0;
    setRubricErrors(rubricBad ? rubricFound : undefined);
    if (rubricBad && rubricPanel.current) rubricPanel.current.open = true;
    if (found.groups && groupPanel.current) groupPanel.current.open = true;
    setErrors(found);
    setFailure(rubricBad ? rubricFormHr.summary : null);
    const questionBad = checkQuestion(question) !== null;
    if ((questionBad || found.reasons) && assistance.current) {
      assistance.current.open = true;
      if (questionBad) assistance.current.querySelector<HTMLTextAreaElement>('textarea[name="zs-question"]')?.focus();
    }
    if (Object.keys(found).length === 0 && !rubricBad && !questionBad) setPhase("review");
  }

  async function confirm() {
    if (rubricTaking) return;
    const body = assignmentBody(draft, course.aiPolicy);
    if (!body) { setPhase("form"); setFailure(a.errors.invalid); return; }
    const base = courseProhibits || body.aiPurposes.length === 0 ? body : { ...body, aiPolicy: course.aiPolicy };
    const aiBody = withDocumentKind(withPractice({ ...base, ...bodyExtras({ ...choices, summaryOnly: choices.summaryOnly && allowsHelp }, groups?.kind === "ready" ? groups.groups.length : null) }, draft), draft);
    const serialized = JSON.stringify(aiBody);
    // One retry key per body, so a repeated click after an unclear reply cannot create a second assignment.
    if (request.current?.body !== serialized) {
      request.current = { body: serialized, key: crypto.randomUUID(), recoveryId: crypto.randomUUID() };
    }
    const attempt = request.current;
    const recovery = { id: attempt.recoveryId, title: body.title, requestKey: attempt.key };
    setFailure(null);
    setPhase("publishing");
    const session = await readPublishSession();
    if (!session) {
      setFailure(f.retryPublishSession);
      setPhase("review");
      return;
    }
    const prepared = preparePublishAttempt(session, course.id, recovery);
    if (prepared.kind === "existing") {
      setRestored({ attempt: prepared.attempt, session });
      setPhase("form");
      return;
    }
    if (prepared.kind === "blocked") {
      setFailure(f.retryPublishStorage);
      setPhase("review");
      return;
    }
    // The toast only after the server confirmed (B-6, decision 2164): `confirmed` is set by `toastWhenConfirmed` alone.
    let confirmed = false;
    const { result, ...outcome } = await toastWhenConfirmed(async () => {
      const answer = await publish(course.id, aiBody, attempt.key);
      return { ...publishOutcome(answer), result: answer };
    }, () => { confirmed = true; }, publishHr.published);
    const unclear = isUncertain(result);
    setUncertain(unclear ? recovery : null);
    if (!outcome.ok && !unclear) forgetPublishAttempt(session, course.id, recovery.id);
    if (outcome.ok) {
      // Withdrawal and the declaration are switches of the new assignment: set after the create answer, each by its route.
      const id = result.kind === "available" ? result.id : null;
      if (id !== null) markPublishCreated(session, course.id, recovery.id, id);
      const rules = id === null ? [] : await (setRules ?? ((assignmentId, picked) => applyRules(createApi() as Call, assignmentId, picked)))(id, choices).catch((): RuleFailure[] => ["lateUnconfirmed", "withdrawalUnconfirmed", "declarationUnconfirmed"]);
      const rubricDone: SaveOutcome = id === null ? "none" : await (setRubricFor ?? ((assignmentId, picked) => saveRubric(createApi() as Call, assignmentId, picked)))(id, rubric).catch((): SaveOutcome => "unconfirmed");
      const templateDone: TemplateOutcome = id === null ? "none" : await (setTemplateFor ?? ((assignmentId, use) => saveTemplate(createApi() as Call, assignmentId, use)))(id, useTemplate).catch((): TemplateOutcome => "unconfirmed");
      const questionDone: QuestionOutcome = id === null ? "none" : await (setQuestionFor ?? ((assignmentId, text) => saveQuestion(createApi() as Call, assignmentId, text, { skipEmpty: true })))(id, question).catch((): QuestionOutcome => "unconfirmed");
      setRuleFailures(rules);
      setRubricOutcome(rubricDone);
      setTemplateOutcome(templateDone);
      setQuestionOutcome(questionDone);
      const settled = (o: string) => o === "saved" || o === "none";
      const restSet = settled(rubricDone) && settled(templateDone) && settled(questionDone);
      const allSet = rules.length === 0 && restSet;
      // A declaration the institution's form keeps required is final, so nothing is left to finish; it is only said here.
      if (id !== null && restSet && rules.every((name) => name === "declarationMandatory")) forgetPublishAttempt(session, course.id, recovery.id);
      // Back to the courses, whose toast region says it; without session storage the confirmation stays here.
      if (confirmed && allSet && handOverPublished()) { navigate(doneHref); return; }
      setPhase("published");
    }
    else { setFailure(outcome.error ?? a.errors.unavailable); setPhase("review"); }
  }

  const words = parseWordRange(draft.wordMin, draft.wordMax);
  const range = words && wordRangeHr({ min: words.wordMin, max: words.wordMax });
  const due = zagrebInstant(draft.dueAt);
  const consequence = consequenceOf(choices);
  // GR-82: advice under the instructions; it never stops the review or the publishing.
  const longInstructions = longSentences(draft.instructions);
  const preview = (
    <aside className={layout.sample} aria-label="Kako student vidi zadatak" data-testid="assignment-sample">
      {phase === "form" && <h2 tabIndex={-1} ref={previewHeading}>Kako student vidi zadatak</h2>}
      <p className={layout.course}>{course.name} / {documentKindHr.options[kindOf(draft.documentKind)]}</p>
      {phase === "form" ? <h3>{draft.title.trim() || f.fields.title}</h3> : <h2 className={layout.reviewTitle}>{draft.title.trim()}</h2>}
      <p className={layout.instructions}>{draft.instructions.trim() || "Ovdje će se prikazati upute za rad."}</p>
      <p>{a.workTypes[draft.workType as "seminar_paper" | "essay"]}{range && `, ${range}`}</p>
      {draft.practice && <p>{f.values.practice}</p>}
      <PreviewExtras rubric={rubric} useTemplate={useTemplate} workType={draft.workType} load={loadOutline} />
      <p className={layout.due}>Rok predaje<strong>{due ? region.deadline(due) : "Rok nije određen"}</strong></p>
      <p>{choices.lateAllowed ? "Predaja nakon roka označit će se kao kasna." : "Nakon roka ne možete predati rad."}</p>
      {consequence !== null && <p className={layout.instructions}>{`Posljedica: ${consequence}`}</p>}
      {phase === "form" && <button className={layout.jump} type="button" onClick={() => previewShortcut.current?.focus()}>Natrag na početak obrasca</button>}
    </aside>
  );

  if (restored) {
    return (
      <section className="card" aria-label={course.name}>
        <InterruptedPublish key={restored.attempt.id} attempt={{ ...restored.attempt, courseId: course.id, session: restored.session }} />
        <ActionRow>
          <Button type="button" tone="secondary" onClick={() => {
            forgetPublishAttempt(restored.session, course.id, restored.attempt.id);
            setRestored(null);
          }}>{recoveryText.startAnother}</Button>
        </ActionRow>
      </section>
    );
  }

  if (phase === "published") {
    return (
      <section aria-label={`${course.name}, ${course.academicYear}`} className="card">
        <PublishDone />
        {rubricOutcome !== "saved" && rubricOutcome !== "none" && <p className="note" role="alert">{rubricFormHr.failed[rubricOutcome]}</p>}
        {questionOutcome !== "saved" && questionOutcome !== "none" && <p className="note" role="alert">{questionHr.failed[questionOutcome]}</p>}
        {templateOutcome !== "saved" && templateOutcome !== "none" && <p className="note" role="alert">{templateFieldHr.failed[templateOutcome]}</p>}
        {ruleFailures.map((name) => <p key={name} className="note" role="alert">{f.submitRules.failed[name]}</p>)}
      </section>
    );
  }

  if (phase === "publishing") {
    return <section className="card" aria-busy="true" aria-label={`${course.name}, ${course.academicYear}`}><p role="status" className="note">{publishHr.pending}</p></section>;
  }

  if (phase === "review") {
    const everyGroup = groups?.kind === "ready" ? groups.groups : [];
    const groupsText = everyGroup.length > 0 && (choices.groupIds ?? []).length < everyGroup.length
      ? everyGroup.filter((g) => choices.groupIds?.includes(g.id)).map((g) => g.name).join(", ")
      : f.values.groupsAll;
    const rows = [
      { id: "opens", label: f.labels.opens, value: region.dateTime(draft.opensAt) },
      { id: "kind", label: f.labels.kind, value: draft.practice ? f.values.practice : f.values.regular },
      { id: "import", label: "Uvoz iz Worda i PDF-a", value: draft.importAllowed ? "Da" : "Ne" },
      { id: "ai", label: f.labels.ai, value: !allowsHelp ? f.values.aiNone : choices.summaryOnly ? f.values.aiSummary : f.values.aiCourse },
      { id: "tools", label: f.labels.tools, value: choices.externalTools ? f.values.toolsYes : f.values.toolsNo },
      { id: "late", label: f.labels.late, value: `${choices.lateAllowed ? f.values.lateOn : f.values.lateOff}${consequence === null ? "" : `; ${f.values.lateConsequence.replace("{text}", () => consequence)}`}` },
      { id: "withdrawal", label: f.labels.withdrawal, value: choices.withdrawal ? f.values.withdrawalOn : f.values.withdrawalOff },
      { id: "declaration", label: f.labels.declaration, value: choices.declarationRequired ? f.values.declarationOn : f.values.declarationOff },
    ];
    const extraRows = [
      { id: "documentKind", label: f.labels.documentKind, value: documentKindHr.options[kindOf(draft.documentKind)] },
      { id: "rubric", label: rubricFormHr.reviewLabel, value: rubric.length > 0 ? rubricFormHr.review(rubric.length) : rubricFormHr.none },
      { id: "template", label: templateFieldHr.reviewLabel, value: useTemplate ? templateFieldHr.reviewOn : templateFieldHr.reviewOff },
      { id: "question", label: questionHr.reviewLabel, value: normalizeQuestion(question) ?? questionHr.reviewNone },
    ];
    // NAS-R09: the notice the student will read, built from this form (version 1); the due time is read as Zagreb time.
    const noticeFields = {
      versionNo: 1,
      dueAt: zagrebInstant(draft.dueAt) ?? draft.dueAt,
      aiPolicy: course.aiPolicy,
      aiPurposes: allowsHelp ? draft.aiPurposes : [],
      importAllowed: draft.importAllowed === true,
      wordMin: draft.wordMin.trim() ? Number(draft.wordMin) : null,
      wordMax: draft.wordMax.trim() ? Number(draft.wordMax) : null,
    };
    return (
      <>
        <div className={layout.reviewIntro}>
          <p tabIndex={-1} ref={reviewIntro}>{course.name} / <span>{groupsText}</span></p>
          <Button type="button" tone="secondary" onClick={() => setPhase("form")}>{f.backToForm}</Button>
        </div>
        {uncertain && host && (
          <Notice tone="warn">
            <p><b>{publishHr.uncertainTitle}</b> {publishHr.uncertainBody}</p>
            <ActionRow>
              <a className="btn secondary" href={appHref(host.base, "/nastavnik/kolegiji-i-kodovi?" + new URLSearchParams({
                objava: "prekinuta", kolegij: course.id, pokusaj: uncertain.id,
              }))}>{publishHr.checkList}<LinkArrow /></a>
            </ActionRow>
          </Notice>
        )}
        <div className={layout.workspace} data-task-step={phase}>
          <div className={layout.columns}>
            {preview}
            <section className={layout.review} aria-labelledby="po-h2">
              <h2 id="po-h2">{f.reviewHeading}</h2>
              <PublishChecklist onOpen={(target) => { jumpTo.current = target; setPhase("form"); }} items={[
                { label: publishCheckHr.description, state: draft.instructions.trim() ? publishCheckHr.filled : publishCheckHr.missing, target: "zs-1" },
                { label: publishCheckHr.rubric, state: rubric.length > 0 ? publishCheckHr.filled : publishCheckHr.missing, target: "zs-criteria" },
                { label: publishCheckHr.help, state: publishCheckHr.filled, target: "zs-3" },
                { label: publishCheckHr.stages, state: publishCheckHr.later },
              ]} />
              <SummaryList rows={rows} />
              <details className={layout.fold}>
                <summary>Dokument, kriteriji i izjava</summary>
                <SummaryList rows={extraRows} />
                <p className="note">{seesLine(choices)}</p>
              </details>
              <details className={layout.fold}>
                <summary>Obavijest za studente</summary>
                <NoticePreview fields={noticeFields} />
              </details>
              <MaterialQuestions />
              <p className="note">{publishHr.reviewNote}</p>
              {failure && <p className="note" role="alert">{failure}</p>}
              <ActionRow>
                <Button type="button" onClick={() => void confirm()} disabled={rubricTaking}>{f.publish}</Button>
                <Button type="button" tone="secondary" onClick={() => setPhase("form")}>Uredi</Button>
              </ActionRow>
            </section>
          </div>
        </div>
      </>
    );
  }

  const invalid = (field: keyof FormErrors) => (errors[field] ? { error: errors[field] } : {});
  const summaryOnly = choices.summaryOnly && allowsHelp;
  const aiValue = !allowsHelp ? "none" : summaryOnly ? "summary" : "course";
  const toggleGroup = (id: string, checked: boolean) => setChoices((current) => {
    const ticked = new Set(current.groupIds ?? []);
    if (checked) ticked.add(id); else ticked.delete(id);
    return { ...current, groupIds: groups?.kind === "ready" ? groups.groups.map((g) => g.id).filter((g) => ticked.has(g)) : null };
  });
  const editor = (
    <div className={layout.editor} role="group" aria-label={`${course.name}, ${course.academicYear}`} onChangeCapture={markEdited}>
        {summaryText && <p id="wz-err" className="err" role="alert" tabIndex={-1} ref={summary}>{f.errorsPrefix} {summaryText}</p>}
        {failure && <p className="err" role="alert">{failure}</p>}
        {!onPhaseChange && <SummaryList rows={[{ id: "course", label: f.course, value: `${course.name}, ${course.academicYear}` }]} />}

        <Section id="zs-1" title={f.sections.basics}>
          <TextField placeholder="Unesite naslov" label={f.fields.title} value={draft.title} maxLength={160} autoComplete="off" hint={f.fields.titleHint} className={layout.guidance}
            {...invalid("title")} onChange={(event) => set("title", event.target.value)} />
          <TextArea placeholder="Što student treba napraviti?" label={f.fields.description} rows={2} value={draft.instructions} maxLength={20_000}
            {...invalid("instructions")} onChange={(event) => set("instructions", event.target.value)} />
          {longInstructions && <p className="note" data-testid="long-sentences">{f.fields.longSentences(longInstructions.count, longInstructions.first)}</p>}
          <FieldGrid>
            <Select label={f.fields.workType} value={draft.workType} options={workOptions}
              onChange={(event) => set("workType", event.target.value as WorkType)} />
            <DocumentKindField value={kindOf(draft.documentKind)} onChange={(value) => set("documentKind", value)} />
          </FieldGrid>
        </Section>

        <Section id="zs-2" title={f.sections.schedule}>
          <FieldGrid>
            <TextField label={f.fields.opens} type="datetime-local" value={draft.opensAt} hint={f.fields.opensHint} className={layout.guidance}
              {...invalid("opensAt")} onChange={(event) => set("opensAt", event.target.value)} />
            <TextField label={f.fields.due} type="datetime-local" value={draft.dueAt} className={duePrefilled && draft.dueAt ? "" : layout.guidance} hint={duePrefilled && draft.dueAt !== "" ? f.fields.duePrefilled : f.fields.dueHint}
              {...invalid("dueAt")} onChange={(event) => { touched.current.due = true; setDuePrefilled(false); set("dueAt", event.target.value); }} />
            <TextField placeholder="Po želji" label={f.fields.wordMin} inputMode="numeric" value={draft.wordMin}
              onChange={(event) => set("wordMin", event.target.value)} />
            <TextField placeholder="Po želji" label={f.fields.wordMax} inputMode="numeric" value={draft.wordMax}
              {...invalid("wordMax")} onChange={(event) => set("wordMax", event.target.value)} />
          </FieldGrid>
          <span className={layout.zone}>Vrijeme u Zagrebu</span>
        </Section>

        {groups?.kind === "unavailable" && <p className="meta" role="status">{f.groups.unavailable}</p>}
        <details className={layout.fold} ref={groupPanel}>
          <summary id="zs-groups">Grupe i vrsta zadatka</summary>
          <PracticeField checked={draft.practice === true} onChange={(value) => set("practice", value)} />
          {groups === null ? <p className="meta" role="status">{f.groups.loading}</p>
            : groups.kind === "unavailable" ? null
            : groups.groups.length === 0 ? <p className="meta">{f.groups.none}</p>
            : (
              <>
                <OptionGroup legend={f.groups.legend} name="groups" kind="checkbox" value={choices.groupIds ?? []}
                  options={groups.groups.map((g) => ({ value: g.id, label: g.name }))} onChange={toggleGroup} />
                {errors.groups ? <p className="err" role="alert">{errors.groups}</p> : <p className="meta">{f.groups.hint}</p>}
              </>
            )}
        </details>

        <details className={layout.fold} ref={assistance}>
          <summary id="zs-3">{f.sections.rules}</summary>
          <p className="note">{f.rules.note}</p>
          <OptionGroup legend={f.rules.aiLegend} name="ai" value={aiValue}
            options={[
              ...(courseProhibits ? [] : [{ value: "course", label: f.rules.aiCourse }, { value: "summary", label: f.rules.aiSummary }]),
              { value: "none", label: f.rules.aiNone },
            ]}
            onChange={(value) => {
              set("aiPurposes", value === "course" ? [...AI_PURPOSES] : value === "summary" ? ["literature_search"] : []);
              setChoices((current) => ({ ...current, summaryOnly: value === "summary" }));
            }} />
          {courseProhibits || summaryOnly ? <p className="meta">{courseProhibits ? f.rules.courseProhibits : f.rules.aiSummaryHint}</p> : null}
          <PurposeReasonsField allowed={allowsHelp ? draft.aiPurposes : []} value={draft.aiPurposeReasons}
            onChange={(next) => set("aiPurposeReasons", next)} />
          <OptionGroup legend={f.rules.toolsLegend} name="tools" value={choices.externalTools ? "yes" : "no"}
            options={[{ value: "yes", label: f.rules.toolsYes }, { value: "no", label: f.rules.toolsNo }]}
            onChange={(value) => setChoices((current) => ({ ...current, externalTools: value === "yes" }))} />
          <p className="meta">{f.rules.toolsHint}</p>
          <ImportAllowedField value={draft.importAllowed === true} onChange={(value) => set("importAllowed", value)} />
          <QuestionField value={question} onChange={setQuestion} />
          <p className="meta">{f.rules.seen}</p>
        </details>

        <details className={layout.fold}>
          <summary id="zs-4">{f.sections.recorded}</summary>
          <p className="note">{f.recorded.note}</p>
          <ul className="facts">{f.recorded.items.map((text) => <li key={text}>{text}</li>)}</ul>
          <p className="note">{f.recorded.scope}</p>
        </details>

        <details className={layout.fold}>
          <summary id="zs-5">{f.sections.submitRules}</summary>
          <p className="note">{f.submitRules.note}</p>
          <SubmissionRules value={choices} onChange={(next) => { if (next.lateAllowed !== undefined || next.lateConsequence !== undefined) touched.current.late = true; setChoices((current) => ({ ...current, ...next })); }} />
        </details>

        <details className={layout.fold} ref={rubricPanel}>
          <summary id="zs-criteria">{rubricFormHr.heading}</summary>
          <RubricField value={rubric} onChange={(next) => { markEdited(); setRubric(next); }} errors={rubricErrors} client={rubricClient} onTakingChange={setRubricTaking} />

        </details>
        <details className={layout.fold}>
          <summary>{templateFieldHr.reviewLabel}</summary>
          <TemplateField value={useTemplate} onChange={setUseTemplate} workType={draft.workType} load={loadOutline} />
        </details>
    </div>
  );
  return (
    <>
      {!onPhaseChange && <p className="lede">{f.intro}</p>}
      <div className={layout.workspace} data-task-step={phase}>
        <button className={layout.jump} ref={previewShortcut} type="button" onClick={() => previewHeading.current?.focus()}>
          Prikaži studentski pretpregled
        </button>
        <div className={layout.columns}>
          {editor}
          {preview}
          <div className={layout.finish}>
            <p className="meta">{f.submitHint}</p>
            <ActionRow>
              <Button type="button" onClick={toReview} disabled={rubricTaking}>{f.review}</Button>
              <a className="btn secondary" href={cancelHref}>{f.cancel}</a>
            </ActionRow>
          </div>
        </div>
      </div>
    </>
  );
}
