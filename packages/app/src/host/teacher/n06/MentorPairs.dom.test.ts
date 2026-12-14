// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { notePagePerson } from "@/client/page-person";
import type { MentorItem } from "@/client/studio-exchange";
import { MentorPairs } from "./MentorPairs";

const exchange = vi.hoisted(() => ({ readExchange: vi.fn(), writeExchange: vi.fn() }));
vi.mock("@/client/studio-exchange", () => exchange);
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pair: MentorItem = {
  lane: "mentors", id: "pair", revision: 3, nodeId: "p1", quote: "Tvrdnja", topic: "Dokazi",
  side: "lead", otherName: "Drugi mentor", lead: "Prva napomena", second: "Druga napomena",
  proposal: "Navedi izvor.", proposedBy: "lead", objection: "", final: "",
};
const feed = (...items: MentorItem[]) => ({
  kind: "ok", data: { items, candidates: [{ id: "teacher", name: "Drugi mentor" }] },
});
let cleanup: () => Promise<void>;
afterEach(async () => {
  await cleanup();
  notePagePerson(null);
  vi.resetAllMocks();
});

async function view(...items: MentorItem[]) {
  const panel = document.body.appendChild(document.createElement("div"));
  const root = createRoot(panel);
  cleanup = async () => {
    await act(async () => root.unmount());
    panel.remove();
  };
  exchange.readExchange.mockResolvedValue(feed(...items));
  exchange.writeExchange.mockResolvedValue("ok");
  const onComment = vi.fn(() => true);
  const verify = vi.fn(() => true);
  await act(async () => root.render(h(MentorPairs, {
    documentId: "work", initial: "p1", title: "Rad", blocks: [{ id: "p1", text: "Tvrdnja" }],
    current: () => true, onClose: vi.fn(), verify, onComment,
  })));
  const button = (label: string) => [...panel.querySelectorAll("button")].find(b => b.textContent === label);
  const click = async (label: string) => act(async () => button(label)!.click());
  const fill = async (selector: string, value: string) => act(async () => {
    const field = panel.querySelector(selector)!;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
  return { button, click, fill, onComment, verify, panel };
}

it("invites a listed teacher to an existing paragraph without supplying the caller's identity", async () => {
  const { click, fill, button } = await view();
  await fill("input", " Dokazi ");
  await fill("textarea", "Prva napomena");
  expect(button("Otvori raspravu")?.disabled).toBe(true);
  await fill("select:has(option[value=teacher])", "teacher");
  await click("Otvori raspravu");
  expect(exchange.writeExchange).toHaveBeenCalledExactlyOnceWith("work", {
    lane: "mentors", op: "create", otherId: "teacher", topic: pair.topic, nodeId: pair.nodeId,
    quote: pair.quote, lead: pair.lead,
  }, expect.any(Function));
});

it("reserves approval for the other teacher and returns a proposal with its reviewed revision", async () => {
  const { button, click, fill, panel } = await view(pair);
  expect(button("Potvrdi dogovor")).toBeUndefined();
  expect(panel.querySelector("textarea")).toBeNull();
  exchange.readExchange.mockResolvedValue(feed({ ...pair, side: "second" }));
  await click("Osvježi");
  expect(button("Potvrdi dogovor")?.disabled).toBe(false);
  await fill("textarea", " Provjeri izvor. ");
  expect(button("Potvrdi dogovor")?.disabled).toBe(true);
  await click("Vrati na doradu");
  expect(exchange.writeExchange).toHaveBeenCalledExactlyOnceWith("work", {
    lane: "mentors", id: pair.id, op: "return", revision: pair.revision, text: "Provjeri izvor.",
  }, expect.any(Function));
});

it("rechecks the agreement and paragraph before copying only the final text into a draft", async () => {
  const agreed = { ...pair, final: pair.proposal, revision: 4 };
  const { click, onComment, verify, panel } = await view(agreed);
  const copy = "Prenesi uputu u komentar";
  exchange.readExchange.mockResolvedValueOnce(feed({ ...agreed, revision: 5 }));
  await click(copy);
  expect(onComment).not.toHaveBeenCalled();
  expect(panel.textContent).toContain("Razgovor se promijenio.");
  await click("Osvježi");
  verify.mockReturnValue(false);
  await click(copy);
  expect(onComment).not.toHaveBeenCalled();
  verify.mockReturnValue(true);
  await click("Osvježi");
  await click(copy);
  expect(onComment).toHaveBeenCalledExactlyOnceWith(pair.nodeId, pair.quote, agreed.final);
  expect(exchange.writeExchange).not.toHaveBeenCalled();
});

it("keeps returned proposals and notes across refreshes only for the open conversation", async () => {
  const { click, panel, onComment } = await view(pair);
  const returned: MentorItem = { ...pair, revision: 4, proposal: "", proposedBy: "", objection: "Preciziraj godinu." };
  exchange.readExchange.mockResolvedValue(feed(returned));
  await click("Osvježi");
  await click("Osvježi");
  const history = () => panel.querySelector("details:nth-of-type(2)")!;
  expect(history().textContent).toContain("Razmjena mišljenja (2)");
  expect(history().textContent).toContain("Ti, Prijedlog");
  expect(history().textContent).toContain(pair.proposal);
  expect(history().textContent).toContain("Drugi mentor, Napomena za doradu");
  expect(history().textContent).toContain(returned.objection);
  const revised = { ...pair, revision: 5, proposal: "Navedi izvor i godinu.", objection: returned.objection };
  exchange.readExchange.mockResolvedValue(feed(revised));
  await click("Osvježi");
  const accepted = { ...revised, revision: 6, final: revised.proposal };
  exchange.readExchange.mockResolvedValue(feed(accepted));
  await click("Osvježi");
  expect(history().textContent).toContain("Razmjena mišljenja (2)");
  expect(history().hasAttribute("open")).toBe(false);
  await click("Prenesi uputu u komentar");
  expect(onComment).toHaveBeenCalledExactlyOnceWith(pair.nodeId, pair.quote, accepted.final);
  exchange.readExchange.mockResolvedValue(feed());
  await click("Osvježi");
  expect(panel.textContent).not.toContain(pair.proposal);
  exchange.readExchange.mockResolvedValue(feed(accepted));
  await click("Osvježi");
  expect(panel.textContent).not.toContain(pair.proposal);
  expect(history().textContent).toContain("Razmjena mišljenja (1)");
  expect(history().textContent).not.toContain("Drugi mentor");
});

it("discards private notes and unsent drafts when the confirmed person changes", async () => {
  notePagePerson("a".repeat(64));
  const { panel, click, fill } = await view({ ...pair, side: "second" });
  await fill("textarea", "Moja privatna bilješka");
  notePagePerson("b".repeat(64));
  await click("Vrati na doradu");
  expect(exchange.writeExchange).not.toHaveBeenCalled();
  expect(panel.textContent).toContain("Prijava je istekla.");
  expect(panel.textContent).not.toContain(pair.proposal);
  expect(panel.querySelector("textarea")).toBeNull();
  notePagePerson("a".repeat(64));
  await click("Osvježi");
  expect(panel.querySelector("textarea")?.value).toBe("");
});

it("restores every returned round on first load, without copying private history into the final comment", async () => {
  const item: MentorItem = { ...pair, revision: 8, proposal: "Uvrsti godinu.", final: "Uvrsti godinu.", history: [
    { proposal: "Prvi savjet", proposedBy: "lead", objection: "Navedi razdoblje." },
    { proposal: "Drugi savjet", proposedBy: "second", objection: "Nedostaje godina." },
  ] };
  const { click, panel, onComment } = await view(item);
  const history = () => panel.querySelector("details summary + div")?.textContent ?? "";
  expect(history()).toContain("Ti, PrijedlogPrvi savjet");
  expect(history()).toContain("Drugi mentor, Napomena za doraduNavedi razdoblje.");
  expect(history()).toContain("Drugi mentor, PrijedlogDrugi savjet");
  expect(history()).toContain("Ti, Napomena za doraduNedostaje godina.");
  await click("Osvježi");
  expect(history().split("Prvi savjet")).toHaveLength(2);
  await click("Prenesi uputu u komentar");
  expect(onComment).toHaveBeenCalledExactlyOnceWith(pair.nodeId, pair.quote, item.final);
});
