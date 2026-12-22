import { createContext } from "react";
import {
  NOTIFICATION_KINDS, parseNotificationSettings, type NotificationSettings, type NotificationSettingsPort,
} from "../../../i18n/notification-settings";
import { readMutedKinds, writeMutedKinds, type InboxTransport } from "./inbox";

const names = {
  comment: "comment_posted", assignmentVersion: "assignment_version", submission: "submission_recorded",
  deadline: "deadline_reminder", mentorship: "mentorship_opened", revisionDigest: "returned_for_revision",
};
function shown(kinds: readonly string[]): NotificationSettings {
  return {
    comment: !kinds.includes(names.comment),
    assignmentVersion: !kinds.includes(names.assignmentVersion),
    submission: !kinds.includes(names.submission),
    deadline: !kinds.includes(names.deadline),
    mentorship: !kinds.includes(names.mentorship),
    revisionDigest: !kinds.includes(names.revisionDigest),
  };
}

// One queue per signed-in shell. The archive and both settings forms replace the same server list.
export function muteQueue() {
  let tail = Promise.resolve();
  const listeners = new Set<(kinds: readonly string[]) => void>();
  return {
    subscribe(listener: (kinds: readonly string[]) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    run(change: () => Promise<string[] | null>) {
      const result = tail.then(change).catch(() => null);
      tail = result.then(kinds => { if (kinds) for (const listener of listeners) listener(kinds); });
      return result;
    },
  };
}

export const StudentMutes = createContext<ReturnType<typeof muteQueue> | null>(null);

export function studentSettings(inbox: InboxTransport, queue: ReturnType<typeof muteQueue>): NotificationSettingsPort {
  let initial: NotificationSettings | undefined;
  return {
    async read() {
      const kinds = await readMutedKinds(inbox);
      if (!kinds) return { kind: "unavailable" };
      initial = shown(kinds);
      return { kind: "ready", settings: initial };
    },
    async save(settings) {
      const desired = parseNotificationSettings(settings);
      if (!desired || desired.deadline === undefined || desired.mentorship === undefined || desired.revisionDigest === undefined || !initial) return { kind: "failed" };
      const changed = NOTIFICATION_KINDS.filter(key => desired[key] !== initial?.[key]);
      const kept = await queue.run(async () => {
        const latest = await readMutedKinds(inbox);
        if (!latest || !changed.length) return latest;
        const next = new Set(latest);
        for (const key of changed) {
          if (desired[key]) next.delete(names[key]);
          else next.add(names[key]);
        }
        return writeMutedKinds(inbox, [...next]);
      });
      if (!kept) return { kind: "failed" };
      const confirmed = shown(kept);
      if (changed.some(key => confirmed[key] !== desired[key])) return { kind: "failed" };
      initial = confirmed;
      return { kind: "saved", settings: confirmed };
    },
  };
}
