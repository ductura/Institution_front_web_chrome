// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import ParagraphRounds from "./ParagraphRounds";
import { paragraphHistory } from "./paragraph-rounds";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const paragraph = (id: string, text: string) => ({ id, type: "paragraph", children: [{ type: "text", text }] });
const documents: Record<string, string> = {
  "1": JSON.stringify({ nodes: [paragraph("p1", "Sudionici su birani iz popisa.")] }),
  "2": JSON.stringify({ nodes: [paragraph("p1", "Sudionici su birani iz javnog popisa.")] }),
};
vi.mock("@/client/api", () => ({
  createApi: () => (id: string, { params }: { params: { revision: string } }) => Promise.resolve(
    id === "work.version.get" ? { ok: false, status: 404 }
      : { ok: true, body: { revision: Number(params.revision), document: documents[params.revision] } }),
}));

it("odlomak s dvije predaje prikazuje dvije runde s vlastitim promjenama", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(ParagraphRounds, { documentId: "rad",
    rounds: [{ label: "Predaja 1", revision: 1 }, { label: "Predaja 2", revision: 2 }] })));
  await act(async () => { host.querySelector("button")!.click(); });
  const steps = [...host.querySelectorAll("li")];
  expect(steps.map((el) => el.querySelector("b")!.textContent)).toEqual(["Predaja 1", "Predaja 2"]);
  expect(steps[0]!.textContent).toContain("Sudionici su birani iz popisa.");
  expect([...steps[1]!.querySelectorAll("ins")].map((el) => el.textContent)).toEqual(["javnog "]);
  expect(host.textContent).not.toContain("%");
  await act(async () => root.unmount());
});

it("names a paragraph that is missing from a round and one that returns", () => {
  const block = { id: "p1", heading: false, text: "Kraj." };
  const rounds = [[block], [], [block]].map((blocks, i) => ({ label: String(i + 1), blocks }));
  expect(paragraphHistory(rounds, "p1").map((step) => step.state)).toEqual(["first", "absent", "added"]);
});
