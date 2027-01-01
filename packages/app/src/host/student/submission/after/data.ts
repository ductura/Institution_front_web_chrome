// What the submitted work's screen shows the student, made from what the student's own routes answer.
import type { CommentThread } from "@/client/comments";
import { resolveCommentAnchor, type TextAnchor } from "@/domain/collaboration/anchor";

import { LITERATURE } from "../../../submitted/engine-sheet";
import { quoted, timeOf, type Anchor, type ReaderData } from "../../../submitted/reader-model";
import type { SubmittedBlock } from "../submitted-text";
import { PUBLISHED_TITLE, PUBLISHED_UNREAD, type Published } from "../../rubric/published";
import type { AfterSubmission } from "./read";
import type { StudentScreen } from "./student-parts";

/** The prototype names only the day of what the teacher did, ending in the period of the year. */
const dateOf = (at: string) => timeOf(at).replace(/ u \d.*$/, "");

/** The text of each version that was asked for; null when it could not be read. */
export type Texts = ReadonlyMap<number, readonly SubmittedBlock[] | null>;
export type Byline = { readonly kind?: string; readonly institution?: string | null; readonly author?: string | null };

const textOf = (block: SubmittedBlock) => block.runs.map((run) => run.text).join("");
const mapOf = (blocks: readonly SubmittedBlock[]) => new Map(blocks.map((b) => [b.id, textOf(b)]));

/**
 * The chapters under the highest heading. `order` is what our engine drew, so tables and pictures keep their place;
 * without it the order of the text is used.
 */
export function chaptersOf(blocks: readonly SubmittedBlock[], order?: readonly string[]): ReaderData["chapters"] {
  const headings = blocks.filter((b) => b.kind === "heading" && textOf(b).trim() !== "");
  const highest = Math.min(...headings.map((b) => b.level));
  const titles = new Map(headings.filter((b) => b.level === highest).map((b) => [b.id, textOf(b).trim()]));
  const out: { title: string; blocks: string[] }[] = [];
  for (const id of order?.length ? order : blocks.map((b) => b.id)) {
    const title = titles.get(id);
    if (id === LITERATURE && out.at(-1)?.title.toLocaleLowerCase("hr") !== "literatura") out.push({ title: "Literatura", blocks: [] });
    if (title !== undefined) out.push({ title, blocks: [] });
    else {
      if (out.length === 0) out.push({ title: "", blocks: [] });
      out.at(-1)!.blocks.push(id);
    }
  }
  return out;
}

function placeOf(anchor: TextAnchor | null, text: ReadonlyMap<string, string> | undefined): Anchor | null {
  const content = anchor ? text?.get(anchor.nodeId) : undefined;
  if (!anchor || content === undefined) return null;
  const at = resolveCommentAnchor(anchor, anchor.nodeId, content);
  return at.status === "exact" || at.status === "moved" ? quoted(anchor.nodeId, content, at.start, at.end) : null;
}

/** A grade published after the work was sent back is the last word; an older one gives way to the rework. */
export const publishedLeads = ({ published, standing, due }: AfterSubmission): boolean =>
  published !== null && (standing !== "rework" || due === null || Date.parse(published.publishedAt) > Date.parse(due.returnedAt));

/** Who wrote a comment and about when; the server keeps the time only to a window of 5 minutes. */
function signed(c: CommentThread["comments"][number]): string {
  const who = c.role === "student" ? "Ti" : "Nastavnik";
  const at = timeOf(c.createdWindow);
  return at ? `${who}, ${at.replace(" u ", " oko ")}` : who;
}

