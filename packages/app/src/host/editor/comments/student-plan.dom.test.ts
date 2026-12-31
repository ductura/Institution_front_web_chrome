// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { CommentsPanel } from "./CommentsPanel";
import { PlanTarget } from "./PlanTarget";
import { FAKE_COMMENTS, fakeCommentsPort } from "./fake-port";
import { commentsHr } from "./messages.hr";
import { registerSessionTasks } from "../writing-session/session-request";
import { writingSessionHr } from "../writing-session/messages.hr";

const sheet = vi.hoisted(() => ({}));
vi.mock("@/components/editor/LocalDocument", async (original) => ({
  ...(await original<typeof import("@/components/editor/LocalDocument")>()), useLocalEditorIfAny: () => sheet,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

async function mount(submitted = false, extra: typeof FAKE_COMMENTS = []) {
  const port = fakeCommentsPort([...FAKE_COMMENTS, { ...FAKE_COMMENTS[0]!, id: "c4", resolved: true }, ...extra]);
  const reply = vi.spyOn(port, "reply");
  const matches = vi.fn(() => true);
  const target = document.body.appendChild(document.createElement("div"));
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(h(PlanTarget.Provider, { value: target },
    h(CommentsPanel, { workId: "w", role: "student", submitted, port, matchesSelection: matches,
      selection: () => ({ from: 5, to: 10, quote: "Primjer", sameParagraph: true, at: Date.now() }),
      docSize: () => 99, onJump: vi.fn() }))));
  const press = async (label: string) => {
    const button = [...target.querySelectorAll("button")].find(b => b.textContent?.includes(label))!;
    await act(async () => button.click());
  };
  const write = async (value: string) => {
    const field = target.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return field;
  };
  return { target, port, reply, matches, press, write };
}

it("checks a quotation again, keeps the draft on failure and sends only the selected task for review", async () => {
  const { target, port, reply, matches, press, write } = await mount();
  expect(target.querySelectorAll("[aria-expanded]")).toHaveLength(2);
  await press("Tvrdnja");
  const field = await write("Dodan izvor.");
  await press("Dodaj označeni");
  matches.mockReturnValueOnce(false);
  await press("Pošalji na pregled");
  expect(reply).not.toHaveBeenCalled();
  expect(target.textContent).toContain("Tekst se promijenio");
  await press("Ukloni navod");
  await press("Dodaj označeni");
  reply.mockResolvedValueOnce({ kind: "rejected" });
  await press("Pošalji na pregled");
  expect(field.value).toBe("Dodan izvor.");
  expect(target.textContent).toContain(commentsHr.failed);
  await press("Pošalji na pregled");
  expect(reply).toHaveBeenLastCalledWith("w", "c1", "Dorada za pregled\nDodan izvor.\n\n„Primjer”");
  expect(port.all()[0]?.resolved).toBe(false);
  expect(target.textContent).toContain("Čeka pregled");
  expect(field.value).toBe("");
});

it("does not show a task editor after submission", async () => {
  expect((await mount(true)).target.childElementCount).toBe(0);
});

it("does not treat an unchanged thread as a successful write", async () => {
  const { press, write, target, reply } = await mount();
  await press("Tvrdnja");
  const field = await write("Dodan izvor.");
  reply.mockResolvedValueOnce({ kind: "ok", comment: FAKE_COMMENTS[0]! });
  await press("Pošalji na pregled");
  expect(target.textContent).toContain(commentsHr.unknown);
  expect(field.value).toBe("Dodan izvor.");
});

it("offers only the selected teacher comment, leaving the reply and quote private", async () => {
  const { press, target, reply, write, port } = await mount();
  await press("Tvrdnja");
  const draft = await write("Moja bilješka");
  await press("Dodaj označeni");
  const offer = vi.fn();
  const other = registerSessionTasks({}, { offer });
  expect(target.textContent).not.toContain(writingSessionHr.taskAction);
  let remove!: () => void;
  act(() => { remove = registerSessionTasks(sheet, { offer }); });
  try {
    expect(offer).not.toHaveBeenCalled();
    await press(writingSessionHr.taskAction);
    expect(offer.mock.calls).toEqual([[{ id: "c1", text: FAKE_COMMENTS[0]!.text }]]);
    expect(draft.value).toBe("Moja bilješka");
    expect(reply).not.toHaveBeenCalled();
    expect(port.all()[0]?.resolved).toBe(false);
    act(() => { remove(); remove = registerSessionTasks(sheet, { activeId: "c1" }); });
    expect(target.textContent).toContain(writingSessionHr.taskActive);
    expect(target.textContent).not.toContain(writingSessionHr.taskAction);
  } finally {
    act(() => { remove(); other(); });
  }
});

it("explains a frequent comment once it is opened, and says nothing under an unknown one", async () => {
  const { target, press } = await mount(false, [{ ...FAKE_COMMENTS[0]!, id: "c5", text: "proširi" }]);
  expect(target.querySelector("[role=note]")).toBeNull();
  await press("Tvrdnja");
  expect(target.querySelector("[role=note]")).toBeNull();
  await press("proširi");
  const note = target.querySelector("[role=note]")!;
  expect(note.textContent).toContain(commentsHr.hint.expand.ask);
  expect(note.querySelectorAll("li")).toHaveLength(2);
});
