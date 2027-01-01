// @vitest-environment jsdom
// R-18: the submission window says what the assignment allows, and nothing about whether the student kept to it.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

import type { StudentNoticeRead } from "../../../../../../../src/client/student-notice.ts";
import AssignmentRule from "./AssignmentRule";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function shown(read: () => Promise<StudentNoticeRead>) {
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(AssignmentRule, { assignmentId: "a", read })));
  const text = host.textContent;
  act(() => root.unmount());
  return text;
}

const notice = (aiPolicy: string) => async () =>
  ({ kind: "available", view: { instructions: "", wordMin: null, wordMax: null, aiPolicy } }) as unknown as StudentNoticeRead;

it("names the level the assignment sets", async () => {
  expect(await shown(notice("prohibited"))).toBe("Pravilo zadatka. Razina: alati nisu dopušteni.");
  expect(await shown(notice("partially_allowed"))).toBe("Pravilo zadatka. Razina: alati su djelomično dopušteni.");
});

it("says nothing when the level is not known", async () => {
  expect(await shown(notice("other"))).toBe("");
  expect(await shown(async () => ({ kind: "unavailable" }) as StudentNoticeRead)).toBe("");
  expect(await shown(async () => { throw new Error("offline"); })).toBe("");
});