/** One sentence on where the work stands. */
export function aboutOf(work: AfterSubmission): string {
  const { published } = work;
  const lead = published !== null && publishedLeads(work) ? publishedText(published) + (work.standing === null ? " " + STANDING_UNREAD : "") : standingText(work);
  return lead + (work.unread.includes("published") ? " " + PUBLISHED_UNREAD : "") + (work.unread.includes("history") ? " Ranije predaje trenutačno nije moguće učitati." : "");
}
const STANDING_UNREAD = "Stanje pregleda trenutačno nije moguće učitati.";
const publishedText = ({ grade, publishedAt }: Published) => (grade === null ? "" : `Radna ocjena: ${grade}. `) + `Objavljeno ${dateOf(publishedAt)}`;
function standingText({ standing, conclusion, due, unread, threads }: AfterSubmission): string {
  if (standing === null) return STANDING_UNREAD + " Predana verzija je spremljena.";
  if (standing === "concluded" && conclusion) return `Nastavnik je zaključio pregled ${dateOf(conclusion.publishedAt)}`;
  if (standing === "rework" && due) {
    return `Nastavnik je ${dateOf(due.returnedAt)} vratio rad na doradu. Predana verzija ostaje spremljena.` +
      (due.revisionDueAt === null ? "" : ` Rok dorade: ${timeOf(due.revisionDueAt)}.`);
  }
  // Whether the reading is over is not known while the grade could not be read.
  if (unread.includes("published")) return "Predana verzija je spremljena.";
  if (threads.some((t) => t.comments.some((c) => c.role !== "student"))) {
    return "Nastavnik ga čita i već je komentirao. Osvrt će se pojaviti ovdje kad zaključi pregled.";
  }
  return "Nastavnik ga čita. Osvrt će se pojaviti ovdje kad zaključi pregled.";
}

export function readerDataOf(work: AfterSubmission, texts: Texts, order: readonly string[], { title, byline }: { readonly title: string; readonly byline: Byline }): ReaderData {
  const { submitted } = work;
  const shown = texts.get(submitted.revision);
  const text = shown ? mapOf(shown) : undefined;
  return {
    title, workType: byline.kind ?? "Rad", student: byline.author?.trim() || "Autor", teacher: null, institution: byline.institution ?? null,
    receiptId: null, revision: submitted.revision,
    versions: work.versions.map((v) => {
      const blocks = texts.get(v.revision);
      return { revision: v.revision, at: v.at, text: blocks ? mapOf(blocks) : null, failed: blocks === null };
    }),
    chapters: shown ? chaptersOf(shown, order) : [],
    comments: work.threads.map((t: CommentThread) => {
      const [first, ...replies] = t.comments;
      return {
        id: t.id, resolved: t.state === "resolved", body: first?.body ?? "Komentar je obrisan.", anchor: placeOf(t.anchor, text),
        by: first && signed(first),
        also: (t.also ?? []).flatMap((place) => placeOf(place, text) ?? []),
        replies: replies.map((r) => ({ who: signed(r), text: r.body ?? "Odgovor je obrisan." })),
      };
    }),
    railLabel: "Pregled predanog rada", railTitle: "Moj rad",
  };
}

export function studentScreenOf(work: AfterSubmission, data: ReaderData, replayHref: string | null): StudentScreen {
  const text = data.versions.find((v) => v.revision === data.revision)?.text;
  return {
    state: work.standing === "concluded" ? "osvrt" : work.standing === "rework" ? "dorada" : "ceka",
    published: work.published === null ? null : { title: PUBLISHED_TITLE[work.published.kind], text: publishedText(work.published), leads: publishedLeads(work) },
    about: aboutOf(work), submittedAt: timeOf(work.submitted.at), replayHref,
    conclusion: work.standing === "concluded" && work.conclusion ? { body: work.conclusion.text, at: dateOf(work.conclusion.publishedAt) } : null,
    tasks: work.tasks.map((task) => {
      const whole = task.nodeId === null ? undefined : text?.get(task.nodeId);
      const said = data.comments.find((c) => c.id === task.threadId)?.anchor;
      return { id: task.id, text: task.text, anchor: said ?? (whole ? quoted(task.nodeId!, whole, 0, whole.length) : null) };
    }),
    unread: { text: text == null, standing: work.standing === null, published: work.unread.includes("published"), history: work.unread.includes("history"), comments: work.unread.includes("comments"), tasks: work.unread.includes("plan") },
  };
}
