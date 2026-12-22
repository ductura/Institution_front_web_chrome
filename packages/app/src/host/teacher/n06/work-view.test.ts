import { expect, it } from "vitest";
import { workView } from "./work-view";

const draft = { readable: true, studioEdition: "live" } as const;
const submitted = { readable: true, studioEdition: 3, shownSubmission: { revision: 3 } };

it("opens the same draft for the first publication and subsequent edits", () => {
  expect(workView("nije_predano", undefined, false, { emptyDraft: true, studioEdition: "live" })).toBe("draft");
  expect(workView("nije_predano", undefined, false, draft)).toBe("draft");
});

it("keeps the previous snapshot out of both editors until the returned draft is live", () => {
  expect(workView("nije_predano", undefined, true, submitted)).toBe("pending");
  expect(workView("nije_predano", undefined, false, { ...draft, studioEdition: null })).toBe("pending");
  expect(workView("nije_predano", undefined, false, { ...draft, studioEdition: 3 })).toBe("pending");
  expect(workView("nije_predano", undefined, false, draft)).toBe("draft");
});

it("does not substitute Studio for loading, unreadable or unsigned work", () => {
  expect(workView("nije_predano", undefined, false, {})).toBe("pending");
  expect(workView("nije_predano", undefined, false, { studioEdition: "live" })).toBe("pending");
  expect(workView("ceka", undefined, false, draft)).toBe("pending");
  expect(workView("ceka", 3, true, submitted)).toBe("pending");
});

it.each(["predano", "nakon_roka"] as const)("requires a receipt and verified visible revision for %s", (state) => {
  expect(workView(state, 3, true, submitted)).toBe("submission");
  expect(workView(state, 3, false, draft)).toBe("pending");
  expect(workView(state, 3, false, submitted)).toBe("pending");
  expect(workView(state, undefined, true, submitted)).toBe("pending");
  expect(workView(state, 4, true, submitted)).toBe("submission");
  expect(workView(state, 3, true, { ...submitted, readable: false })).toBe("pending");
  expect(workView(state, 3, true, { ...submitted, studioEdition: 2 })).toBe("pending");
  expect(workView(state, 3, true, { ...submitted, shownSubmission: { revision: 2 } })).toBe("pending");
  expect(workView(state, 3, true, { readable: true, studioEdition: 3 })).toBe("pending");
});
