// IDE-F3-WEB-POCETNA-SLJEDECE (idea 19): the two reads the home's next step needs besides the works: the
// teacher's returns for revision and the unread lines of the bell. Each one that does not answer is null,
// and nextStep then claims neither a revision nor notifications.
import { createApi } from "../../../../../../src/client/api";
import { contractInbox, inboxRoute, readInbox, type InboxTransport } from "../../shell/notifications/inbox";
import { readReturnsByAssignment, type RevisionCall } from "../submission/revision/contract";
import type { ReturnedWork, UnreadNotice } from "./model";

export async function readReturns(call: RevisionCall = createApi() as unknown as RevisionCall): Promise<ReadonlyMap<string, ReturnedWork> | null> {
  return readReturnsByAssignment(call);
}

/** The unread, unarchived lines of the bell's first page that are not snoozed past `now`. */
export async function readUnread(now: number, transport: InboxTransport = contractInbox()): Promise<UnreadNotice[] | null> {
  const read = await readInbox(transport);
  if (read.kind !== "available") return null;
  return read.items
    .filter((item) => item.readAt === null && item.archivedAt === null && (item.snoozedUntil === null || Date.parse(item.snoozedUntil) <= now))
    .map((item) => ({ route: inboxRoute(item), createdAt: item.createdAt }));
}
