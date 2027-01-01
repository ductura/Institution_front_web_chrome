import type { Interruption } from "@/client/replay-marks";
import { messagesHr } from "@/lib/i18n/messages.hr";

/** R-143: what the browser said about steps that did not arrive. Its statement, not proof; without it the cause is unknown. */
export function reportedNote(interruption?: Interruption): string {
  const t = messagesHr.replay;
  return interruption?.cause === "offline" ? t.stepsNotReceivedNoteOffline
    : interruption?.cause === "unclean_close" ? t.stepsNotReceivedNoteUncleanClose : t.stepsNotReceivedNote;
}
