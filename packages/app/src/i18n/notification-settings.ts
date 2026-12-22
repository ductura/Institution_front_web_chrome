/** Student in-app settings use the account’s muted kinds. Other hosts can supply their own port. */
const BASE_KINDS = ["comment", "assignmentVersion", "submission"] as const;
const EXTRA_KINDS = ["deadline", "mentorship", "revisionDigest"] as const;
export const NOTIFICATION_KINDS = [...BASE_KINDS, ...EXTRA_KINDS] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
// Hosts supplying the older three-field port do not advertise the student-only controls.
export type NotificationSettings = Readonly<Record<(typeof BASE_KINDS)[number], boolean>
  & Partial<Record<(typeof EXTRA_KINDS)[number], boolean>>>;

export type SettingsRead = { readonly kind: "ready"; readonly settings: NotificationSettings } | { readonly kind: "unavailable" };
export type SettingsSave = { readonly kind: "saved"; readonly settings: NotificationSettings } | { readonly kind: "failed" };

export type NotificationSettingsPort = {
  read(): Promise<SettingsRead>;
  save(settings: NotificationSettings): Promise<SettingsSave>;
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = { comment: true, assignmentVersion: true, submission: true };

export const unavailableNotificationSettings: NotificationSettingsPort = {
  read: async () => ({ kind: "unavailable" }),
  save: async () => ({ kind: "failed" }),
};

/** Only the known kinds, each a boolean; anything else is refused. */
export function parseNotificationSettings(value: unknown): NotificationSettings | null {
  if (value === null || typeof value !== "object") return null;
  const keys = Object.keys(value);
  const fields = keys.length === BASE_KINDS.length ? BASE_KINDS : NOTIFICATION_KINDS;
  const record = value as Record<NotificationKind, boolean>;
  if (keys.length !== fields.length || !fields.every(k => keys.includes(k) && typeof record[k] === "boolean")) return null;
  const base = { comment: record.comment, assignmentVersion: record.assignmentVersion, submission: record.submission };
  return fields === BASE_KINDS ? base : { ...base, deadline: record.deadline, mentorship: record.mentorship, revisionDigest: record.revisionDigest };
}

export function createFakeNotificationSettings(initial: NotificationSettings = DEFAULT_NOTIFICATION_SETTINGS, failSaves = false): NotificationSettingsPort & { readonly saved: () => NotificationSettings } {
  let current = initial;
  return {
    read: async () => ({ kind: "ready", settings: current }),
    save: async (settings) => {
      const parsed = parseNotificationSettings(settings);
      if (failSaves || parsed === null) return { kind: "failed" };
      current = parsed;
      return { kind: "saved", settings: current };
    },
    saved: () => current,
  };
}
