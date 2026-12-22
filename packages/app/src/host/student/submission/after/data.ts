// What the copied screen (uzor/student.js) shows, made from what the student's own routes answer.
import type { CommentThread } from "@/client/comments";
import { resolveTextAnchor } from "@/domain/collaboration/anchor";
import type { TextAnchor } from "@/domain/collaboration/anchor";
import { wordsOf, type SubmittedBlock } from "../submitted-text";
import type { AfterSubmission, Part } from "./read";
import type { Chapter, Place, Rad } from "./uzor/student";

export type Texts = ReadonlyMap<number, readonly SubmittedBlock[] | null>;
export type Byline = { readonly kind?: string; readonly institution?: string | null; readonly course?: string | null; readonly author?: string | null };
export type Moments = { readonly moment: (iso: string) => string; readonly day: (iso: string) => string };

const textOf = (block: SubmittedBlock) => block.runs.map((run) => run.text).join("");

/** The parts under the highest heading of the work; what stands before the first one is a part of its own. */
export function chaptersOf(blocks: readonly SubmittedBlock[], title: string): Chapter[] {
  const top = Math.min(...blocks.filter((b) => b.kind === "heading" && textOf(b).trim() !== "").map((b) => b.level));
  const out: { title: string; literature: boolean; heading: string | null; blocks: [string][] }[] = [];
  for (const block of blocks) {
    const text = textOf(block).trim();
    if (block.kind === "heading" && block.level === top && text !== "") {
      out.push({ title: text, literature: /literatur|bibliograf/i.test(text), heading: block.id, blocks: [[block.id]] });
    } else {
      if (out.length === 0) out.push({ title: Number.isFinite(top) ? "Početak rada" : title, literature: false, heading: null, blocks: [] });
      out.at(-1)!.blocks.push([block.id]);
    }
  }
  return out;
}

/** Adds the passages that only an earlier version has, each after the passage it followed, so a comparison shows them as removed. */
export function withRemoved(chapters: readonly Chapter[], earlier: readonly SubmittedBlock[]): Chapter[] {
  const out = chapters.map((c) => ({ ...c, blocks: [...c.blocks] }));
  const known = new Set(out.flatMap((c) => c.blocks.map(([id]) => id)));
  let before: string | null = null;
  for (const { id } of earlier) {
    if (!known.has(id)) {
      const chapter = out.find((c) => c.blocks.some(([b]) => b === before)) ?? out[0];
      if (!chapter) return out;
      chapter.blocks.splice(before === null ? 0 : chapter.blocks.findIndex(([b]) => b === before) + 1, 0, [id]);
      known.add(id);
    }
    before = id;
  }
  return out;
}

function placeOf(anchor: TextAnchor, text: ReadonlyMap<string, string> | undefined, version: number): Place {
  const content = text?.get(anchor.nodeId);
  const at = content === undefined ? null : resolveTextAnchor(anchor, anchor.nodeId, content);
  return at !== null && (at.status === "exact" || at.status === "moved")
    ? { block: anchor.nodeId, version, start: at.start, end: at.end, quote: content!.slice(at.start, at.end) }
    // No place in the submitted text: the screen shows the comment without "U radu".
    : { block: anchor.nodeId, version, start: -1, end: -1, quote: anchor.quote };
}

/** One sentence on where the work stands. */
export function aboutOf({ standing, conclusion, due }: AfterSubmission, moment: (iso: string) => string): string {
  if (standing === null) return "Stanje pregleda trenutačno nije moguće učitati. Predana verzija je spremljena.";
  if (standing === "concluded" && conclusion) return `Nastavnik je zaključio pregled ${moment(conclusion.publishedAt)}`;
  if (standing === "rework" && due) {
    return `Nastavnik je ${moment(due.returnedAt)} vratio rad na doradu. Predana verzija ostaje spremljena.` +
      (due.revisionDueAt === null ? "" : ` Rok dorade: ${moment(due.revisionDueAt)}`);
  }
  return "Nastavnik ga čita. Osvrt će se pojaviti ovdje kad zaključi pregled.";
}

export function radOf(work: AfterSubmission, texts: Texts, { title, byline, replay, moment, day }: Moments & {
  readonly title: string; readonly byline: Byline; readonly replay: string | null;
}): Rad {
  const { submitted, threads, standing } = work;
  const version = submitted.revision;
  const maps = new Map<number, ReadonlyMap<string, string>>();
  const failed = new Set<number>();
  for (const [v, blocks] of texts) {
    if (blocks) maps.set(v, new Map(blocks.map((b) => [b.id, textOf(b)])));
    else failed.add(v);
  }
  const shown = texts.get(version) ?? null;
  let chapters = shown ? chaptersOf(shown, title) : [];
  for (const [v, blocks] of texts) if (v !== version && blocks) chapters = withRemoved(chapters, blocks);
  const words = shown ? wordsOf(shown) : null;
  const text = maps.get(version);
  const comments = threads.map((t: CommentThread) => {
    const [first, ...replies] = t.comments;
    const main = t.anchor ? placeOf(t.anchor, text, version) : null;
    return {
      ...(main ?? { block: null, version, start: -1, end: -1, quote: "" }),
      id: t.id, resolved: t.state === "resolved", body: first?.body ?? "Komentar je obrisan.",
      links: (t.also ?? []).map((a) => placeOf(a, text, version)),
      replies: replies.map((r) => ({ role: r.role === "student" ? "student" as const : "teacher" as const, text: r.body ?? "Odgovor je obrisan." })),
    };
  });
  const tasks = work.tasks.map((task) => {
    const thread = comments.find((c) => c.id === task.threadId && c.start >= 0);
    const whole = task.nodeId === null ? undefined : text?.get(task.nodeId);
    const anchor: Place | null = thread?.block ? { block: thread.block, version, start: thread.start, end: thread.end, quote: thread.quote }
      : whole ? { block: task.nodeId!, version, start: 0, end: whole.length, quote: whole } : null;
    return { id: task.id, text: task.text, block: anchor?.block ?? null, anchor };
  });
  const author = byline.author?.trim() ?? "";
  const details: [string, string][] = [["Autor", author], ["Ustanova", byline.institution ?? ""], ["Kolegij", byline.course ?? ""],
    ["Vrsta rada", byline.kind ?? ""], ["Datum predaje", moment(submitted.at)]];
  return {
    version, title, chapters, words, comments, tasks, replay, failed, texts: maps,
    state: standing === "concluded" ? "osvrt" : standing === "rework" ? "dorada" : "ceka",
    kind: byline.kind ?? "", student: author, institution: byline.institution ?? "", teacher: "Nastavnik",
    initials: author.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]!.toLocaleUpperCase("hr")).join(""),
    at: moment(submitted.at), about: aboutOf(work, moment),
    versions: work.versions.map((v) => ({ v: v.revision, at: moment(v.at), short: day(v.at) })),
    conclusion: standing === "concluded" && work.conclusion ? { body: work.conclusion.text, at: moment(work.conclusion.publishedAt), items: [] } : null,
    details: details.filter(([, value]) => value !== ""),
    unread: new Set<Part>(work.unread),
  };
}
