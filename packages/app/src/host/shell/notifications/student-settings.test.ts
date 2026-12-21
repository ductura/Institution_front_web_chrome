import { expect, it, vi } from "vitest";
import { DEFAULT_NOTIFICATION_SETTINGS as base } from "../../../i18n/notification-settings";
import { muteQueue, studentSettings } from "./student-settings";
import type { InboxTransport } from "./inbox";

const all = { ...base, deadline: false, mentorship: true, revisionDigest: true };

function account() {
  let kinds: unknown[] = ["deadline_reminder"];
  const down = async () => ({ ok: false as const, status: 503 });
  const put = vi.fn(async (next: readonly string[]) => {
    kinds = [...next];
    return { ok: true as const, body: { kinds } };
  });
  const inbox: InboxTransport = {
    list: down, markRead: down, mutedKinds: async () => ({ ok: true, body: { kinds } }), setMutedKinds: put,
  };
  const queue = muteQueue();
  return { put, inbox, queue, form: () => studentSettings(inbox, queue), replace: (values: unknown[]) => { kinds = values; } };
}

it("merges only edited student fields across two open forms and restores the server choice on reopen", async () => {
  const { put, form } = account();
  const a = form(), b = form();
  await Promise.all([a.read(), b.read()]);
  await Promise.all([a.save({ ...all, comment: false }), b.save({ ...all, assignmentVersion: false })]);
  expect(put).toHaveBeenLastCalledWith(["deadline_reminder", "comment_posted", "assignment_version"]);
  const c = form();
  expect(await c.read()).toEqual({ kind: "ready", settings: { ...all, comment: false, assignmentVersion: false } });
  expect(await c.save({ ...all, submission: false })).toEqual({ kind: "saved", settings: { ...all, submission: false } });
  expect(put).toHaveBeenLastCalledWith(["deadline_reminder", "submission_recorded"]);
});

it("refuses malformed reads and retries after a failed or unconfirmed replacement", async () => {
  const { put, form, replace } = account();
  const a = form();
  const desired = { ...all, comment: false };
  await a.read();
  replace([42]);
  expect(await form().read()).toEqual({ kind: "unavailable" });
  expect(await a.save(desired)).toEqual({ kind: "failed" });
  expect(put).not.toHaveBeenCalled();
  replace(["mentorship_opened"]);
  put.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ ok: true, body: { kinds: [] } });
  expect(await a.save(desired)).toEqual({ kind: "failed" });
  expect(await a.save(desired)).toEqual({ kind: "failed" });
  expect(await a.save(desired)).toEqual({ kind: "saved", settings: { ...desired, deadline: true, mentorship: false } });
  expect(put).toHaveBeenLastCalledWith(["mentorship_opened", "comment_posted"]);
});

it("changes deadlines and opened mentorships without muting requests or touching revision alerts", async () => {
  const { put, form, replace } = account();
  replace(["deadline_reminder", "returned_for_revision", "mentorship_requested"]);
  const a = form();
  expect(await a.read()).toEqual({ kind: "ready", settings: { ...all, revisionDigest: false } });
  expect(await a.save(base)).toEqual({ kind: "failed" });
  expect(put).not.toHaveBeenCalled();
  const next = { ...base, deadline: true, mentorship: false, revisionDigest: false };
  expect(await a.save(next)).toEqual({ kind: "saved", settings: next });
  expect(put).toHaveBeenLastCalledWith(["returned_for_revision", "mentorship_requested", "mentorship_opened"]);
  expect(await form().read()).toEqual({ kind: "ready", settings: next });
});

it("keeps the teacher's revision events independent from student digest preferences", async () => {
  const { put, form, replace } = account();
  replace(["deadline_reminder", "revision_sent"]);
  const a = form();
  await a.read();
  const off = { ...all, revisionDigest: false };
  expect(await a.save(off)).toEqual({ kind: "saved", settings: off });
  expect(put).toHaveBeenLastCalledWith(["deadline_reminder", "revision_sent", "returned_for_revision"]);
  const b = form();
  expect(await b.read()).toEqual({ kind: "ready", settings: off });
  expect(await b.save(all)).toEqual({ kind: "saved", settings: all });
  expect(put).toHaveBeenLastCalledWith(["deadline_reminder", "revision_sent"]);
});
