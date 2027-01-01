// @vitest-environment jsdom
// ED-NOV-16: a source of a type the assignment does not allow is named, with the rule; nothing is blocked.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

const call = vi.fn();
vi.mock("../../../../../../src/client/api.ts", () => ({ createApi: () => call }));
const { SourceRuleWarning } = await import("./SourceRuleWarning");
const { readSourceRule } = await import("./source-rule");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ASSIGNMENT = "00000000-0000-4000-8000-000000000001";
const items = [{ id: "a", entry: "Ogledni (2026). Ogledna knjiga" }, { id: "b", entry: "Primjer (2026). Ogledna stranica" }];
const sources = [{ id: "a", type: "book" }, { id: "b", type: "web" }];
const answers = (body: object) => call.mockResolvedValue({ ok: true, status: 200, body });

afterEach(() => { document.body.textContent = ""; call.mockReset(); });

async function shown() {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(<SourceRuleWarning assignmentId={ASSIGNMENT} items={items} sources={sources} />));
  const text = host.textContent ?? "";
  await act(async () => root.unmount());
  return text;
}

it("names only the source outside the rule, with the allowed types, the note and where the rule is from", async () => {
  answers({ allowedTypes: ["book", "article"], note: "Samo tiskana djela.", setAt: "2026-12-31T23:30:00.000Z" });
  const text = await shown();
  expect(call).toHaveBeenCalledWith("student.assignment-source-rule.get", { params: { assignmentId: ASSIGNMENT }, query: undefined, body: undefined });
  expect(text).toContain("Vrsta izvora izvan uputa (1)");
  expect(text).toContain("Primjer (2026). Ogledna stranica (mrežni izvor)");
  expect(text).not.toContain("Ogledna knjiga");
  expect(text).toContain("Upute zadatka dopuštaju: knjiga, članak.");
  expect(text).toContain("Nastavnik: Samo tiskana djela.");
  // The day in Zagreb, where 23:30 UTC is already the next one.
  expect(text).toContain("upute zadatka od 01. 01. 2027.");
  expect(text).toContain("Rad možete pisati i predati.");
});

it("says nothing without a rule, when every type is allowed, or when the rule cannot be read", async () => {
  answers({ allowedTypes: [], note: null, setAt: null });
  expect(await shown()).toBe("");
  call.mockResolvedValue({ ok: false, status: 404 });
  expect(await shown()).toBe("");
  call.mockRejectedValue(new Error("offline"));
  expect(await shown()).toBe("");
  expect(await readSourceRule(call, ASSIGNMENT)).toBeNull();
});
