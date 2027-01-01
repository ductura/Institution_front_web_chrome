import { Schema } from "@tiptap/pm/model";
import { expect, it } from "vitest";
import { advisoryKeys, settingsKey, workHelpKey } from "@/components/editor/help/preferences";
import { findHints, HINT_KINDS } from "./hints-model";
import { hintsForWork } from "./hints-store";

const key = workHelpKey("owner", "work")!;
const other = workHelpKey("owner", "other")!;
const store = { getItem: (name: string) => name === key ? '{"enabled":["long"]}'
  : name === settingsKey ? '{"enabled":["claim","cmt"]}' : null };

it("limits per-work settings to the optional hint plugin and respects the global fallback", () => {
  expect(new Set(advisoryKeys)).toEqual(new Set(HINT_KINDS));
  const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*" }, text: {} } });
  const text = "Brojna istraživanja pokazuju učinak čitanja. " + "riječ ".repeat(42) + "kraj.";
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text(text)])]);
  const kinds = (work: string) => findHints(doc, { enabled: hintsForWork(store, work)! }).map(hint => hint.kind);
  expect(kinds(key)).toEqual(["long"]);
  expect(kinds(other)).toEqual(["claim"]);
  expect(kinds(workHelpKey("other", "work")!)).toEqual(["claim"]);
});

it("applies a matching event even without storage, ignoring events from other sheets", () => {
  const change = { workKey: key, enabled: ["abbr", "paste", "cmt"], level: "custom" } as const;
  expect(hintsForWork(null, key, change)).toEqual(new Set(["abbr", "typo"]));
  expect(hintsForWork(store, other, change)).toBeNull();
  expect(hintsForWork(store, key, { enabled: ["claim"], level: "custom" })).toEqual(new Set(["long", "typo"]));
});
