// R-38: one explicit request to the named person. The work thread is shared with the teaching
// team. Even startConversation omits context, so use the generated operation with its work id.
import migrationContracts from "@/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "@/client/schema-check";
import { browserMarkStore, currentSession } from "@/client/session-marks";
import { sendWithKey } from "../../shared/actions/request-key";
import type { ApiCall } from "../../shared/api-call";

const READ = "mentorship.student-mentorships.get";
const WRITE = "messages.conversations.post";
const schema = migrationContracts[READ].responses["200"].content["application/json"].schema as Schema;
const session = () => currentSession(browserMarkStore())?.tag;
export type MentorHelpCall = ApiCall<typeof READ | typeof WRITE>;
export type HelpOutcome = "sent" | "expired" | "changed" | "signedOut" | "failed" | "unknown";
type Missing = { kind: "none" | "signedOut" | "unavailable" };
export type MentorHelp = Missing | {
  readonly kind: "ready";
  readonly recipientId: string;
  readonly name: string;
  readonly message: string;
  send(): Promise<HelpOutcome>;
};

type Recipient = { kind: "found"; mentorshipId: string; mentorId: string; name: string };

async function recipient(call: MentorHelpCall, assignmentId: string): Promise<Recipient | Missing> {
  try {
    const reply = await call(READ, { params: undefined, query: undefined, body: undefined });
    if (!reply.ok) return { kind: reply.status === 401 ? "signedOut" : "unavailable" };
    if (reply.status !== 200 || !matchesSchema(schema, reply.body)) return { kind: "unavailable" };
    const matches = reply.body.mentorships.filter((m) => m.assignmentId === assignmentId);
    if (!matches.length) return { kind: "none" };
    const row = matches[0];
    const given = row?.mentorName?.givenName.trim();
    const family = row?.mentorName?.familyName.trim();
    if (matches.length !== 1 || !row || !given || !family) return { kind: "unavailable" };
    return { kind: "found", mentorshipId: row.mentorshipId, mentorId: row.mentorId, name: given + " " + family };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Pass the fixed localised question. Display name and message together and retain this object for retries.
 * The server checks the work relation on write. It cannot atomically check the mentor's role at that instant. */
export async function readMentorHelp(call: MentorHelpCall, assignmentId: string, documentId: string, message: string): Promise<MentorHelp> {
  if (!assignmentId.trim() || !documentId.trim() || !message.trim()) return { kind: "unavailable" };
  const tag = session();
  const preview = await recipient(call, assignmentId);
  if (preview.kind !== "found") return preview;
  const shown = preview;
  if (session() !== tag) return { kind: "signedOut" };

  const body = { participantIds: [shown.mentorId.toLowerCase()], body: message, context: { kind: "work" as const, workId: documentId } };
  let pending: Promise<HelpOutcome> | undefined;
  let uncertainSince: number | undefined;
  let previousKey: string | undefined;

  async function submit(): Promise<HelpOutcome> {
    const fresh = await recipient(call, assignmentId);
    if (session() !== tag || fresh.kind === "signedOut") return "signedOut";
    if (fresh.kind === "unavailable") return "failed";
    if (fresh.kind !== "found" || fresh.mentorshipId !== shown.mentorshipId ||
        fresh.mentorId !== shown.mentorId || fresh.name !== shown.name) return "changed";

    const now = Date.now();
    // The server remembers the key for one day. A late retry could become a second message.
    if (uncertainSince !== undefined && now - uncertainSince >= 86_400_000) return "expired";
    const reply = await sendWithKey(WRITE, body, (key) => {
      // A busy tab can evict an unanswered key from the shared cache. Never replace it on retry.
      const requestKey = previousKey ??= key;
      return call(WRITE, { params: undefined, query: undefined, body: { ...body, requestKey } });
    }, {
      expected: ({ status, body: { conversation: c, message: m } }) =>
        status === 201 && c.kind === "direct" && c.context?.kind === "work" && c.context.workId === documentId &&
        c.memberIds.length === 2 && c.memberIds.includes(shown.mentorId.toLowerCase()) &&
        m.senderId !== shown.mentorId.toLowerCase() && c.memberIds.includes(m.senderId) &&
        m.conversationId === c.conversationId && m.body === message,
    });
    if (reply.kind === "done") return "sent";
    if (reply.kind === "unconfirmed" || reply.unconfirmed) {
      uncertainSince ??= now;
      return "unknown";
    }
    if (uncertainSince === undefined) previousKey = undefined;
    return reply.status === 401 ? "signedOut" : "failed";
  }

  return {
    kind: "ready", recipientId: body.participantIds[0]!, name: shown.name, message,
    send() {
      return pending ??= submit().catch(() => "unknown" as const).then((outcome) => {
        if (outcome === "failed" || outcome === "unknown") pending = undefined;
        // Only a transient failure leaves the old request retryable. Other outcomes
        // close this preview so the UI can ask for a fresh recipient check.
        return uncertainSince !== undefined && outcome === "failed" ? "unknown" : outcome;
      });
    },
  };
}
