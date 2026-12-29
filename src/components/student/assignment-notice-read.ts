// The server database module is not part of the web: the one thing read from
// it is the shape of a transaction, so it is declared here until the notice is
// read through the generated client (WEB-12).
export interface ActorTransaction {
  query<R>(text: string, values?: readonly unknown[]): Promise<{ readonly rows: R[] }>;
}
export type WithActor = <T>(token: string, fn: (tx: ActorTransaction) => Promise<T>) => Promise<T>;

import { AI_PURPOSES, type AiPurpose } from "@/components/teacher/assignment-create";

// F-7 (#336): the S3 notice is read on the server under the session
// principal. RLS (assignment_read, assignment_version_read and the own-row
// notice_acknowledgment_read) decides what a student may see; nothing here
// writes, and the identity never comes from the browser. The query always
// returns one row, so a closed or expired session (no current user) is told
// apart from a student without access to the assignment.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NoticeView {
  assignmentId: string;
  versionNo: number;
  title: string;
  instructions: string;
  /** Any work type the server accepts, not only those the teacher form offers. */
  workType: string;
  /** D-05: "extended" adds version comparisons to what the teacher sees. */
  evidenceProfile: "basic" | "extended";
  opensAt: string;
  dueAt: string;
  /** As stored; it enters the notice fingerprint (DAN-306). */
  aiPolicy: string;
  aiPurposes: AiPurpose[];
  /** ED-D-SVRHE (SRV#1317): the teacher's reason beside a purpose the version does not allow; absent when none. */
  aiPurposeReasons?: Partial<Record<AiPurpose, string>>;
  wordMin: number | null;
  wordMax: number | null;
  /** ASIST-S1: the Assistant may only summarise literature; absent on a server that does not send it. */
  aiSummaryOnly?: boolean;
  /** Server time of the student's acknowledgment of this version, or null. */
  acknowledgedAt: string | null;
}

export type LegacyNoticeView = NoticeView & { templateVersion: 2 };

export type NoticeRead =
  | { kind: "available"; view: LegacyNoticeView }
  | { kind: "signedOut" | "notFound" | "unavailable" };

interface Row {
  user_id: string | null;
  role: string | null;
  version_no: number;
  notice_template_version: number;
  title: string;
  instructions: string;
  work_type: string;
  evidence_profile: "basic" | "extended";
  opens_at: Date;
  due_at: Date;
  ai_policy: string;
  ai_purposes: string[];
  word_min: number | null;
  word_max: number | null;
  acknowledged_at: Date | null;
}

const QUERY = `WITH me AS (SELECT app.current_user_id() AS user_id)
SELECT me.user_id, institution.actor_assignment_role(a.id) AS role, a.notice_template_version, v.version_no, v.title, v.instructions,
  v.work_type, v.evidence_profile, v.opens_at, v.due_at, v.ai_policy, v.ai_purposes, v.word_min, v.word_max,
  (SELECT n.acknowledged_at FROM institution.notice_acknowledgment n
    WHERE n.assignment_id = a.id AND n.version_no = a.current_version AND n.student_id = me.user_id) AS acknowledged_at
FROM me
LEFT JOIN institution.assignment a ON a.id = $1
LEFT JOIN institution.assignment_version v ON v.assignment_id = a.id AND v.version_no = a.current_version`;

export async function readNotice(token: string | undefined, assignmentId: string, withActor: WithActor): Promise<NoticeRead> {
  if (!token || !TOKEN.test(token)) return { kind: "signedOut" };
  if (!UUID.test(assignmentId)) return { kind: "notFound" };
  try {
    const row = await withActor(token, async (tx) => (await tx.query<Row>(QUERY, [assignmentId])).rows[0]);
    if (!row?.user_id) return { kind: "signedOut" };
    // Only a student of the course acknowledges; anyone else sees no notice.
    if (row.role !== "student") return { kind: "notFound" };
    // This older screen has only the catalogue for template 2.
    if (row.notice_template_version !== 2) return { kind: "unavailable" };
    return {
      kind: "available",
      view: {
        assignmentId,
        versionNo: row.version_no,
        templateVersion: row.notice_template_version,
        title: row.title,
        instructions: row.instructions,
        workType: row.work_type,
        evidenceProfile: row.evidence_profile,
        opensAt: row.opens_at.toISOString(),
        dueAt: row.due_at.toISOString(),
        aiPolicy: row.ai_policy,
        aiPurposes: row.ai_policy === "prohibited"
          ? []
          : AI_PURPOSES.filter((p) => row.ai_purposes.includes(p)),
        wordMin: row.word_min,
        wordMax: row.word_max,
        acknowledgedAt: row.acknowledged_at ? row.acknowledged_at.toISOString() : null,
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}
