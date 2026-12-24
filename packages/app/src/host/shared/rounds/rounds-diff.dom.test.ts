// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import Rounds from "./Rounds";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const block = (change: string, text: string) => ({ kind: "paragraph", change, text });
vi.mock("@/client/api", () => ({
  createApi: () => (id: string) => Promise.resolve(id !== "work.compare.get" ? { ok: false, status: 401 } : { ok: true, body: { from: 1, to: 2, blocks: [
    block("removed", "Sudionici su birani iz popisa."), block("removed", "Mreža ima tri razine."),
    block("added", "Sudionici su birani iz javnog popisa."), block("unchanged", "Kraj."),
  ] } }),
}));

it("compares a reworded paragraph with itself when the one after it was deleted", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const event = { kind: "submission", documentId: "rad" } as const;
  await act(async () => root.render(createElement(Rounds, { teacher: true, events: [
    { ...event, submissionId: "a", attempt: 1, revision: 1 }, { ...event, submissionId: "b", attempt: 2, revision: 2 },
  ] })));
  await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === "Usporedi tekst")!.click(); });
  expect([...host.querySelectorAll("ins")].map((el) => el.textContent)).toEqual(["javnog "]);
  expect([...host.querySelectorAll("del")].map((el) => el.textContent)).toEqual(["Mreža ima tri razine."]);
  await act(async () => root.unmount());
});
