import type { createApi } from "../../../../../../src/client/api";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { askWithheld } from "../../../../../../src/client/withheld-reads";
import type { ReviewLedger } from "./review-ledger";

export type ReviewRow = { assignmentId: string; title: string; student: string; count: number | null };

export async function reviewQueue(
  courses: readonly TeacherCourse[], now: number, call: ReturnType<typeof createApi>,
  ledger: ReviewLedger | null, active: () => boolean,
): Promise<{ rows: ReviewRow[]; incomplete: boolean }> {
  const tasks = courses.flatMap(c => c.assignments).sort((a, b) => {
    const x = Date.parse(a.dueAt) - now, y = Date.parse(b.dueAt) - now;
    return Number(x < 0) - Number(y < 0) || Math.abs(x) - Math.abs(y);
  });
  const ids = [...new Set(tasks.map(a => a.id.toLowerCase()))];
  const result = new Map<string, ReviewRow>();
  const received = new Set<string>();
  for (let i = 0; active() && i < ids.length; i += 500) {
    const assignmentIds = ids.slice(i, i + 500);
    try {
      const { result: response } = await askWithheld("teacher.assignment-submissions.post", {
        params: undefined, query: undefined, body: { assignmentIds },
      }, call);
      if (!response.ok) break;
      for (const assignment of response.body.assignments) {
        const id = assignment.assignmentId.toLowerCase();
        if (!assignmentIds.includes(id)) continue;
        received.add(id);
        const remaining = assignment.submissions.flatMap(work => {
          if (!work.submitted) return [];
          const state = ledger?.status(work) ?? "unknown";
          return state === "reviewed" ? [] : [{ student: work.studentId, state }];
        });
        const first = remaining.find(w => w.state === "pending") ?? remaining[0];
        if (first) result.set(id, {
          assignmentId: id, title: "", student: first.student,
          count: remaining.some(w => w.state === "unknown") ? null : remaining.length,
        });
      }
    } catch { break; }
  }
  const rows = tasks.flatMap(task => {
    const row = result.get(task.id.toLowerCase());
    return row ? [{ ...row, title: task.title }] : [];
  });
  return { rows, incomplete: received.size !== ids.length };
}
