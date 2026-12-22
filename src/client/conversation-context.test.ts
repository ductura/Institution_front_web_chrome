import { expect, it } from "vitest";
import { responseMatches } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };

const courseId = "00000000-0000-4000-8000-0000004120d1";
const workId = "izmisljeni-rad-0412";
const get = "messages.conversations.get";
const post = "messages.conversations.post";
const listing = vectors.find(v => v.route === get && v.name === "direct-conversation")!.response.body as { conversations: object[] };
const creation = vectors.find(v => v.route === post && v.name === "start-direct")!.response.body as { conversation: object };

function check(extra: object, accepted: boolean) {
  const page = { ...listing, conversations: [{ ...listing.conversations[0], ...extra }] };
  const started = { ...creation, conversation: { ...creation.conversation, ...extra } };
  expect(responseMatches(get, 200, page, JSON.stringify(page).length)).toBe(accepted);
  expect(responseMatches(post, 201, started, JSON.stringify(started).length)).toBe(accepted);
}

it("reads legacy conversations and the optional context in both responses", () => {
  check({}, true);
  check({ context: null }, true);
  check({ context: { kind: "course", courseId } }, true);
  check({ context: { kind: "work", workId } }, true);
});

it("keeps the conversation and each context closed", () => {
  check({ extra: true }, false);
  for (const context of [
    { kind: "course", courseId, workId }, { kind: "work", workId, extra: true },
    { kind: "course", courseId: "invalid" }, { kind: "work", workId: "" },
    { kind: "work", workId: "a".repeat(257) }, { kind: "other", courseId },
    { kind: "course" }, { kind: "work" }, true,
  ]) check({ context }, false);
});
