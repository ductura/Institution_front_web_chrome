import { createElement as h, type ReactNode } from "react";

import type { NoticeView } from "@/components/student/assignment-notice-read";
import { zagrebParts } from "@/components/summary/zagreb-time";
import { AI_PURPOSES } from "@/components/teacher/assignment-create";
import type { WorkLanguage } from "@/domain/assignment/work-language";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { Empty, Entry, InfoBox, InnerTitle, Note, State, TitleRow } from "./panels/parts";
import styles from "./SidePanels.module.css";

export { EditorPanelLayout, type EditorPanelLayoutProps } from "./layout-prefs/EditorPanelLayout";

/**
 * "Upute" and "Rad" of the right panel (FE-D9, design editor-v11 §5.1). Both
 * render one `PanelLoad`, so each has its loading, error and empty state
 * before any data source is wired: the page passes invented data of the
 * real shape until the reads exist (#476), and only the source changes then.
 *
 * Upute reads the `NoticeView` the S3 notice reads (F-7): the task, its due
 * time in Zagreb wall-clock (the same text on every machine) and the uses of
 * tools article 8 allows. The FPZG form check is not built: its profile is
 * not confirmed (design README §9.4), so the panel says where it will be and
 * shows no invented finding. Rad lists the stages read-only; the actions of
 * the handoff (submit a stage, AI statement, package) are marked "uskoro".
 * Text is rendered as React text, never as HTML. Written with createElement,
 * like ProcessSummaryView, so the unit tests render it without a JSX step.
 */

const t = messagesHr.workspace;
const tools = messagesHr.teacher.tools;

export type PanelLoad<T> =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "empty" }
  | { kind: "ready"; value: T };

export type StageState = keyof typeof t.rad.stageState;

export type WorkStage = {
  id: string;
  name: string;
  state: StageState;
  /** The mentor's note when a stage was returned or approved with one. */
  note?: string;
};

export type WorkOverview = { stages: readonly WorkStage[] };

/** The shared states before the data is ready. */
function notReady(load: Exclude<PanelLoad<unknown>, { kind: "ready" }>, empty: string): ReactNode {
  if (load.kind === "loading") return h("p", { className: "rail-empty", role: "status" }, t.panelLoading);
  if (load.kind === "unavailable") return h("p", { className: styles.error, role: "alert" }, t.panelUnavailable);
  return h("p", { className: "rail-empty" }, empty);
}

const soon = () => h("span", { className: "soon" }, t.soon);

// ED-OGL-16 (sample `titleRow`): each part opens with the title row, `more` stands at its end.
function part(title: string, more: ReactNode, ...children: ReactNode[]): ReactNode {
  return h("section", { className: styles.part, "aria-label": title }, h(TitleRow, { title }, more), ...children);
}

function dueText(iso: string): string | null {
  const parts = zagrebParts(iso);
  return parts ? t.upute.due.replace("{date}", parts.date).replace("{time}", parts.time) : null;
}

/**
 * `workLanguage` is the language of the student's work (M2.10-P02), read
 * beside the notice and not part of it; without one the line is left out
 * rather than guessed.
 */
export function InstructionsPanel({
  load,
  workLanguage = null,
}: {
  load: PanelLoad<NoticeView>;
  workLanguage?: WorkLanguage | null;
}): ReactNode {
  if (load.kind !== "ready") return notReady(load, t.instructionsEmpty);
  const view = load.value;
  const due = dueText(view.dueAt);
  const allowed = AI_PURPOSES.filter((purpose) => view.aiPurposes.includes(purpose));
  return h(
    "div",
    { className: styles.panel },
    part(
      t.upute.task,
      null,
      h(InnerTitle, null, view.title),
      due ? h("p", { className: styles.meta }, due) : null,
      workLanguage
        ? h("p", { className: styles.meta }, t.upute.workLanguage.replace("{language}", t.upute.workLanguages[workLanguage]))
        : null,
      h(InfoBox, null, h("span", { className: styles.text }, view.instructions)),
    ),
    part(
      t.upute.toolsAllowed,
      null,
      allowed.length > 0
        ? h("ul", { className: styles.list }, ...allowed.map((purpose) => h("li", { key: purpose }, h(Entry, { title: tools.purposes[purpose], end: h("span") }))))
        : h(Note, null, t.upute.toolsNone),
    ),
    part(
      t.upute.checks,
      h("span", { className: "soon" }, t.soon),
      h(Note, null, t.upute.checksNote),
    ),
  );
}

// ED-OGL-5 (sample `entry` rows): the stage's name over the mentor's note, its state at the end.
function stageItem(stage: WorkStage): ReactNode {
  return h(
    "li",
    { key: stage.id, className: styles.stage },
    h(Entry, {
      title: stage.name,
      hint: stage.note ? t.rad.mentorNote.replace("{note}", stage.note) : undefined,
      end: h(State, { state: stage.state, children: t.rad.stageState[stage.state] }),
    }),
  );
}

export function WorkPanel({ load }: { load: PanelLoad<WorkOverview> }): ReactNode {
  if (load.kind !== "ready") return notReady(load, t.workEmpty);
  const { stages } = load.value;
  return h(
    "div",
    { className: styles.panel },
    part(
      t.rad.stages,
      null,
      stages.length > 0
        ? h("ol", { className: styles.stages }, ...stages.map(stageItem))
        : h(Empty, null, t.rad.stagesEmpty),
    ),
    part(
      t.rad.attachments,
      null,
      h(
        "ul",
        { className: styles.actions },
        h("li", { key: "ai" }, h(Entry, { title: t.rad.aiStatement, end: soon() })),
        h("li", { key: "package" }, h(Entry, { title: t.rad.package, end: soon() })),
      ),
    ),
  );
}
