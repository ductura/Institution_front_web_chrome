import { expect, it } from "vitest";
import { responseMatches } from "./api";

const post = "notifications.institution-announcements.post";
const sent = {
  announcementId: "00000000-0000-4000-8000-0000004120d1",
  recipientCount: 3,
  emailSentCount: 0,
  createdAt: "2026-10-01T08:00:00.000Z",
};
const accepts = (body: object) => responseMatches(post, 200, body, JSON.stringify(body).length);

it("reads an announcement with and without the unknown number of e-mails", () => {
  expect(accepts(sent)).toBe(true);
  expect(accepts({ ...sent, emailCountUnknown: true })).toBe(true);
});

it("keeps the answer closed: only true, and no other field", () => {
  expect(accepts({ ...sent, emailCountUnknown: false })).toBe(false);
  expect(accepts({ ...sent, emailCountUnknown: "true" })).toBe(false);
  expect(accepts({ ...sent, emailCountIsUnknown: true })).toBe(false);
});
