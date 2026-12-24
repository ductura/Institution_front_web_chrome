// F4-EDI-R07 (NF2-P10, prototype nf2.js aiCard `nf2AsAtt`): "Priloži izjavi" from the Asistent card.
// The editor uses the declaration step's own ports (F4-PRE-R02): they read and write on
// declaration-v2 and keep every other part of the draft as the server holds it. Nothing is kept in
// this browser; the attached set is always the server's.
import { createApi } from "../../../../../../src/client/api.ts";
import { readSecond, type SecondRead } from "../../../../../../src/client/declaration-attachments.ts";
import { secondCall } from "../../student/submission/declaration/second-call";
import { createStepPorts, type AttachOutcome, type StepPorts } from "../../student/submission/declaration/step-ports";

export type { AttachOutcome };

/** What the declaration attaches. `canChange` false: it is confirmed and holds no draft, so it is shown, not changed. */
export type Attached = { readonly ids: ReadonlySet<string>; readonly canChange: boolean };

export type AttachPort = {
  /** The conversations the declaration attaches; null when that cannot be read (nothing is offered). */
  attached(assignmentId: string): Promise<Attached | null>;
  /** Attach (`true`) or take off one conversation, on the version the last read saw. */
  set(assignmentId: string, conversationId: string, on: boolean): Promise<AttachOutcome>;
};

type ConfirmedBody = {
  readonly draft: unknown;
  readonly payload: { readonly ai: { readonly attachments: readonly { readonly conversationId?: unknown }[] } } | null;
};

export function createAttachPort(
  ports: Pick<StepPorts, "read" | "attach"> = createStepPorts(),
  readBody: (assignmentId: string) => Promise<SecondRead> = (id) => readSecond(secondCall(createApi()), id),
): AttachPort {
  return {
    async attached(assignmentId) {
      const read = await ports.read(assignmentId);
      if (read.kind !== "read" || read.view.kind !== "ready") return null;
      if (read.confirmed) {
        // A confirmed declaration without a draft holds its attachments in the payload, not the draft
        // the step's chats show: the card shows those, and offers no change over them.
        const second = await readBody(assignmentId);
        if (second.kind !== "ready") return null;
        const body = second.body as ConfirmedBody;
        if (body.draft === null && body.payload !== null) {
          const ids = new Set<string>();
          for (const a of body.payload.ai.attachments) if (typeof a.conversationId === "string") ids.add(a.conversationId);
          return { ids, canChange: false };
        }
      }
      if (read.view.chatsUnavailable === true) return null;
      const ids = new Set<string>();
      for (const chat of read.view.chats) {
        if (chat.conversationId === undefined || chat.attached === null || chat.attached === undefined) return null;
        if (chat.attached) ids.add(chat.conversationId);
      }
      return { ids, canChange: true };
    },
    async set(assignmentId, conversationId, on) {
      return ports.attach === undefined ? "unavailable" : ports.attach(assignmentId, conversationId, on);
    },
  };
}
