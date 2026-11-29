// F4-EDI-R07 (NF2-P10, prototype nf2.js aiCard `nf2AsAtt`): "Priloži izjavi" from the Asistent card.
// The editor uses the declaration step's own ports (F4-PRE-R02): they read and write on
// declaration-v2 and keep every other part of the draft as the server holds it. Nothing is kept in
// this browser; the attached set is always the server's.
import { createStepPorts, type AttachOutcome, type StepPorts } from "../../student/submission/declaration/step-ports";

export type { AttachOutcome };

export type AttachPort = {
  /** The conversations the declaration attaches; null when that cannot be read (nothing is offered). */
  attached(assignmentId: string): Promise<ReadonlySet<string> | null>;
  /** Attach (`true`) or take off one conversation, on the version the last read saw. */
  set(assignmentId: string, conversationId: string, on: boolean): Promise<AttachOutcome>;
};

export function createAttachPort(ports: Pick<StepPorts, "read" | "attach"> = createStepPorts()): AttachPort {
  return {
    async attached(assignmentId) {
      const read = await ports.read(assignmentId);
      if (read.kind !== "read" || read.view.kind !== "ready" || read.view.chatsUnavailable === true) return null;
      const ids = new Set<string>();
      for (const chat of read.view.chats) {
        if (chat.conversationId === undefined || chat.attached === null || chat.attached === undefined) return null;
        if (chat.attached) ids.add(chat.conversationId);
      }
      return ids;
    },
    async set(assignmentId, conversationId, on) {
      return ports.attach === undefined ? "unavailable" : ports.attach(assignmentId, conversationId, on);
    },
  };
}
