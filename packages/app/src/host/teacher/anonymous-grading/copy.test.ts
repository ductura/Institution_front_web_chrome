// ARH-S8c: no text of the changed screens holds a term of the forbidden dictionary (PRODUCT.md §5).
import { expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { aiDeclarationMessages } from "../ai-declaration/messages.hr";
import { n07Messages } from "../n07/messages.hr";
import { eventLogMessages } from "../review/event-log/messages.hr";
import { bulkText } from "../submissions/bulk/messages.hr";
import { reviewMessages } from "../work/review/messages.hr";
import { anonymousGradingMessages } from "./messages.hr";

function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") {
    try { return texts((value as (...args: unknown[]) => unknown)(2, 2, 2)); } catch { return []; }
  }
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(texts) : [];
}

it.each(Object.entries({ aiDeclarationMessages, n07Messages, bulkText, anonymousGradingMessages }))(
  "%s", (_name, messages) => {
    const all = texts(messages);
    expect(all.length).toBeGreaterThan(5);
    expect(all.filter((text) => findForbiddenTerms(text, "hr").length > 0)).toEqual([]);
  });

// These two files also hold „nije dokaz autorstva”, which their own tests allow; here only the new lines count.
it("the new lines of the event log and the review", () => {
  for (const text of [eventLogMessages.signatureWithheld, reviewMessages.notFound]) {
    expect(text.length).toBeGreaterThan(10);
    expect(findForbiddenTerms(text, "hr")).toEqual([]);
  }
});
